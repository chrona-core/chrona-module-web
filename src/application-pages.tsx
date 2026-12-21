import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { Button, Select, Sheet } from "./ui";
import { useTranslation } from "./locale";
import { pageHref } from "./system/registered-pages";
import type { SidebarOptions } from "../extension-slots";
import { LoadedPage, ModuleErrorBoundary, pageKey } from "./module-loader";
import { EventsDisconnected, ModuleHostProvider } from "./module-host";
import { OverlayContainer } from "./overlay-container";
import type { Deps, Page } from "./registered-page";
import { additiveInlineSlots, matchesInlineSlot, type InlineInput } from "../extension-slots";

export function PageView({ page, deps, recover, fallback, loadingFallback = fallback }: { recover?: (retry: () => void) => ReactNode; page: Page; deps: Deps; fallback?: ReactNode; loadingFallback?: ReactNode }) {
  const eventsDisconnected = useContext(EventsDisconnected);
  const scopedHost = useMemo(() => ({ ...deps, eventsDisconnected, module: page.module, moduleId: page.moduleId, id: page.id, hash: page.hash, revision: page.revision, props: page.props }), [page, deps, eventsDisconnected]);
  const container = useRef<HTMLDivElement>(null);
  return <div ref={container} className="chrona-app-surface" data-chrona-app={page.module} data-layout={page.layout} data-chrona-surface={page.surface} data-chrona-revision={page.revision}>
    <OverlayContainer.Provider value={container}>
      <ModuleHostProvider value={scopedHost}><ModuleErrorBoundary key={pageKey(page)} page={page} recover={recover} fallback={fallback}>
        {attempt => <LoadedPage page={page} attempt={attempt} fallback={loadingFallback} />}
      </ModuleErrorBoundary></ModuleHostProvider>
    </OverlayContainer.Provider>
  </div>;
}

export function WorkspaceSidebar({ panels: registered, workspaceFiles, pages, deps, drawer, onClose, conversationId, contextId }: SidebarOptions & {
  panels: Page[]; pages: Page[]; deps(page: Page): Deps;
}) {
  const t = useTranslation();
  const panels = workspaceFiles ? registered.filter(page => page.module !== "files") : registered;
  const [selected, select] = useState(() => workspaceFiles ? "workspace" : panels[0] ? pageKey(panels[0]) : "");
  const panel = panels.find(page => pageKey(page) === selected);
  const local = selected === "workspace" && workspaceFiles;
  useEffect(() => { if (!panel && !local) onClose(); }, [panel, local, onClose]);
  if (!panel && !local) return null;
  const home = panel && pages.find(page => page.moduleId === panel.moduleId && page.id === "main");
  const input = { slot: "workspace.sidebar", conversationId, contextId };
  const body = <>
    <div className="workspace-panel-actions">
      <Select hideLabel label={t("切换扩展")} value={selected} onChange={select} options={[...(workspaceFiles ? [{ value: "workspace", label: workspaceFiles.title }] : []), ...panels.map(page => ({
        value: pageKey(page), label: panels.some(other => other !== page && other.title === page.title) ? page.title + " · " + page.module + "/" + page.id : page.title,
      }))]} />
      {panel && home && <Button variant="ghost" size="icon-sm" aria-label={t("打开完整应用")} title={t("打开完整应用")} onClick={() => deps(panel).navigate(pageHref(home))}><ArrowUpRight size={16} /></Button>}
      {!drawer && <Button variant="ghost" size="icon-sm" aria-label={t("关闭扩展面板")} onClick={onClose}><X size={16} /></Button>}
    </div>
    <div className="workspace-panel-body">
      {panel ? <PageView key={JSON.stringify([selected, conversationId, contextId])} page={{ ...panel, props: { ...panel.props, input } }} deps={deps(panel)} /> : workspaceFiles?.content}
    </div>
  </>;
  return drawer ? <Sheet open title={t("扩展面板")} closeLabel={t("关闭扩展面板")} onClose={onClose}>{body}</Sheet> :
    <aside className="workspace-panel" aria-label={t("扩展面板")} onKeyDown={event => {
      if (event.key === "Escape" && !event.defaultPrevented) { event.stopPropagation(); onClose(); }
    }}>{body}</aside>;
}

export function renderInlineSlot(pages: Page[] | undefined, input: InlineInput, fallback: ReactNode, deps: (page: Page) => Deps) {
  const matches = pages?.filter(page => matchesInlineSlot(page.match, input) &&
    (input.slot !== 'files.workspace' || (page.module === 'files' && page.id === 'workspace')) &&
    (input.slot !== 'files.open' || (page.module === input.module && page.id === input.id))) ?? [];
  const render = (page: Page, unavailable: ReactNode) => <PageView key={pageKey(page)}
    page={{ ...page, props: { ...page.props, input } }} fallback={unavailable} deps={deps(page)} />;
  if (additiveInlineSlots.some(slot => slot === input.slot)) {
    return <>{fallback}{matches.sort((a, b) => a.module.localeCompare(b.module, "en") || a.id.localeCompare(b.id, "en"))
      .map(page => render(page, null))}</>;
  }
  return matches.length === 1 ? render(matches[0]!, fallback) : fallback;
}
