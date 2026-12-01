import { Tabs } from "@base-ui/react/tabs";
import { navigate } from "../router";
import { SystemAppsPage } from "./apps";
import { useTranslation } from "../locale";
import { Button as ShadcnButton } from "../controls";
import { useEffect, useState } from "react";
import { PageHeader, PageShell, SectionPanel, Time } from "../ui";
import { Badge, ItemRow } from "../steward-ui";
import { useQuery, QueryStatus } from "./query";
import { useAction } from "./action";
export type ActivityItem = {
  id: string;
  at: string;
  module: string | null;
  text: string;
};
export type ActivityPage = { items: ActivityItem[]; before: string | null };
export function ActivityList({ items, module = "" }: { items: ActivityItem[]; module?: string }) {
  const t = useTranslation();
  if (!items.length) return <div className="ui-bounded-footer"><span>{t("还没有活动。")}</span></div>;
  return (
    <ul className="ui-item-list">
      {items.map(item => (
        <li key={item.id}>
          <ItemRow
            title={item.text}
            badge={item.module && !module ? <a className="ui-badge" data-tone="accent" href={`/activity?module=${encodeURIComponent(item.module)}`}>{item.module}</a> : undefined}
            meta={<Time value={item.at} />}
          />
        </li>
      ))}
    </ul>
  );
}
function ActivityLog({ module }: { module: string }) {
  const t = useTranslation();
  const query = useQuery<ActivityPage>("activity", { module }),
    action = useAction();
  const [page, setPage] = useState<ActivityPage>();
  useEffect(() => {
    setPage(query.data);
  }, [query.data]);
  return <>
    {module && <p>{t("活动 · {{value1}}", { value1: module })} · <a href="/activity">{t("看全部应用")}</a></p>}
      <SectionPanel title={t("活动记录")} count={page?.items.length ? <Badge>{page.items.length}</Badge> : undefined} flush>
        <QueryStatus query={query} />
        {page ? <ActivityList items={page.items} module={module} /> : null}
        {page?.before ? (
          <div className="ui-bounded-footer">
            <span />
            <ShadcnButton
              type="button"
              size="xs"
              disabled={action.pending}
              onClick={() =>
                void action.act(async () => {
                  const next = (await action.call("activity", { module, before: page.before })) as ActivityPage;
                  setPage({ items: [...page.items, ...next.items], before: next.before });
                })
              }
            >{t("更早的")}</ShadcnButton>
          </div>
        ) : null}
      </SectionPanel>
      {action.error ? <p role="alert" className="error">{action.error}</p> : null}
  </>;
}

export function Activity({ module = "", system = false }: { module?: string; system?: boolean }) {
  const t = useTranslation();
  return <PageShell width="standard">
    <PageHeader level={1} title={t("系统与活动")} />
    <Tabs.Root value={system ? "system" : "activity"} onValueChange={next => { void navigate(next === "system" ? "/activity?tab=system" : "/activity"); }}>
      <Tabs.List className="ui-tabs" aria-label={t("系统与活动")}>
        <Tabs.Tab value="activity">{t("活动记录")}</Tabs.Tab>
        <Tabs.Tab value="system">{t("内核接口")}</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="activity"><ActivityLog key={module} module={module} /></Tabs.Panel>
      <Tabs.Panel value="system"><SystemAppsPage /></Tabs.Panel>
    </Tabs.Root>
  </PageShell>;
}
