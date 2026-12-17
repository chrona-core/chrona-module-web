import { useState } from "react";
import { Activity, AlertTriangle, ArrowUpRight } from "lucide-react";
import { useLocale, useTranslation } from "../locale";
import { Badge, ItemRow } from "../steward-ui";
import { Button, FilterBar, PageHeader, PageShell, SectionPanel, Select, StatusBanner } from "../ui";
import type { App } from "./detail-types";
import { diagnosticsHref, moduleStatus, timestamp } from "./module-status";
import { appLauncher, type RegisteredPage } from "./registered-pages";
import { QueryStatus, useQuery } from "./query";

export function ModuleStatusPage() {
  const t = useTranslation(), locale = useLocale();
  const apps = useQuery<App[]>("modules", {}, 0, true, 5_000);
  const pages = useQuery<RegisteredPage[]>("pages");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const rows = (apps.data ?? []).map(app => ({ app, title: appLauncher(pages.data, app, locale)?.title ?? app.name, ...moduleStatus(app) }));
  const visible = rows.filter(row => (filter === "all" || (filter === "problem" ? row.problem : row.updating)) &&
    `${row.title} ${row.app.name} ${row.app.id} ${row.app.description ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => Number(b.problem) - Number(a.problem) || Number(b.updating) - Number(a.updating) || a.title.localeCompare(b.title, locale));
  const at = apps.data?.[0]?.health.observedAt;
  const reset = () => { setSearch(""); setFilter("all"); };
  return <PageShell>
    <PageHeader level={1} title={t("运行状态")} actions={<>
      <a className="ui-button" data-variant="ghost" data-size="sm" href="/apps">{t("返回应用目录")}</a>
      <Button size="sm" variant="outline" onClick={apps.retry}>{t("刷新状态")}</Button>
    </>} filters={<FilterBar searchValue={search} onSearchChange={setSearch} onReset={search || filter !== "all" ? reset : undefined}
      searchLabel={t("搜索应用")} searchPlaceholder={t("名称、标识或说明")}>
      <Select label={t("运行状态")} value={filter} onChange={setFilter} options={[
        { value: "all", label: t("全部") }, { value: "problem", label: t("需要关注") }, { value: "updating", label: t("更新中") },
      ]} />
    </FilterBar>} />
    <QueryStatus query={apps} />
    {apps.data && <SectionPanel title={t("已安装应用")} count={visible.length} flush
      description={[at && timestamp(at), apps.error ? t("上次读取的状态") : t("每 5 秒刷新，按进程、版本和功能显示")].filter(Boolean).join(" · ")}>
      {!visible.length ? <StatusBanner title={t("没有匹配的应用。")} /> : <ul className="ui-item-list module-status-list">
        {visible.map(({ app, title, runtime, stage, registration, capability, problem, at }) => <li key={app.id}>
          <ItemRow title={title} icon={problem ? <AlertTriangle size={16} /> : <Activity size={16} />}
            badge={<Badge variant={problem ? "warning" : "neutral"}>{runtime}</Badge>}
            subtitle={[stage, registration, stage !== capability && capability, at && timestamp(at)].filter(Boolean).join(" · ")}
            href={diagnosticsHref(app.id)} primaryAction={<a className="ui-button" data-size="xs" data-variant="ghost" href={diagnosticsHref(app.id)}>
              {t("运行时间线")}<ArrowUpRight size={14} aria-hidden="true" /></a>} />
        </li>)}
      </ul>}
    </SectionPanel>}
  </PageShell>;
}
