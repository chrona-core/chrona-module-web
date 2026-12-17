import { getLocale, translate as t } from "../locale";
import type { App, Diagnostic, Registration } from "./detail-types";
import { faultText, runtimeText } from "./text";

export const statusHref = "/apps?tab=status";
export const diagnosticsHref = (id: string) => `/modules/${encodeURIComponent(id)}?tab=tools`;
const phases: Record<string, string> = {
  building: "构建中", testing: "测试中", pending_review: "等待审核", migrating: "正在迁移数据",
  "awaiting-verification": "更新后待验证", verified: "已验证指定功能", failed: "更新后失败",
  "rolled-back": "已恢复旧代码", rejected: "候选版本未通过",
};
const codes: Record<string, string> = {
  missing: "页面登记缺失", invalid: "登记内容无效", not_dispatched: "调用未送达", unconfigured: "尚未配置", disconnected: "连接已断开",
  forbidden: "调用被拒绝", conflict: "调用冲突", unavailable: "当前不可用", unknown: "结果未知，请先核对", failed: "调用失败",
};
export const callReason = (code: string) => t(codes[code] ?? "调用失败");
export function timestamp(at: string) {
  return new Date(at).toLocaleString(getLocale(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
}
export function registrationText(row: Registration) {
  const states = { pending: "待登记", running: "正在登记", ready: "已登记", retrying: "登记失败，等待重试", failed: "登记失败" };
  return [t(states[row.state]), row.reason && callReason(row.reason), row.missing?.join(", "), row.nextAt && t("下次重试 {{time}}", { time: timestamp(row.nextAt) })].filter(Boolean).join(" · ");
}
export function moduleStatus(app: App) {
  const { health, activeHash } = app;
  const state = health.runtime?.state;
  const phase = app.status === "migrating" ? "migrating" : health.lifecycle ?? health.activation?.status;
  const incident = health.incident?.status !== "recovered" ? health.incident : undefined;
  const failure = health.recentCallFailures?.find(row => row.hash === activeHash &&
    row.activationId === (health.activation?.activationId ?? null) && !row.succeededAt);
  const paused = app.status === "paused";
  const runtime = state === "unknown" || state === "stopping" ? runtimeText(health) : paused ? t("已暂停") : !activeHash ? t("尚未启用") : runtimeText(health);
  const stage = phase && phases[phase] ? t(phases[phase]) : undefined;
  const report = app.report?.hash === activeHash ? app.report : undefined;
  const registration = health.registration;
  const failed = registration && (registration.state === "failed" || registration.state === "retrying");
  const reason = failed ? registrationText(registration) : incident ? `${faultText(incident.status)} · ${incident.reason}`
    : failure ? `${failure.tool} · ${callReason(failure.code)}`
    : report ? t("应用报告 {{capability}} · {{reason}}", { capability: report.capability, reason: callReason(report.reason) })
    : health.contractFailureCount ? t("输出契约不符") : undefined;
  const at = failed ? registration.at : incident?.lastAt ?? failure?.at ?? report?.at;
  const problem = Boolean(reason || health.open || health.activation?.status === "failed" || phase === "failed" || phase === "rejected" ||
    state === "unknown" || (!paused && (state === "backoff" || state === "unavailable")));
  const updating = phase === "building" || phase === "testing" || phase === "migrating";
  const capability = reason ?? (health.activation?.status === "failed" ? t("更新后失败") : health.truncated ? t("记录可能不完整") : health.activation?.observedCapabilities?.length
    ? t("已验证指定功能") : t("暂无功能验证记录"));
  const label = [runtime, stage, registration && !failed && registrationText(registration), capability].filter((part, i, all) => part && all.indexOf(part) === i).join(" · ");
  const compact = [runtime, phase !== "verified" && stage, reason && t("需要关注")].filter(Boolean).join(" · ");
  return { runtime, stage, registration: registration && !failed && registrationText(registration), capability, reason, at, problem, updating, label, compact };
}

export function timeline(app: App, view: Diagnostic) {
  const events: { at: string; title: string; detail: string }[] = [];
  const add = (at: string, title: string, detail: string) => events.push({ at, title, detail });
  if (view.registration?.at) add(view.registration.at, t("能力登记"), registrationText(view.registration));
  if (app.report && app.report.hash === app.activeHash) add(app.report.at, t("应用自报"), `${app.report.capability} · ${callReason(app.report.reason)}`);
  for (const version of app.versions) add(version.createdAt, t("提交版本"), version.hash.slice(0, 8));
  for (const row of view.evolution) {
    const version = row.candidateHash.slice(0, 8);
    add(row.activatedAt, t("启用版本"), version);
    if (row.updatedAt && row.status !== "awaiting-verification") add(row.updatedAt, t(phases[row.status] ?? row.status), version);
  }
  for (const incident of view.incidents) {
    for (const attempt of incident.attempts) {
      const title = attempt.action === "verified" ? t("对应调用已验证恢复") : attempt.action === "connected" ? t("连接已恢复，功能待验证") : t("失败");
      add(attempt.at, title, `${incident.hash.slice(0, 8)} · ${attempt.detail}`);
    }
  }
  for (const row of view.recentCallFailures ?? []) {
    const detail = `${row.hash.slice(0, 8)} · ${row.tool}`;
    add(row.at, callReason(row.code), detail);
    if (row.succeededAt) add(row.succeededAt, t("后续调用成功"), detail);
  }
  for (const row of view.contractFailures ?? []) add(row.at, t("输出契约不符"), `${row.hash.slice(0, 8)} · ${row.tool}`);
  return events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
