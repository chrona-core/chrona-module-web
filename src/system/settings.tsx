import { useLocale, useTranslation } from "../locale";
import { useState } from "react";
import { ArrowUpRight, KeyRound, Settings2 } from "lucide-react";
import { Disclosure, Button, FilterBar, PageHeader, PageShell, SectionPanel } from "../ui";
import { Badge, ItemRow } from "../steward-ui";
import type { SettingsView } from "./types";
import {
  appLauncher, pageIcon, settingsHref, type RegisteredPage,
  type PageOwner,
} from "./registered-pages";
import { ConfigHistory } from "./config-history";
import { GenerationSettings } from "./generations";
import { UpdateSettings } from "./update-settings";
import { LoginPasswordSettings } from "./password-forms";
import { NotificationSettings, ModuleModelSettings, RunTimeoutSettings, TimerIntervalSettings } from "./settings-forms";
import { useQuery, QueryStatus } from "./query";
export type { GlobalSettings, SettingsView } from "./types";
export { ProviderSettings } from "./provider-settings";

export function Settings() {
  const t = useTranslation();
  const view = useQuery<SettingsView>("settings"),
    apps = useQuery<PageOwner[]>("modules", {}, 5);
  const locale = useLocale();
  const pages = useQuery<RegisteredPage[]>("pages");
  const [search, setSearch] = useState("");
  const term = search.trim().toLocaleLowerCase();
  const matches = apps.data?.map(app => ({ ...app, launcher: appLauncher(pages.data, app, locale) }))
    .filter(app => [app.name, app.id, app.launcher?.title].some(value => value?.toLocaleLowerCase().includes(term)));
  const [auditOpen, setAuditOpen] = useState(false);
  const credentials = useQuery<{ name: string; configured: boolean; modules: string[] }[]>("credentials", {}, 0, auditOpen);
  const [password, setPassword] = useState(false);
  const settings = view.data?.settings,
    current = settings?.moduleModel,
    usageRows = settings?.modelUsage ?? [];
  return (
    <PageShell width="standard">
      <PageHeader
        level={1}
        title={t("设置")}
        actions={<Button size="sm" onClick={() => setPassword(true)}><KeyRound size={14} aria-hidden="true" />{t("修改密码…")}</Button>}
      />
      {password && <LoginPasswordSettings onClose={() => setPassword(false)} />}

      <div className="settings-columns">
      <div className="ui-stack">
      <SectionPanel
        title={t("模型与用量")}
        subtitle={t("内核额度")}
        flush
        action={<a className="ui-button" data-size="xs" href="/settings/providers">{t("查看和配置模型提供方")}<ArrowUpRight size={13} aria-hidden="true" /></a>}
      >
        {view.data === undefined && !view.error ? (
          <div className="ui-bounded-footer"><span role="status">{t("加载中……正在读取内核设置。")}</span></div>
        ) : (
          <QueryStatus query={view} />
        )}
        {settings ? (
          <div className="ui-setting-list">
            {!current && <div className="ui-bounded-footer"><span>{t("尚未启用模型调用额度；应用配置模型后仍需启用内核额度。")}</span></div>}
            <NotificationSettings props={{ settings: { timezone: settings.timezone }, section: "budget" }} />
            <ModuleModelSettings props={{ settings: { timezone: settings.timezone, moduleModel: current }, section: "caps" }} />
          </div>
        ) : null}
      </SectionPanel>

      {settings && <SectionPanel title={t("今日应用模型调用用量")} count={usageRows.length || undefined} subtitle={t("仅统计受控补全接口报告的用量")} flush>
        {usageRows.length ? <ul className="ui-item-list">
          {usageRows.map(row => (
            <li key={row.module}>
              <ItemRow
                title={row.module}
                badge={<Badge variant="info">{row.calls} {t("次")}</Badge>}
                subtitle={`${t("已报告输入")} ${row.inputTokens} ${t("/ 输出")} ${row.outputTokens} token · ${row.unreportedCalls ?? t("未知")} ${t("次用量未完整报告")}`}
                meta={current?.moduleDailyCalls?.[row.module] !== undefined ? t(" · 上限 {{value1}}", { value1: current.moduleDailyCalls[row.module] }) : undefined}
              />
            </li>
          ))}
        </ul> : <div className="ui-bounded-footer"><span>{t("今天还没有应用调用模型。")}</span></div>}
      </SectionPanel>}

      <ConfigHistory />
      <GenerationSettings />
      {settings && <UpdateSettings />}
      {settings && <SectionPanel title={t("运行限制")} flush>
        <div className="ui-setting-list">
          <RunTimeoutSettings key={settings.runTimeoutMinutes ?? "unlimited"} props={{ settings }} />
          {settings.wake && <TimerIntervalSettings key={settings.wake.minIntervalMs} minIntervalMs={settings.wake.minIntervalMs} />}
        </div>
      </SectionPanel>}

      <Disclosure onOpenChange={setAuditOpen} title={t("高级 · 凭据审计")}>
        {auditOpen && <><QueryStatus query={credentials} />
          {credentials.data && <ul className="ui-item-list">{credentials.data.map(secret => <li key={secret.name}>
            <ItemRow title={secret.name} subtitle={secret.modules.join("、")} badge={<Badge variant={secret.configured ? "success" : "neutral"}>{t(secret.configured ? "已设置" : "未设置")}</Badge>} />
          </li>)}</ul>}
        </>}
      </Disclosure>
      </div>
      <SectionPanel title={t("应用设置")} count={matches?.length} flush>
        <FilterBar searchLabel={t("搜索应用")} searchPlaceholder={t("搜索应用")} searchValue={search} onSearchChange={setSearch} />
        <QueryStatus query={apps} />
        {matches ? (matches.length ? <ul className="ui-item-list">
          {matches.map(app => {
            const Icon = app.launcher ? pageIcon(app.launcher.icon) : Settings2;
            return <li key={app.id}>
              <ItemRow
                icon={<Icon size={15} />}
                title={app.launcher?.title ?? app.name}
                subtitle={app.launcher && app.launcher.title !== app.name ? app.name : undefined}
                href={settingsHref(app.id)}
                menuLabel={t("管理{{value1}}", { value1: app.name })}
                menuItems={[{ label: t("查看应用"), href: `/modules/${encodeURIComponent(app.id)}` }]}
              />
            </li>;
          })}
        </ul> : <div className="ui-bounded-footer"><span>{t(term ? "没有匹配的应用。" : "还没有安装应用。")}</span></div>) : null}
      </SectionPanel>
      </div>
    </PageShell>
  );
}
