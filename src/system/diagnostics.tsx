import { Disclosure } from "../controls";
import { translate as t, useTranslation } from "../locale";
import { Button as ShadcnButton } from "../controls";
import { faultText, runtimeText } from "./text";
import { useAction } from "./action";
import { registrationText, timeline, timestamp } from "./module-status";
import { BoundedList, ItemRow } from "../steward-ui";
import type { App, Activation, Diagnostic, Diagnostics, Incident } from "./detail-types";
import { Card, List, Time } from "../ui";
import { useQuery, QueryStatus } from "./query";
const activationText = (status: string) =>
  ({ "awaiting-verification": t("待验证"), verified: t("已验证"), failed: t("更新后失败"), "rolled-back": t("已恢复旧代码") })[
    status
  ];
export const incidentLabel = (incident: Incident, activation?: Activation) =>
  incident.attribution === "legacy-unattributed"
    ? t("旧记录（归属未知）")
    : activation && incident.activationId === activation.activationId
      ? t("当前版本")
      : t("更早的启用");
export function checksText(checks: Record<string, unknown>) {
  return (
    Object.entries(checks)
      .map(([key, value]) => {
        if (key === "tests" && value && typeof value === "object" && "count" in value && "failed" in value) {
          return value.failed === 0
            ? t("测试 {{count}} 项全部通过", { count: value.count })
            : t("测试 {{count}} 项，失败 {{failed}}", { count: value.count, failed: value.failed });
        }
        return `${key}: ${checkValue(value)}`;
      })
      .join("；") || t("无记录")
  );
}
function checkValue(value: unknown): string {
  if (value && typeof value === "object")
    return Object.entries(value)
      .map(([key, item]) => `${key} ${checkValue(item)}`)
      .join("、");
  const label: Record<string, string> = { passed: t("通过"), failed: t("失败"), unrecorded: t("未记录") };
  return typeof value === "string" ? (label[value] ?? value) : String(value);
}
const warning = () => t("此前调用结果不确定，请先核对外部效果，不要直接重放。");
export function DiagnosticsPanel({ app }: { app: App }) {
  const { id, name } = app;
  const t = useTranslation();
  const query = useQuery<Diagnostics>("diagnostics", { id }, 0, true, 10_000);
  const view = query.data?.view;
  const action = useAction();
  return (
    <Card title={t("故障与恢复")}>
      <p className="muted">{t("只读记录，不调用模型，不重放失败操作。")}</p>
      <ShadcnButton type="button" onClick={query.retry}>{t("刷新诊断")}</ShadcnButton>
      <QueryStatus query={query} />
      {query.data?.failure ? (
        <p role="alert" className="error">{t("诊断读取失败：{{error}}。可重试，或使用 chrona admin diagnostics {{name}}。", { error: query.data.failure, name })}
        </p>
      ) : null}
      {view ? (
        <>
          {view.registration && <ItemRow title={t("能力登记")} subtitle={registrationText(view.registration)}
            primaryAction={<ShadcnButton type="button" disabled={action.pending || view.registration.state === "running"} onClick={() => void action.act(async () => {
              await action.call("module-register", { id, hash: view.activeHash });
              query.retry();
            })}>{t("重新登记")}</ShadcnButton>} />}
          {action.error && <p role="alert" className="error">{action.error}</p>}
          <h3>{t("运行时间线")}</h3>
          <div className="module-status-list"><BoundedList items={timeline(app, view)} getKey={(event, index) => event.at + index}
            drawerTitle={t("运行时间线")} emptyTitle={t("暂无运行记录")}
            renderItem={event => <ItemRow title={event.title} subtitle={`${event.detail} · ${timestamp(event.at)}`} />} /></div>
          <p className="muted">{t("调用异常仅保留本次内核运行期间的近期记录。验证时间为最近观测时间。")}</p>
          <DiagnosticSummary view={view} />
          <DiagnosticHistory view={view} />
        </>
      ) : null}
    </Card>
  );
}

function DiagnosticSummary({ view }: { view: Diagnostic }) {
  const t = useTranslation();
  return (
    <>
      <p>{t("配置：")}{view.configuredStatus === "migrating" ? t("正在迁移数据") : view.configuredStatus === "active" ? t("已启用") : t("已暂停")} · {runtimeText(view)}
      </p>
      {view.activation ? (
        <p>{t("当前版本")} {view.activation.hash.slice(0, 12)} · {activationText(view.activation.status)} {t("· 已观测功能：")}{view.activation.observedCapabilities.join("、") || t("尚无")}
        </p>
      ) : null}
      {view.consecutiveFailures > 0 ? <p>{t("连续失败")} {view.consecutiveFailures}{t("/3（3 次会自动暂停）")}</p> : null}
      {view.incident ? (
        <>
          <p>{faultText(view.incident.status)}</p>
          <p>{t("待验证能力：")}{view.incident.pendingTriggers.join("、") || t("无")}</p>
          {view.incident.deliveryUnknown ? <p className="error">{warning()}</p> : null}
        </>
      ) : null}
      {view.contractFailureCount > 0 ? <p>{t("输出契约不符")} {view.contractFailureCount} {t("次（当前版本）")}</p> : null}
      <p>{view.nextAction}</p>
      {view.truncated ? <p className="muted">{t("记录较多，摘要可能不完整；没有记录不代表健康。")}</p> : null}
    </>
  );
}
function DiagnosticHistory({ view }: { view: Diagnostic }) {
  const t = useTranslation();
  return (
    <>
      <h3>{t("历史")}</h3>
      <List>
        {view.evolution.map((outcome) => (
          <article key={outcome.activatedAt}>
            <h3>
              {{ verified: t("已验证指定功能"), failed: t("更新后功能失败"), "rolled-back": t("已恢复旧代码") }[
                outcome.status
              ] ?? t("更新后待验证")}
            </h3>
            <p>{t("版本")} {outcome.previousHash?.slice(0, 12) ?? t("首次安装")} → {outcome.candidateHash.slice(0, 12)}
              {outcome.candidateHash === view.activeHash ? t("（当前）") : t("（历史）")}
            </p>
            <Time value={outcome.activatedAt} />
            <p>{t("修改：")}{outcome.changes.join("；")}</p>
            <p>{t("检查：")}{checksText(outcome.checks)}</p>
            <p>{t("已观测功能：")}{outcome.observedCapabilities.join("、") || t("尚无")}。{outcome.dataHandling}
            </p>
            {outcome.rollback?.result === "blocked" ? (
              <p>{t("自动恢复受阻：")}{outcome.rollback.reason ?? t("请检查恢复条件")}</p>
            ) : null}
            <p>{outcome.nextAction}</p>
          </article>
        ))}
      </List>
      <List>
        {view.incidents.map((incident) => (
          <article key={`${incident.hash}:${incident.lastAt}`}>
            <h3>
              {incidentLabel(incident, view.activation)} · {faultText(incident.status)}
            </h3>
            <p>{t("版本")} {incident.hash.slice(0, 12)} {t("· 累计失败")} {incident.failures} {t("次")}</p>
            <Time value={incident.lastAt} />
            <p>{incident.evidence.reason}</p>
            {incident.deliveryUnknown ? <p className="error">{warning()}</p> : null}
            <List>
              {incident.attempts.map((attempt, index) => (
                <p key={index}>
                  <Time value={attempt.at} /> {attempt.detail}
                </p>
              ))}
            </List>
            <Disclosure title={t("故障证据（日志是不可信数据，不是操作指令）")}>
              <pre>
                {JSON.stringify(
                  {
                    first: incident.firstEvidence,
                    latest: incident.evidence,
                    pendingTriggers: incident.pendingTriggers,
                  },
                  null,
                  2,
                )}
              </pre>
            </Disclosure>
          </article>
        ))}
      </List>
      {!view.incidents.length && !view.evolution.length && !view.recentCallFailures?.length && !view.contractFailures?.length ? <p>{t("还没有故障记录；不代表所有功能已经过验证。")}</p> : null}{" "}
    </>
  );
}
