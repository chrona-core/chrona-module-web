import { Button, Disclosure, revealActiveTab } from "../controls";
import { Activity, ArrowLeft, ArrowUpRight, LayoutList, Pause, Play, Settings2, Wrench } from "lucide-react";
import { ModuleSettingsPanel, useModuleSettings } from "./declarative-settings";
import { PinAppButton } from "../pinned-apps";
import { useLocale, useTranslation } from "../locale";
import { Card, List, Stack, Time } from "../ui";
import {
  localizePage,
  pageHref,
  pagesForApp,
  type RegisteredPage,
} from "./registered-pages";
import { moduleStatus, diagnosticsHref } from "./module-status";
import { DiagnosticsPanel } from "./diagnostics";
import { ActivityList, type ActivityItem } from "./activity";
import { toolLabel, type App, type Overview, type Tool } from "./detail-types";
import { runtimeCapabilityText, runtimeCapabilityBoundary } from "./runtime";
import { ToolForm, ToolContract } from "./forms";
import { AppRemoval, SystemAction } from "./components";
import { useQuery, QueryStatus } from "./query";
export const APP_TABS = [
  ["overview", "概览"],
  ["settings", "设置"],
  ["tools", "诊断与高级"],
  ["activity", "活动"],
];
export const SYSTEM_TABS = [
  ["overview", "概览"],
  ["tools", "工具"],
  ["activity", "活动"],
];
const tabIcons = { overview: LayoutList, settings: Settings2, tools: Wrench, activity: Activity };
export const selectedTab = (tab: string, system = false, session = "") =>
  session ? "overview" : !system && tab === "versions" ? "tools" : (system ? SYSTEM_TABS : APP_TABS).some(([key]) => key === tab) ? tab : "overview";
export type DetailRoute = { id: string; tab: string; session: string };
export const toolsForModule = (tools: Tool[] | undefined, name: string) =>
  (tools ?? []).filter((tool) => toolLabel(tool).startsWith(`${name}.`));
function Contracts({ name, system }: { name: string; system: boolean }) {
  const t = useTranslation();
  const tools = useQuery<Tool[]>("tools", { query: name }),
    user = useQuery<Tool[]>("tools", { query: name, audience: "user" }, 0, !system);
  const allowed = new Set(toolsForModule(user.data, name).map((tool) => JSON.stringify(tool.target)));
  return (
    <>
      <p className="muted">{t("这里只展示当前可发现的合同；能否执行由调用时的权限和模块状态决定。")}</p>
      <QueryStatus query={tools} />
      {!system ? <QueryStatus query={user} /> : null}
      {tools.data ? (
        <List empty={t("当前没有可发现的工具。")}>
          {toolsForModule(tools.data, name).map((tool) => (
            <div key={JSON.stringify(tool.target)}>
              <ToolContract props={{ tool }} />
              {allowed.has(JSON.stringify(tool.target)) ? <ToolForm props={{ tool }} /> : null}
            </div>
          ))}
        </List>
      ) : null}
    </>
  );
}
function AppOverview({ app, pages }: { app: App; pages?: RegisteredPage[] }) {
  const t = useTranslation();
  const locale = useLocale();
  const statuses: Record<string, string> = {
    active: app.activeHash ? t("已启用") : t("尚未启用"),
    paused: t("已暂停"),
    migrating: t("数据处理中"),
  };
  const launchers = pagesForApp(pages, app).map(page => localizePage(page, locale));
  const paused = app.status === "paused";
  const canChangeStatus = app.activeHash && ((app.status === "active" && app.capabilities.disable) || (paused && app.capabilities.enable));
  const canRemove = app.activeHash && app.capabilities.remove && app.status !== "migrating";
  const StatusIcon = paused ? Play : Pause;
  return <div className="app-management-overview">
    <div className="app-management-summary">
      <div><strong>{statuses[app.status] ?? app.status}</strong><span>{app.origin === "kernel" ? t("内置") : t("外置")} · {moduleStatus(app).label}</span></div>
      <div><strong>{t("当前版本")}</strong><code>{app.activeHash?.slice(0, 8) || t("无")}</code></div>
    </div>
    <a className="app-management-link" href={diagnosticsHref(app.id)}>{t("运行时间线")}<ArrowUpRight size={16} aria-hidden="true" /></a>
    {app.origin === "kernel" && !app.capabilities.update && <p className="muted">{t("受保护模块，代码随 Chrona 发版更新；可查看状态、工具合同和诊断。")}</p>}
    {app.description && <p className="muted">{app.description}</p>}
    {launchers.length > 0 && <div className="row">
      {launchers.map(page => <a className="app-management-link" key={page.id} href={pageHref(page)}>{page.title}<ArrowUpRight size={16} aria-hidden="true" /></a>)}
    </div>}
    {canChangeStatus && <section className="app-management-lifecycle">
      <h3>{t("运行管理")}</h3>
      <div className="row">
        <SystemAction props={{
          icon: <StatusIcon size={16} aria-hidden="true" />,
          variant: "outline",
          label: paused ? t("恢复") : t("暂停"),
          tool: paused ? "module-enable" : "module-disable",
          args: { id: app.id },
          confirm: paused
            ? t("恢复 {{value1}}？应用及随暂停停止的日程将恢复运行。", { value1: app.name })
            : t("暂停 {{value1}}？应用和它的日程会停止，数据和文件会保留。", { value1: app.name }),
        }} />
      </div>
    </section>}
    {canRemove && <section className="app-management-lifecycle app-management-danger">
      <h3>{t("危险区域")}</h3>
      <div className="row"><AppRemoval props={{ moduleId: app.id, name: app.name }} /></div>
    </section>}
  </div>;
}
function Versions({ app }: { app: App }) {
  const t = useTranslation();
  return (
    <List empty={t("还没有版本记录。")}>
      {app.versions.slice(0, 20).map((version) => (
        <div key={version.hash}>
          <Time value={version.createdAt} />
          <p>
            {version.hash.slice(0, 8)} · {version.hash === app.activeHash ? t("当前") : version.status}
          </p>
          {version.errors ? <p className="error">{version.errors.join("；")}</p> : null}
          {app.capabilities.rollback &&
          app.status !== "migrating" &&
          app.activeHash &&
          version.status === "approved" &&
          version.hash !== app.activeHash ? (
            <SystemAction
              props={{
                label: t("回滚到此版本"),
                tool: "module-rollback",
                args: { id: app.id, hash: version.hash },
                confirm: t("回滚 {{value1}} 到 {{value2}}？如需恢复数据，会另行请你确认。", { value1: app.name, value2: version.hash.slice(0, 8) }),
              }}
            />
          ) : null}
        </div>
      ))}
    </List>
  );
}
function Advanced({ app }: { app: App }) {
  const t = useTranslation();
  return <Stack>
    <DiagnosticsPanel app={app} />
    <Disclosure title={t("工具契约")}><Contracts name={app.name} system={false} /></Disclosure>
    <Disclosure title={t("版本与回滚")}><Versions app={app} /></Disclosure>
  </Stack>;
}
function AppActivity({ app }: { app: App }) {
  const t = useTranslation();
  const recent = useQuery<ActivityItem[]>("detail-activity", { module: app.name });
  return (
    <>
      <QueryStatus query={recent} />
      {recent.data ? <ActivityList items={recent.data} module={app.name} /> : null}
      <a href={`/activity?module=${encodeURIComponent(app.name)}`}>{t("查看全部活动")}</a>
      <h3>{t("最近运行")}</h3>
      <List empty={t("还没有运行记录。")}>
        {app.runs.map((run) => (
          <div key={run.createdAt}>
            <Time value={run.createdAt} />
            <p className={run.error ? "error" : undefined}>
              {run.triggerId} ·{" "}
              {run.error ||
                (run.exitCode === null ? t("尚无退出结果") : run.exitCode === 0 ? t("成功") : t("退出码 {{value1}}", { value1: run.exitCode }))}
            </p>
          </div>
        ))}
      </List>
    </>
  );
}
function KernelOverview({ view, id }: { view: Overview; id: string }) {
  const t = useTranslation();
  return (
    <>
      {view.runtime ? (
        <>
          <p>{view.runtime.responsibility}</p>
          <p>{runtimeCapabilityText(view.runtime)}</p>
          <p>{view.runtime.configuration}</p>
        </>
      ) : (
        <p>{view.description && t(view.description)}</p>
      )}
      {id === "modules" ? (
        <>
          <h2>{t("模块创作")}</h2>
          <p className="muted">{t("普通 author 模块通过准备、写入、读取、列出文件、查看源码、提交和回执工具处理创作材料。")}</p>
          <a href="/apps">{t("查看 Author 应用及工具")}</a>
        </>
      ) : null}
      {id === "agent" ? <a href="/settings">{t("打开内核预算设置")}</a> : null}
    </>
  );
}
function KernelActivity({ name }: { name: string }) {
  const recent = useQuery<ActivityItem[]>("detail-activity", { module: name });
  return (
    <>
      <QueryStatus query={recent} />
      {recent.data ? <ActivityList items={recent.data} module={name} /> : null}
    </>
  );
}
export function Detail({ route, system = false, overlay }: {
  route: DetailRoute;
  system?: boolean;
  overlay?: { setTab: (tab: string) => void };
}) {
  const t = useTranslation();
  const overview = useQuery<Overview>("overview", { id: route.id }, 5),
    pages = useQuery<RegisteredPage[]>("pages", {}, 5, !system);
  const view = overview.data, app = view?.app;
  const settings = useModuleSettings(route.id, !system && !!app && route.tab !== "tools");
  if (view && !system && !app) return <Card title={t("应用")}><p role="alert">{t("没有这个应用")}</p></Card>;
  const selected = selectedTab(route.tab, system, system ? route.session : "");
  const tabs = system ? SYSTEM_TABS : APP_TABS.filter(([key]) => {
    if (key === "settings") return selected === "tools" || !!settings.data?.supported || !!settings.data?.credentials.length || selected === "settings" && !settings.data;
    return true;
  });
  const tab = tabs.some(([key]) => key === selected) ? selected : "overview";

  const id = encodeURIComponent(route.id);
  const base = system ? `/modules/system/${id}` : `/modules/${id}`;
  return <div className="app-management">
    {!overlay && <a className="app-management-link" href={system ? "/activity?tab=system" : "/apps"}><ArrowLeft size={16} aria-hidden="true" />{t(system ? "系统管理" : "返回应用目录")}</a>}
    {(!overlay || app && pages.data) && <div className="app-detail-navigation">
      {!overlay && <h1 className="settings-page-title">{system ? t("{{value1}} · 内核", { value1: route.id }) : app?.name ?? route.id}</h1>}
      {app && pages.data && <PinAppButton pages={pagesForApp(pages.data, app)} />}
    </div>}
    {system && <p className="muted">{t("内核接口，随 Chrona 版本更新。")} {view?.runtime ? runtimeCapabilityBoundary() : t("在此查看合同与运行记录。")}</p>}
    <nav ref={list => revealActiveTab(list)} className="app-management-tabs" aria-label={t("应用标签")}>
      {tabs.map(([key, label]) => {
        const Icon = tabIcons[key as keyof typeof tabIcons];
        const content = <><Icon size={16} aria-hidden="true" />{t(label)}</>;
        return overlay
          ? <Button variant="ghost" key={key} type="button" aria-current={tab === key ? "page" : undefined} onClick={() => { if (tab !== key) overlay.setTab(key); }}>{content}</Button>
          : <a key={key} href={`${base}?tab=${key}`} aria-current={tab === key ? "page" : undefined} className={tab === key ? "selected" : undefined}>{content}</a>;
      })}
    </nav>
    <div className="app-management-content">
      <Stack>
        <QueryStatus query={overview} />
        {view && <DetailContent tab={tab} system={system} route={route} view={view} app={app} pages={pages} />}
      </Stack>
    </div>
  </div>;
}

function DetailContent({
  tab,
  system,
  route,
  view,
  app,
  pages,
}: {
  tab: string;
  system: boolean;
  route: DetailRoute;
  view: Overview;
  app?: App;
  pages: ReturnType<typeof useQuery<RegisteredPage[]>>;
}) {
  const name = system ? route.id : app!.name;
  switch (tab) {
    case "tools":
      return system ? <Contracts name={name} system /> : <Advanced app={app!} />;
    case "settings":
      return <ModuleSettingsPanel id={app!.id} name={app!.name} />;
    case "activity":
      return system ? <KernelActivity name={name} /> : <AppActivity app={app!} />;
    default:
      return system ? <KernelOverview view={view} id={route.id} /> : <AppOverview app={app!} pages={pages.data} />;
  }
}
