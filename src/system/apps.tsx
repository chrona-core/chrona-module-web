import { PageHeader, FilterBar, Select, SectionPanel, StatusBanner } from "../ui";
import { Badge, ItemRow } from "../steward-ui";
import { useState } from "react";
import { useLocale, useTranslation } from "../locale";
import { AlertTriangle, ArrowUpRight, Cpu, Wrench } from "lucide-react";
import type { App } from "./detail-types";
import { localizePage, pageHref, type RegisteredPage } from "./registered-pages";
import { runtimeText } from "./text";
import { useQuery, QueryStatus } from "./query";

import { PagePinToggle, isCore } from "../pinned-apps";
import { pageIcon } from "./registered-pages";

type SystemApp = { name: string; description: string };
export function AppsPage() {
  const t = useTranslation();
  const locale = useLocale();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const pages = useQuery<RegisteredPage[]>("pages");
  const apps = useQuery<App[]>("modules");
  const providers = useQuery<{ items: { moduleId: string }[]; remoteModule?: { id: string } | null }>("providers");
  const providerModules = new Set(providers.data?.items.map(provider => provider.moduleId));
  if (providers.data?.remoteModule) providerModules.add(providers.data.remoteModule.id);
  const term = search.trim().toLocaleLowerCase();
  const matches = (...values: (string | undefined)[]) => !term || values.some(value => value?.toLocaleLowerCase().includes(term));
  const inCategory = (id: string) => category === "all" || (category === "providers") === providerModules.has(id);
  const store = pages.data?.find(page => page.module === 'store' && page.id === 'main');
  const launchers = (pages.data ?? []).map(page => localizePage(page, locale))
    .filter(page => inCategory(page.moduleId) && matches(page.title, page.module, page.description));
  const installed = apps.data?.filter(app => inCategory(app.id) && matches(app.name, app.id, app.description)) ?? [];
  const attention = (app: App) => Boolean(app.activeHash && app.status !== "paused"
    && ["unavailable", "unknown", "backoff"].includes(app.health.runtime?.state ?? ""));
  const flagged = installed.filter(attention);
  const categories = [
    { value: "all", label: t("全部") },
    { value: "apps", label: t("应用与服务") },
    { value: "providers", label: t("执行提供方") },
  ];
  const renderAppRow = (app: App) => {
    const state = !app.activeHash ? t("尚未启用") : app.status === "paused" ? t("已暂停") : runtimeText(app.health);
    const tone = attention(app) ? "warning" : app.status === "paused" || !app.activeHash ? "neutral" : "success";
    return <ItemRow
      icon={<Cpu size={15} />}
      title={app.name}
      subtitle={app.description ?? undefined}
      badge={<Badge variant={tone}>{state}</Badge>}
      href={`/modules/${encodeURIComponent(app.id)}`}
      primaryAction={<a className="ui-button" data-size="xs" data-variant="ghost" href={`/modules/${encodeURIComponent(app.id)}`}>{t("查看应用")}<ArrowUpRight size={14} aria-hidden="true" /></a>}
    />;
  };
  return <div className="app-directory apps-catalog">
    <PageHeader level={1} title={t("应用")} actions={store && <a className="ui-button" data-size="sm" data-variant="primary"
      href={pageHref(store)}>{t("探索应用")}</a>} filters={<FilterBar searchValue={search} onSearchChange={setSearch}
      searchPlaceholder={t("名称、标识或说明")} searchLabel={t("搜索应用")}
      onReset={term || category !== "all" ? () => { setSearch(""); setCategory("all"); } : undefined}>
      <Select label={t("模块类别")} value={category} onChange={setCategory} options={categories} />
    </FilterBar>} />
    {category !== "all" && <QueryStatus query={providers} />}
    <SectionPanel title={t("应用页面")} flush>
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
      {installed.length ? <ul className="ui-item-list">{[...flagged, ...installed.filter(app => !attention(app))].map(app => <li key={app.id}>{renderAppRow(app)}</li>)}</ul>
        : apps.data && <div className="ui-bounded-footer">{t("没有匹配的应用。")}</div>}
    </SectionPanel>
  </div>;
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
            subtitle={app.description}
            href={`/modules/system/${encodeURIComponent(app.name)}`}
            primaryAction={<a className="ui-button" data-size="xs" data-variant="ghost" href={`/modules/system/${encodeURIComponent(app.name)}`}>{t("详情")}<ArrowUpRight size={14} aria-hidden="true" /></a>}
          />
        </li>)}
      </ul> : system.data && <div className="ui-bounded-footer"><span>{t("当前没有已登记的内核接口。")}</span></div>}
    </SectionPanel>;
}
