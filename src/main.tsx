import { Button } from "./controls";
import { feedbackHref } from "./feedback-link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { AppShell } from "./app-shell";
import { SystemProviders, SystemView } from "./pages";
import { ModuleSettingsPanel, useModuleSettings } from "./system/declarative-settings";
import { Settings2 } from "lucide-react";
import { prepareWorkspace } from './module-loader';
import { PageView, renderInlineSlot, WorkspaceSidebar } from "./application-pages";
import { registeredDeps, registeredRoute, type Deps, type Page } from "./registered-page";
import { EventsDisconnected, emitModuleEvent, WebRequestError, type ModuleModalRequest, type ModuleModalSlotRequest } from "./module-host";
import { resolveModalSlot } from "../extension-slots";
import { ConfirmationProvider, ModuleModalFallback, ModuleModalOverlay, Sheet } from "./overlays";
import { confirmDiscard, dirty, useDirty, navigate, useLocation, useRouter } from "./router";
import { translate as t, useLocale } from "./locale";
import { appsTabValue, localizePage } from "./system/registered-pages";
import { ModuleRecovery, safeModuleRead } from "./module-recovery";
import { moduleStatus, statusHref } from "./system/module-status";
import type { App } from "./system/detail-types";
import type { SystemParams } from "./system/page";
import type { SystemHost } from "./system/adapter";
import { ToastProvider } from "./steward-ui";

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false, refetchOnWindowFocus: false } } });
type Status = { passwordSet: boolean; authenticated: boolean; canSetup: boolean; requiresSetupLink?: boolean };
type Bootstrap = { authenticated: boolean; authStatus: Status; pages?: Page[]; modules?: { id: string; name: string }[]; today?: { approvals: unknown[] } } & Record<string, unknown>;
const aliases = { modules: "modules", pages: "pages", today: "today", runs: "runs", runtime: "runtime", recentChat: "recent-chat" } as const;
const original = new URL(location.href);
let setupToken = new URLSearchParams(original.hash.slice(1)).get("setup");
let setupKey = localStorage.getItem("chrona.accessKey") ?? "";
if (setupToken !== null) navigate(original.pathname + original.search, true);
const authEvents = new EventTarget();
let authEpoch = 0;
function log(event: string, error: unknown) { console.error(JSON.stringify({ component: "web", event, error: String(error) })); }
async function request(path: string, options: { method?: string; body?: unknown; raw?: boolean; authorization?: string } = {}) {
  const epoch = authEpoch;
  const response = await fetch(`/api/web${path}`, {
    method: options.method ?? "GET", credentials: "same-origin",
    headers: { ...(options.body !== undefined ? { "content-type": "application/json" } : {}), ...(options.authorization ? { authorization: options.authorization } : {}) },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/") && epoch === authEpoch) authEvents.dispatchEvent(new Event("change"));
    const detail = await response.json().catch(error => { log("response_decode_failed", error); return {}; });
    const message = path === "/auth/login" && response.status === 401 ? t("密码不正确，请重试。") : detail.message ?? detail.error ?? t("请求失败（{{value1}}）", { value1: response.status });
    throw new WebRequestError(message, response.status, detail.code);
  }
  return options.raw ? response.blob() : response.status === 204 ? null : response.json();
}
async function bootstrap() {
  let view = await request("/bootstrap") as Bootstrap;
  if (!view.authStatus.passwordSet && setupToken !== null) {
    const token = setupToken;
    setupToken = null;
    try {
      await request("/auth/setup-link", { method: "POST", body: { token } });
      view = { ...view, authStatus: await request("/auth/status") as Status };
    } catch (error) {
      log("setup_link_failed", error);
      const authStatus = await request("/auth/status") as Status;
      return { ...view, authStatus, authenticated: authStatus.authenticated, message: authStatus.passwordSet ? undefined : "首次设置链接无效、已使用或已过期。" };
    }
  }
  if (!view.authStatus.passwordSet && setupKey) view = { ...view, authStatus: await request("/auth/status", { authorization: `Bearer ${setupKey}` }) as Status };
  if (view.authStatus.passwordSet) { setupKey = ""; localStorage.removeItem("chrona.accessKey"); }
  if (!view.authenticated) queryClient.removeQueries({ predicate: query => query.queryKey[0] !== "bootstrap" });
  else {
    for (const [key, alias] of Object.entries(aliases)) {
      if (view[key] !== undefined) queryClient.setQueryData(["system", alias, {}], view[key]);
    }
    if (view.today) queryClient.setQueryData(["system", "approvals", {}], view.today.approvals);
  }
  return view;
}
function invalidate(scopes: string[]) {
  const keys = new Set(scopes.flatMap(scope => scope === "settings" ? [scope, "config-history", "generations", "providers", "provider-models", "module-settings"] : scope === "modules" ? [scope, "overview", "diagnostics"] : scope === "runs" ? [scope, "runtime"] : [scope]));
  if (keys.has("modules") || keys.has("approvals")) keys.add("onboarding-catalog");
  return queryClient.invalidateQueries({ predicate: query => query.queryKey[0] === "system" && keys.has(String(query.queryKey[1])) });
}
function useEvents(authenticated: boolean, epoch: number) {
  const [disconnected, setDisconnected] = useState(false);
  const [maintenance, setMaintenance] = useState(false);
  useEffect(() => {
    if (!authenticated) return;
    let connected = false, updating = false, retry: number | undefined;
    let events: EventSource;
    function connect() {
      events = new EventSource("/api/web/events");
      events.addEventListener("chrona-maintenance", () => {
        updating = true;
        setMaintenance(true);
        setDisconnected(true);
      });
      events.onopen = () => {
        updating = false;
        setMaintenance(false);
        setDisconnected(false);
        if (connected) {
          void invalidate(["today", "approvals", "runs", "modules", "pages", "settings", "recent-chat"]);
          if (!dirty()) void queryClient.refetchQueries({ type: "active", predicate: query => {
            const [scope, id, hash] = query.queryKey;
            if (scope !== "chrona-module" || query.state.error instanceof WebRequestError && query.state.error.code === "unknown") return false;
            return queryClient.getQueryData<Page[]>(["system", "pages", {}])?.some(page => page.moduleId === id && page.hash === hash &&
              safeModuleRead(page, query.queryKey)) ?? false;
          } });
        }
        connected = true;
      };
      events.onmessage = ({ data }) => {
        try {
          const event = JSON.parse(data);
          if (event.type === "system.invalidate") void invalidate(event.scopes);
          else if (event.type === "module.event") emitModuleEvent(event);
        } catch (error) { log("sse_event_failed", error); }
      };
      events.onerror = () => {
        setDisconnected(true);
        if (events.readyState !== EventSource.CLOSED) return;
        if (updating) retry = window.setTimeout(connect, 3000);
        else authEvents.dispatchEvent(new Event("change"));
      };
    }
    connect();
    return () => { window.clearTimeout(retry); events.close(); };
  }, [authenticated, epoch]);
  return { disconnected, maintenance: authenticated && maintenance };
}
const host: SystemHost = {
  web: request,
  tool: (target, args) => request("/call", { method: "POST", body: { target, args } }),
  auth: async (path, options = {}) => {
    if (path === "/status") {
      if (options.accessKey) setupKey = options.accessKey.trim();
      return queryClient.fetchQuery({ queryKey: ["bootstrap"], queryFn: bootstrap, staleTime: 0 });
    }
    const result = await request(`/auth${path}`, { ...options, authorization: path === "/setup" && setupKey ? `Bearer ${setupKey}` : undefined });
    if (path === "/setup" && window.location.pathname !== "/settings/providers") navigate("/onboarding", true);
    authEpoch++;
    authEvents.dispatchEvent(new Event("change"));
    return result;
  },
};
function systemRoute(url: URL): SystemParams {
  const path = url.pathname, [, section, id, sub] = path.split("/");
  const tab = url.searchParams.get("tab") ?? "overview";
  if (section === "modules") {
    if (id === "system" && sub) return { name: "system-app", id: decodeURIComponent(sub), tab, session: url.searchParams.get("session") ?? "" };
    return id ? { name: "app", id: decodeURIComponent(id), tab, session: "" } : { name: "system-apps" };
  }
  if (section === "apps") return tab === "status" ? { name: "module-status" } : { name: "apps" };
  if (path === "/onboarding") return { name: "onboarding" };
  if (path === "/settings/providers") return { name: "providers", provider: url.searchParams.get("provider"), onboarding: url.searchParams.get("onboarding") === "1" };
  if (section === "settings") return { name: "settings" };
  if (section === "activity") return { name: "activity", module: url.searchParams.get("module") ?? "", system: url.searchParams.get("tab") === "system" };

  if (section === "history" || section === "sessions") return { name: "error", message: t("该应用页面尚未登记或暂不可用。") };
  if (section === "chat" || section === "p") return { name: section === "chat" || id === "chat" ? "chat-unavailable" : "error", message: t("该应用页面尚未登记或暂不可用。") };
  return { name: "today" };
}
const pageLocation = (page: Page) => `/p/${page.module}/${page.id}`;
function WorkPageSettings({ page, open, setOpen }: { page: Page; open: boolean; setOpen: (open: boolean) => void }) {
  const settings = useModuleSettings(page.moduleId);
  if (!settings.data?.supported && !settings.data?.credentials.length) return null;
  return <>
    <Button variant="ghost" type="button" className="shell-page-settings" size="icon" aria-label={t("设置")} onClick={() => setOpen(true)}><Settings2 size={17} aria-hidden="true" /></Button>
    {open && <Sheet open title={t("{{value1}}的设置", { value1: page.title })} closeLabel={t("关闭")} className="app-settings-overlay" onClose={() => { void confirmDiscard().then(proceed => { if (proceed) setOpen(false); }); }}>
      <div className="app-settings-overlay-body"><ModuleSettingsPanel id={page.moduleId} name={page.module} onSave={() => emitModuleEvent({ type: "module.event", moduleId: page.moduleId, module: page.module, topic: "settings.saved", payload: null, at: new Date().toISOString() })} /></div>
    </Sheet>}
  </>;
}
function App() {
  useRouter();
  const locale = useLocale();
  const location = useLocation();
  const url = new URL(location, window.location.origin), path = url.pathname;
  const [epoch, setEpoch] = useState(authEpoch);
  const [settingsLocation, setSettingsLocation] = useState<string>();
  const [modal, setModal] = useState<{ origin: string; request: ModuleModalRequest | ModuleModalSlotRequest;
    action?: { key: string; offer: (text: string) => void } } | null>(null);
  const currentModal = useRef(modal);
  currentModal.current = modal;
  const state = useQuery({ queryKey: ["bootstrap"], queryFn: bootstrap, staleTime: Infinity });
  const authenticated = state.data?.authenticated ?? false;
  useEffect(() => {
    const refresh = () => { setEpoch(authEpoch); void queryClient.invalidateQueries({ queryKey: ["bootstrap"] }); };
    authEvents.addEventListener("change", refresh);
    return () => authEvents.removeEventListener("change", refresh);
  }, []);
  const { disconnected, maintenance } = useEvents(authenticated, epoch);
  const read = (tool: string) => ({ queryKey: ["system", tool, {}], queryFn: () => request(`/${tool}`), enabled: authenticated });
  const pageInventory = useQuery(read("pages"));
  const pages = useMemo(() => ((pageInventory.data ?? []) as Page[]).map(page => localizePage(page, locale)), [pageInventory.data, locale]);
  const pageRoot = path === "/chat" || path.startsWith("/chat/") ? "/chat" : path.split("/").slice(0, 4).join("/");
  const registered = authenticated ? pages.find(page => pageLocation(page) === (pageRoot === "/chat" ? "/p/chat/main" : pageRoot)) : undefined;
  const mounted = useRef<{ root: string; page?: Page }>({ root: pageRoot });
  const unsaved = useDirty();
  const pinned = authenticated && mounted.current.root === pageRoot && mounted.current.page && unsaved && mounted.current.page.revision !== registered?.revision;
  const selected = pinned ? mounted.current.page : registered;
  useEffect(() => { mounted.current = { root: pageRoot, page: selected }; }, [pageRoot, selected]);
  const tab = path === "/apps" ? url.searchParams.get("tab") : null;
  const embedded = authenticated && tab !== null
    ? pages.find(page => page.match?.slot === "apps.tab" && appsTabValue(page) === tab) : undefined;
  const catalog = useQuery({ ...read("modules"), enabled: authenticated && path === "/apps" && tab !== "status", refetchInterval: 10_000 });
  const homes = path === "/apps" && tab !== "status" && authenticated && !embedded ? pages.filter(page => page.match?.slot === "apps.home") : [];
  const home = homes.length === 1 ? homes[0] : undefined;
  const activePage = selected ?? embedded ?? home;
  const pageInstance = activePage && `${selected ? pageRoot : path}:${activePage.moduleId}:${activePage.revision}`;
  useEffect(() => {
    setSettingsLocation(undefined);
    setModal(null);
  }, [pageInstance]);
  useEffect(() => {
    if (path === "/today") navigate(`/${url.search}${url.hash}`, true);
    else if (path.startsWith("/apps/")) {
      const target = path === "/apps/system" ? "/modules" : `/modules${path.slice("/apps".length)}`;
      navigate(`${target}${url.search}${url.hash}`, true);
    } else if (path === "/chat/new" || path === "/conversations") {
      if (path === "/chat/new") url.searchParams.set("new", "1");
      navigate(`/chat${url.search}${url.hash}`, true);
    }
  }, [location]);
  const activeModal = pageInstance && modal?.origin === pageInstance ? modal.request : undefined;
  const modalInventory = useQuery({
    queryKey: ["system", "pages", { surface: "modal" }],
    queryFn: () => request("/pages?surface=modal") as Promise<Page[]>,
    enabled: Boolean(activeModal) || activePage?.module === "chat",
  });
  const modalPages = modalInventory.isError ? undefined : modalInventory.data;
  const actionKey = (page: Page) => JSON.stringify([page.moduleId, page.id, page.hash, page.revision]);
  const modalPage = activeModal && ("slot" in activeModal
    ? resolveModalSlot(modalPages, activeModal.slot)
    : modalPages?.find(page => page.module === activeModal.module && page.id === activeModal.id &&
        (!modal?.action || actionKey(page) === modal.action.key)));
  const inlineInventory = useQuery({
    queryKey: ["system", "pages", { surface: "inline" }],
    queryFn: () => request("/pages?surface=inline") as Promise<Page[]>,
    enabled: activePage?.layout === "workspace" || activePage?.module === "chat",
  });
  const inlinePages = inlineInventory.isError ? undefined : inlineInventory.data;
  const workspaceFiles = activePage?.module === 'chat' && inlinePages?.find(page => page.module === 'files' && page.id === 'workspace' && page.match?.slot === 'files.workspace');
  useEffect(() => {
    if (workspaceFiles) return prepareWorkspace(workspaceFiles);
  }, [workspaceFiles]);
  const sidebars = useMemo(() => inlinePages?.filter(page => page.match?.slot === "workspace.sidebar" && page.moduleId !== activePage?.moduleId)
    .map(page => localizePage(page, locale)).sort((a, b) => a.module.localeCompare(b.module) || a.id.localeCompare(b.id)), [inlinePages, activePage, locale]);
  const fileHandlers = useMemo(() => inlinePages?.flatMap(page => page.match?.slot === 'files.open' ? [{ ...page.match,
    module: page.module, id: page.id, title: localizePage(page, locale).title }] : []), [inlinePages, locale]);
  const deps = useMemo<Deps | null>(() => activePage && pageInstance ? { ...registeredDeps(activePage, request, navigate),
    ...(selected && { route: registeredRoute(new URL(location, window.location.origin), pageRoot, navigate) }),
    openSettings: () => setSettingsLocation(pageInstance),
    renderSidebar: activePage.layout === "workspace" && (sidebars?.length || activePage.module === "chat") ? options =>
      <WorkspaceSidebar {...options} panels={sidebars ?? []} pages={pages} deps={page => registeredDeps(page, request, navigate)} /> : undefined,
    openModal: request => setModal({ origin: pageInstance, request }),
    closeModal: () => setModal(null),
    ...(activePage.module === "chat" && {
      chatActions: (activePage.id === 'main' ? modalPages ?? [] : []).flatMap(page => {
        const match = page.match;
        if (match?.slot !== 'chat.commands' && match?.slot !== 'chat.conversation-actions') return [];
        const key = actionKey(page);
        return [{ key, module: page.module, title: localizePage(page, locale).title,
          command: match.slot === 'chat.commands' ? match.command : undefined,
          conversationAction: match.slot === 'chat.conversation-actions' || !!match.conversationAction,
          open: (conversationId: string | undefined, offer: (text: string) => void) => setModal({ origin: pageInstance,
            request: { module: page.module, id: page.id, props: { conversationId } }, action: { key, offer } }),
          isCurrent: async () => {
            const result = await modalInventory.refetch();
            return !result.isError && !!result.data?.some(candidate => actionKey(candidate) === key);
          },
        }];
      }).sort((a, b) => a.module.localeCompare(b.module, 'en') || a.key.localeCompare(b.key, 'en')),
      openModalSlot: request => setModal({ origin: pageInstance, request }),
    }),
    ...((activePage.module === 'files' || activePage.module === 'chat') && {
      fileHandlers,
      renderInline: (input, fallback) => activePage.module === 'files' && input.slot !== 'files.open' ? fallback : renderInlineSlot(inlinePages, input, fallback, page => ({
        ...registeredDeps(page, request, navigate),
        ...(input.slot === 'files.workspace' && { fileHandlers, renderInline: (nested, otherwise) => nested.slot === 'files.open'
          ? renderInlineSlot(inlinePages, nested, otherwise, child => registeredDeps(child, request, navigate)) : otherwise }),
      })),
    }),
  } : null, [activePage, pageInstance, selected, pageRoot, location, inlinePages, modalPages, locale, sidebars, pages, fileHandlers]);
  const launchers = home && pages.filter(page => !page.match).map(page => {
    const { module, id, title, description, icon } = localizePage(page, locale);
    return { module, id, title, description, icon };
  });
  const statuses = activePage?.props?.showAppStatus === true && !catalog.isError && (catalog.data as App[] | undefined)?.map(app => {
    const { compact, problem } = moduleStatus(app);
    return { name: app.name, id: app.id, hash: app.activeHash, label: compact, problem };
  });
  const recovery = (page: Page | undefined, retryLoad?: () => void) => <ModuleRecovery key={pageInstance ?? pageRoot}
    name={page?.module ?? (pageRoot === "/chat" ? "chat" : path.split("/")[2] ?? "")} page={page} host={host}
    pinned={!!pinned} loading={pageInventory.isPending} inventoryError={pageInventory.isError} retryLoad={retryLoad} />;
  const statusProps = statuses ? { appStatuses: statuses } : activePage?.props?.showAppStatus && catalog.isError ? { statusUnavailable: true } : {};
  const pageView = activePage && deps && <PageView recover={retry => recovery(activePage, retry)}
    key={`${activePage.moduleId}:${activePage.id}:${activePage.revision}`} deps={deps}
    page={embedded || home ? { ...activePage, props: { ...activePage.props, embedded: true, ...statusProps, ...(home ? { launchers } : {}) } } : activePage} />;
  const params = systemRoute(url);
  const status = state.data?.authStatus;
  const mode = !status ? "error" : status.passwordSet ? "login" : status.canSetup ? "setup" : status.requiresSetupLink ? "setup-link" : "bootstrap";
  let content: ReactNode;
  if (state.isPending) content = <p className="shell-loading" role="status">{t("加载中……")}</p>;
  else if (!authenticated) content = <SystemView params={{ name: "login", mode, message: state.error ? String(state.error) : state.data?.message as string | undefined }} host={host} navigate={navigate} />;
  else if (selected || path.startsWith("/p/") || pageRoot === "/chat") {
    content = <>{recovery(selected)}{pageView}</>;
  }
  else content = <SystemView key={params.name}
    params={params.name === "apps" ? { ...params, ...(embedded ? { tab: { value: appsTabValue(embedded), content: pageView } } : {}), ...(home ? { home: pageView } : {}) } : params}
    host={host} navigate={navigate} />;
  const links = [{ href: statusHref, label: "运行状态" }];
  const mind = pages.find(page => page.module === "mind" && page.id === "main");
  if (mind && mind !== selected) links.unshift({ href: feedbackHref(mind, selected, url), label: "反馈此页" });
  return <EventsDisconnected.Provider value={disconnected}>
    {maintenance && <div role="status" className="kernel-maintenance">{t("内核正在更新，恢复后将自动重连。请保留此页面。")}</div>}
    <AppShell authenticated={authenticated} path={path} pageTitle={selected?.title} pageActions={activePage && <SystemProviders host={host}><WorkPageSettings key={pageLocation(activePage)} page={activePage} open={pageInstance !== undefined && settingsLocation === pageInstance} setOpen={open => setSettingsLocation(open ? pageInstance : undefined)} /></SystemProviders>} layout={selected?.layout ?? "document"} navigationPages={pages.filter(page => page.match?.slot !== "apps.home")} links={links} logout={async () => { try { await host.auth!("/logout", { method: "POST", body: {} }); } catch (error) { log("logout_failed", error); } }}>{content}{activeModal && <ModuleModalOverlay request={activeModal} title={modalPage && localizePage(modalPage, locale).title} loading={modalInventory.isPending} onClose={() => setModal(null)}>
    {modalPage && <PageView key={`${modalPage.revision}:${JSON.stringify(activeModal.props)}`} page={{ ...modalPage, props: { ...modalPage.props, ...activeModal.props } }}
      deps={{ ...registeredDeps(modalPage, request, navigate), fileHandlers: deps?.fileHandlers, renderInline: deps?.renderInline, closeModal: () => { if (currentModal.current === modal) setModal(null); },
        ...(modal?.action && { offerDraftText(text: string) {
          if (currentModal.current !== modal || typeof text !== 'string' || !text.trim() || text.length > 100_000) return;
          currentModal.current = null;
          setModal(null);
          modal.action!.offer(text);
        } }),
      }}
      {...("slot" in activeModal && {
        fallback: <ModuleModalFallback copyText={activeModal.fallbackCopyText ?? activeModal.props.path} />,
        loadingFallback: <ModuleModalFallback loading />,
      })} />}
  </ModuleModalOverlay>}</AppShell></EventsDisconnected.Provider>;
}

createRoot(document.getElementById("web-root")!).render(<QueryClientProvider client={queryClient}><ToastProvider><ConfirmationProvider><App /></ConfirmationProvider></ToastProvider></QueryClientProvider>);
