import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Bell, CalendarClock, CheckCircle2, MessageSquare, Plus } from "lucide-react";
import { useContext } from "react";
import { SystemContext } from "./action";
import { settingsHref, type RegisteredPage } from "./registered-pages";
import { Button, SectionPanel, StatusBanner, Stack, Time, CollapsedText } from "../ui";
import { Badge, BoundedList, DecisionCard, ItemRow } from "../steward-ui";
import { getLocale, useTranslation } from "../locale";
import { Approval as ApprovalControl } from "./components";
import { faultText } from "./text";
import { useQuery, QueryStatus } from "./query";
import type { Approval } from "./types";
export type { Approval } from "./types";
type Run = {
  id: string;
  active: boolean;
  sessionTitle?: string;
  phase?: string;
  progress?: { phase: string };
};
type Today = {
  health?: { provider: { available: boolean; lastError?: string; name: string } };
  approvals: Approval[];
  upcoming: {label:string|null; at:string}[];
  scheduleAvailable?: boolean;
  notificationsAvailable?: boolean;
  problems: {
    moduleId: string;
    module: string;
    incidentStatus: string | null;
    contractFailures: number;
    nextAction: string;
  }[];
  updates: {
    id: string;
    title: string;
    createdAt: string;
    body: string;
    status?: string;
    lastError?: string | null;
    feedback?: string | null;
    link?: string | null;
  }[];
};
export function TodayPage() {
  const t = useTranslation();
  const browser = typeof window === "undefined" ? undefined : window;
  const approvalId = new URLSearchParams(browser?.location.search).get("approval");
  const approvals = useQuery<Approval[]>("approvals", {}, 0, !!approvalId);
  const today = useQuery<Today>("today", {}, 0, !approvalId), runs = useQuery<Run[]>("runs", {}, 0, !approvalId),
    runtime = useQuery<NonNullable<Today["health"]>>("runtime", {}, 0, !approvalId);
  const recent = useQuery<{ id: string; title: string; updatedAt: string; runState?: string; queuePaused?: boolean; needsCheck?: boolean }[]>("recent-chat", {}, 0, !approvalId);
  const modules = useQuery<{ id: string; name: string }[]>("modules", {}, 0, !approvalId);
  const notify = modules.data?.find(module => module.name === "notify");
  const pages = useQuery<RegisteredPage[]>("pages", {}, 0, !approvalId);
  const mind = pages.data?.find(page => page.module === "mind" && page.id === "main");
  const attention = (recent.data ?? []).filter(item => item.runState === 'waiting' || item.queuePaused || item.needsCheck);
  const latest = (recent.data ?? []).slice(0, 5);
  const resumed = latest[0];
  const restConversations = latest.slice(1);
  const active = runs.data?.filter(run => run.active) ?? [];
  const failed = today.data?.updates.filter(item => item.status === "failed" || item.status === "uncertain") ?? [];
  const recentUpdates = today.data?.updates.filter(item => item.status !== "failed" && item.status !== "uncertain") ?? [];
  const upcoming = today.data?.upcoming ?? [];
  const decisionCount = attention.length + (today.data?.approvals.length ?? 0) + (today.data?.problems.length ?? 0) + failed.length;
  const providerDown = Boolean(runtime.data && !runtime.data.provider.available);
  const inboxEmpty = Boolean(today.data && runs.data && runtime.data && recent.data && !recent.error && !today.error && !runs.error && !runtime.error && !providerDown && decisionCount === 0);
  const hasUpdatesColumn = Boolean(
    today.data?.notificationsAvailable === false ||
    recentUpdates.length > 0 ||
    mind
  );
  if (approvalId) {
    const approval = approvals.data?.find(item => item.id === approvalId);
    return <SectionPanel title={t("审批")} action={<a href="/">{t("返回首页")}</a>}>
      <QueryStatus query={approvals} />
      {approval ? <ApprovalControl props={{ approval }} /> : approvals.data && <p role="status">{t("这项审批已处理或不在当前待决定列表中。")}</p>}
    </SectionPanel>;
  }
  const date = new Date();
  return <div className="today-page">
    <header className="today-top-bar">
      <div className="today-title-group">
        <h1>{t("今日")}</h1>
        <time dateTime={`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`}>
          {new Intl.DateTimeFormat(getLocale(), { month: "long", day: "numeric", weekday: "long" }).format(date)}
        </time>
      </div>
      <div className="chrona-page-actions">
        {mind && <a className="ui-button" data-variant="outline" data-size="sm" href="/p/mind/main">{t("查看 Mind 的改进")}<ArrowUpRight size={14} aria-hidden="true" /></a>}
        <a className="ui-button" data-variant={decisionCount ? "outline" : "primary"} data-size="sm" href="/chat/new"><Plus size={15} aria-hidden="true" />{t("新对话")}</a>
      </div>
    </header>

    {active.length > 0 && <section className="today-quick-panel"><TodayActiveRuns active={active} /></section>}

    {inboxEmpty ? (
      <StatusBanner tone="success" icon={<CheckCircle2 size={16} aria-hidden="true" />} title={t("没有待处理的事项。")} />
    ) : (
      <SectionPanel title={t("需要你决定")} count={decisionCount || undefined} tone={decisionCount || providerDown ? "warning" : "default"}>
        <QueryStatus query={runtime} />
        {providerDown && <p role="alert" className="error">{t("对话服务不可用：")}{runtime.data!.provider.lastError ?? runtime.data!.provider.name}</p>}
        <QueryStatus query={today} />
        <QueryStatus query={runs} />
        {!!attention.length && <BoundedList items={attention} limit={5} drawerTitle={t('对话待处理')} emptyTitle={t('没有待处理的事项。')}
          getKey={item => item.id} renderItem={item => <ItemRow icon={<MessageSquare size={15} />}
            title={item.title || t('未命名对话')} subtitle={t(item.runState === 'waiting' ? '等待回复' : item.needsCheck ? '执行待核对' : '队列已暂停')}
            href={`/p/chat/main?conversation=${encodeURIComponent(item.id)}`} meta={<Time value={item.updatedAt} />} />} />}
        {today.data?.approvals.map(approval => <ApprovalControl key={approval.id} props={{ approval }} />)}
        {today.data && <TodayProblems problems={today.data.problems} failed={failed} notificationHref={notify ? settingsHref(notify.id) : "/settings"} />}
      </SectionPanel>
    )}

    <div className="today-columns" data-columns={hasUpdatesColumn ? "2" : "1"}>
      {hasUpdatesColumn && <div className="ui-stack today-updates">
        {today.data?.notificationsAvailable === false && <StatusBanner tone="warning" title={t("通知暂不可用。")} />}
        {(recentUpdates.length > 0 || (upcoming.length === 0 && !!mind)) && <SectionPanel
          title={t("最近通知")}
          count={recentUpdates.length || undefined}
          flush
          action={mind ? <a className="ui-button" data-variant="ghost" data-size="xs" href="/p/mind/main">{t("查看 Mind 的改进")}<ArrowUpRight size={13} aria-hidden="true" /></a> : undefined}
        >
          <BoundedList
            items={recentUpdates}
            limit={5}
            emptyTitle={t("暂无新通知。")}
            drawerTitle={t("最近通知")}
            getKey={item => item.id}
            renderItem={(item, { expanded, toggle }) => <ItemRow
              icon={<Bell size={15} />}
              title={item.title}
              subtitle={!expanded ? item.body : undefined}
              badge={item.feedback ? <Badge variant="neutral">{item.feedback === "useful" ? t("已标为有用") : t("已标为没用")}</Badge> : undefined}
              meta={<Time value={item.createdAt} />}
              expanded={expanded}
              onClick={toggle}
            >
              <NoticeContent item={item} />
            </ItemRow>}
          />
        </SectionPanel>}
      </div>}

      <div className="ui-stack today-side">
        {today.data?.scheduleAvailable === false && <StatusBanner tone="warning" title={t("近期日程来源不可用。")} />}
        {upcoming.length > 0 && <SectionPanel title={t("近期日程")} count={upcoming.length} flush>
          <BoundedList
            items={upcoming}
            limit={3}
            drawerTitle={t("近期日程")}
            getKey={(item, index) => `${item.at}:${index}`}
            renderItem={item => <ItemRow icon={<CalendarClock size={15} />} title={item.label || t("提醒")} meta={<Time value={item.at} />} />}
          />
        </SectionPanel>}

        <SectionPanel
          title={t("最近对话")}
          count={latest.length || undefined}
          flush
          action={<a className="ui-button" data-variant="ghost" data-size="xs" href="/chat">{t("所有对话")}<ArrowUpRight size={13} aria-hidden="true" /></a>}
        >
          {resumed && <a className="today-resume" href={`/p/chat/main?conversation=${encodeURIComponent(resumed.id)}`}>
            <span>
              <span className="today-resume-meta">{t("继续最近有活动的对话")}</span>
              <strong>{resumed.title || t("未命名对话")}</strong>
            </span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>}
          <QueryStatus query={recent} />
          {recent.data && (!resumed || restConversations.length > 0) && <BoundedList
            items={restConversations}
            limit={upcoming.length > 0 ? 2 : 5}
            emptyTitle={t("暂无最近对话。")}
            drawerTitle={t("最近对话")}
            getKey={item => item.id}
            renderItem={item => <ItemRow
              icon={<MessageSquare size={15} />}
              title={item.title || t("未命名对话")}
              href={`/p/chat/main?conversation=${encodeURIComponent(item.id)}`}
              meta={<Time value={item.updatedAt} />}
            />}
          />}
        </SectionPanel>
      </div>
    </div>
  </div>;
}

function TodayActiveRuns({ active }: { active: Run[] }) {
  const t = useTranslation();
  return <ul className="ui-item-list">
    {active.map(run => <li key={run.id}>
      <ItemRow
        title={run.sessionTitle ?? t("后台任务")}
        badge={<Badge variant="info">{t("正在处理")}</Badge>}
        subtitle={run.phase || run.progress?.phase}

      />
    </li>)}
  </ul>;
}

function TodayProblems({ problems, failed, notificationHref }: { problems: Today["problems"]; failed: Today["updates"]; notificationHref: string }) {
  const t = useTranslation();
  return <>
    {problems.map(problem => (
      <DecisionCard key={problem.moduleId} source={t("应用")} title={problem.module}
        description={problem.incidentStatus ? faultText(problem.incidentStatus) : t("输出不符合契约 {{value1}} 次", { value1: problem.contractFailures })}
        actions={<a className="ui-button" data-variant="outline" data-size="sm" href={`/modules/${encodeURIComponent(problem.moduleId)}`}>{t("查看应用状态")}</a>}>
        {problem.nextAction && <p className="muted">{problem.nextAction}</p>}
      </DecisionCard>
    ))}
    {failed.map(item => (
      <DecisionCard key={item.id} source={t("通知")} meta={<Time value={item.createdAt} />} title={item.title}
        description={[item.status === "uncertain" ? t("投递结果未知，请先核对。") : t("通知未能送达。"), item.lastError?.slice(0, 160)].filter(Boolean).join(" ")}
        preview={<NoticeContent item={item} />}
        actions={<a className="ui-button" data-variant="outline" data-size="sm" href={notificationHref}>{t("检查通知设置")}</a>} />
    ))}
  </>;
}

function noticeDestination(link?: string | null) {
  if (!link || !URL.canParse(link, location.origin)) return;
  const { pathname, searchParams } = new URL(link, location.origin);
  if (pathname === '/today' && searchParams.get('approval')) return '/today?approval=' + encodeURIComponent(searchParams.get('approval')!);
  if (pathname !== '/chat') return;
  const run = searchParams.get('noticeRun'), question = searchParams.get('question'), conversation = searchParams.get('conversation');
  if (run) return '/chat?' + new URLSearchParams({ noticeRun: run, ...(question && { question }) });
  if (conversation) return '/chat?conversation=' + encodeURIComponent(conversation);
}
function NoticeContent({ item }: { item: Today["updates"][number] }) {
  const t = useTranslation();
  const { call } = useContext(SystemContext)!;
  const client = useQueryClient();
  const destination = noticeDestination(item.link);
  const queryKey = ["system", "today", {}];
  const change = (feedback: string | null | undefined) => client.setQueryData<Today>(queryKey, current => current && ({
    ...current, updates: current.updates.map(update => update.id === item.id ? { ...update, feedback } : update),
  }));
  const mutation = useMutation({
    mutationFn: (feedback: string) => call("feedback", { id: item.id, feedback }),
    onMutate: feedback => { change(feedback); return item.feedback; },
    onError: (error, _feedback, previous) => {
      console.error(JSON.stringify({ component: "web", event: "feedback_failed", error: String(error) }));
      change(previous);
    },
    onSettled: () => client.invalidateQueries({ queryKey }),
  });
  return <Stack>
    <CollapsedText content={item.body} />
    {destination && <a className="ui-button" data-variant="outline" data-size="sm" href={destination}>{t('查看通知来源')}</a>}
    {item.feedback ? <p className="muted">{item.feedback === "useful" ? t("已标为有用") : t("已标为没用")}</p> : <Stack row>
      <Button size="xs" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate("useful")}>{t("有用")}</Button>
      <Button size="xs" variant="ghost" disabled={mutation.isPending} onClick={() => mutation.mutate("not_useful")}>{t("没用")}</Button>
    </Stack>}
    {mutation.error && <p role="alert" className="error">{mutation.error.message}</p>}
  </Stack>;
}
