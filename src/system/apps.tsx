import { PageHeader, FilterBar, Select, SectionPanel, StatusBanner } from "../ui";
import { Badge, ItemRow } from "../steward-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Tabs } from "../controls";
import { useLocale, useTranslation } from "../locale";
import { navigate } from "../router";
import { AlertTriangle, ArrowUpRight, Cpu, Wrench } from "lucide-react";
import type { App } from "./detail-types";
import { appLauncher, appsTabValue, localizePage, pageHref, pageIcon, settingsHref, type RegisteredPage } from "./registered-pages";
import { runtimeText } from "./text";
import { useQuery, QueryStatus } from "./query";

import { PagePinToggle, isCore } from "../pinned-apps";

type SystemApp = { name: string; description: string };
export type AppsTab = { value: string; content: ReactNode };
const myApps = "my-apps";
export function AppsPage({ tab, home }: { tab?: AppsTab; home?: ReactNode }) {
  const t = useTranslation();
  const locale = useLocale();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const tabList = useRef<HTMLDivElement>(null);
  const pages = useQuery<RegisteredPage[]>("pages");
  const apps = useQuery<App[]>("modules");
  const providers = useQuery<{ items: { moduleId: string }[]; remoteModule?: { id: string } | null }>("providers");
  const providerModules = new Set(providers.data?.items.map(provider => provider.moduleId));
  if (providers.data?.remoteModule) providerModules.add(providers.data.remoteModule.id);
  const term = search.trim().toLocaleLowerCase();
  const matches = (...values: (string | undefined)[]) => !term || values.some(value => value?.toLocaleLowerCase().includes(term));
  const inCategory = (id: string) => category === "all" || (category === "providers") === providerModules.has(id);
  const localizedPages = (pages.data ?? []).map(page => localizePage(page, locale));
  const contributions = localizedPages.filter(page => page.match?.slot === "apps.tab")
    .sort((a, b) => a.module.localeCompare(b.module, "en") || a.id.localeCompare(b.id, "en"));
  const hasTabs = contributions.length > 0;
  useEffect(() => {
    const list = tabList.current;
    if (!list) return;
    const revealSelected = () => {
      const options = { block: "nearest", inline: "nearest", container: "nearest" } as const;
      list.querySelector('[aria-selected="true"]')?.scrollIntoView(options);
    };
    revealSelected();
    const resize = new ResizeObserver(revealSelected);
    resize.observe(list);
    return () => resize.disconnect();
  }, [tab?.value, contributions.length, locale]);
  const launchers = localizedPages.filter(page => !page.match
    && inCategory(page.moduleId) && matches(page.title, page.module, page.moduleId, page.description));
  const installed = (apps.data ?? []).filter(app => inCategory(app.id)).map(app => ({
    ...app, launcher: appLauncher(pages.data, app, locale),
  })).filter(app => matches(app.name, app.id, app.description, app.launcher?.title, app.launcher?.description));
  const attention = (app: App) => Boolean(app.activeHash && app.status !== "paused"
    && ["unavailable", "unknown", "backoff"].includes(app.health.runtime?.state ?? ""));
  const flagged = installed.filter(attention);
  const categories = [
    { value: "all", label: t("全部") },
    { value: "apps", label: t("应用与服务") },
    { value: "providers", label: t("执行提供方") },
  ];
  const renderAppRow = (app: typeof installed[number]) => {
    const { launcher } = app;
    const Icon = launcher ? pageIcon(launcher.icon) : Cpu;
    const state = !app.activeHash ? t("尚未启用") : app.status === "paused" ? t("已暂停") : runtimeText(app.health);
    const tone = attention(app) ? "warning" : app.status === "paused" || !app.activeHash ? "neutral" : "success";
    return <ItemRow
      icon={<Icon size={15} />}
      title={launcher?.title ?? app.name}
      subtitle={[launcher && launcher.title !== app.name && app.name, launcher?.description ?? app.description].filter(Boolean).join(" · ")}
      badge={<Badge variant={tone}>{state}</Badge>}
      href={`/modules/${encodeURIComponent(app.id)}`}
      primaryAction={launcher && <a className="ui-button" data-size="xs" data-variant="outline" href={pageHref(launcher)}>{t("打开")}<ArrowUpRight size={14} aria-hidden="true" /></a>}
      menuLabel={t("管理{{value1}}", { value1: app.name })}
      menuItems={[{ label: t("应用设置"), href: settingsHref(app.id) }]}
    />;
  };
  const filters = <FilterBar searchValue={search} onSearchChange={setSearch}
    searchPlaceholder={t("名称、标识或说明")} searchLabel={t("搜索应用")}
    onReset={term || category !== "all" ? () => { setSearch(""); setCategory("all"); } : undefined}>
    <Select label={t("模块类别")} value={category} onChange={setCategory} options={categories} />
  </FilterBar>;
  const directory = <div className="grid gap-[12px]">
    {hasTabs && filters}
    {category !== "all" && <QueryStatus query={providers} />}
    <SectionPanel title={t("应用页面")} count={pages.data && launchers.length} flush>
      <QueryStatus query={pages} />
      {launchers.length ? <ul className="apps-catalog-grid">{launchers.map(page => {
        const Icon = pageIcon(page.icon);
        return <li className="apps-catalog-card" key={`${page.moduleId}/${page.id}`}>
          <a className="app-launch" href={pageHref(page)}>
            <span className="apps-catalog-icon"><Icon aria-hidden="true" size={16} /></span>
            <strong>{page.title}</strong>
            {isCore(page) && <ArrowUpRight className="apps-catalog-arrow" aria-hidden="true" size={15} />}
            {page.description && <p>{page.description}</p>}
          </a>
          <PagePinToggle page={page} />
        </li>;
      })}</ul> : pages.data && <div className="ui-bounded-footer">{t(term || category !== "all" ? "没有匹配的应用。" : "暂无可打开的应用页面。")}</div>}
    </SectionPanel>
    <SectionPanel title={t("已安装应用")} count={apps.data ? installed.length : undefined} flush>
      <QueryStatus query={apps} />
      {flagged.length > 0 && <StatusBanner tone="warning" icon={<AlertTriangle size={16} aria-hidden="true" />}
        title={t("需要处理的应用（{{value1}}）", { value1: flagged.length })} />}
      {installed.length ? <ul className="ui-item-list apps-installed">{[...flagged, ...installed.filter(app => !attention(app))].map(app => <li key={app.id}>{renderAppRow(app)}</li>)}</ul>
        : apps.data && <div className="ui-bounded-footer">{t("没有匹配的应用。")}</div>}
    </SectionPanel>
  </div>;
  return <Tabs.Root className="app-directory apps-catalog" value={tab?.value ?? myApps}
    onValueChange={value => navigate(value === myApps ? "/apps" : `/apps?tab=${value}`)}>
    <PageHeader level={1} title={t("应用")} filters={hasTabs || home ? undefined : filters} tabs={hasTabs &&
      <Tabs.List ref={tabList} className="ui-tabs flex-nowrap overflow-x-auto" aria-label={t("应用")}>
        <Tabs.Tab className="flex-none whitespace-nowrap" value={myApps}>{t("我的应用")}</Tabs.Tab>
        {contributions.map(page => {
          const value = appsTabValue(page), Icon = pageIcon(page.icon);
          return <Tabs.Tab key={value} value={value} title={page.description} className="inline-flex flex-none items-center gap-[6px] whitespace-nowrap">
            <Icon size={15} aria-hidden="true" />{page.title}
          </Tabs.Tab>;
        })}
      </Tabs.List>} />
    {hasTabs ? <Tabs.Panel value={myApps}>{home ?? directory}</Tabs.Panel> : home ?? directory}
    {tab && <Tabs.Panel key={tab.value} value={tab.value}>{tab.content}</Tabs.Panel>}
  </Tabs.Root>;
}

export function SystemAppsPage() {
  const t = useTranslation();
  const system = useQuery<SystemApp[]>("system-apps");
  return <SectionPanel title={t("内核接口")} count={system.data?.length || undefined} flush>
      <QueryStatus query={system} />
      {system.data?.length ? <ul className="ui-item-list">
        {system.data.map(app => <li key={app.name}>
          <ItemRow
            icon={<Wrench size={15} />}
            title={app.name}
            subtitle={t(app.description)}
            href={`/modules/system/${encodeURIComponent(app.name)}`}
            primaryAction={<a className="ui-button" data-size="xs" data-variant="ghost" href={`/modules/system/${encodeURIComponent(app.name)}`}>{t("详情")}<ArrowUpRight size={14} aria-hidden="true" /></a>}
          />
        </li>)}
      </ul> : system.data && <div className="ui-bounded-footer"><span>{t("当前没有已登记的内核接口。")}</span></div>}
    </SectionPanel>;
}
