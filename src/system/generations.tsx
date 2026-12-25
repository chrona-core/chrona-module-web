import { useState } from "react";
import { useLocale } from "../locale";
import { useConfirmation } from "../overlays";
import { Button, Disclosure, SectionPanel, StatusBanner } from "../ui";
import { ItemRow } from "../steward-ui";
import { useAction } from "./action";
import { QueryStatus, useQuery } from "./query";

type Entry = { generationId: string; at: string; source: string; status: string };
export type GenerationView = {
  origins?: Record<string, import("../../declarative-settings").Origin>;
  baseline: string; generationId: string; stableGenerationId?: string; history: Entry[];
  last: { revision: string; current: boolean; observations: { name: string; status: string }[] } | null;
  members: { name: string; enabled: boolean; status: string; hold?: string; hash: string }[];
  progress?: { state: string; operation: string; completed: number; total: number; elapsedMs: number; heartbeat: string; planId: string };
};
type Preview = { blockers: string[]; warnings: string[]; generation: {
  planId: string; baseline: string; maintenance: boolean; pending: string[]; kernelChanges: string[];
  changes: { name: string; before: string | null; after: string | null; enabled: boolean; migration: boolean; addedPermissions: string[] }[];
  impacts: SettingImpact[]; groups: { review: string[] }[];
} };
const labels: Record<string, [string, string]> = {
  "awaiting-verification": ["Waiting for first use", "等待实际使用验证"], "awaiting-registration": ["Waiting for registration", "等待登记"],
  "registration-failed": ["Registration failed", "登记失败"], "rolled-back": ["Rolled back", "已回退"], verified: ["Verified", "已验证"],
  configured: ["Configured", "配置已发布"], observed: ["Verified changes", "变更已验证"], unknown: ["Unknown", "待核对"],
  managed: ["Managed", "托管发布"], user: ["User", "用户操作"], online: ["Online", "在线切换"], cli: ["CLI", "命令行"],
  prepare: ["Prepare", "准备"], build: ["Build", "构建"], trial: ["Trial", "试运行"], switch: ["Switch", "切换"],
  committed: ["Published", "已发布"], finished: ["Finished", "已完成"], running: ["Running", "进行中"], failed: ["Failed", "失败"],
  interrupted: ["Interrupted", "已中断"], stalled: ["Stalled", "进度停滞"], unconfirmed: ["Unconfirmed", "结果待核对"],
  immediate: ["Immediately", "立即生效"], "next-task": ["New tasks", "新任务生效"], reload: ["Reload", "重载"], restart: ["Restart", "重启"],
  maintenance: ["Maintenance", "停服维护"], migrate: ["Migration", "迁移"], rebuild: ["Rebuild", "重建"],
  timezone: ["Budget time zone", "预算时区"], runTimeoutMinutes: ["Task timeout", "任务总超时"], wake: ["Wake interval", "唤醒间隔"], moduleModel: ["Model limits", "模型额度"],
};
export type SettingImpact = { module: string; field: string; apply: string };
export function SettingImpacts({ impacts }: { impacts: SettingImpact[] }) {
  const zh = useLocale() === "zh-CN";
  return impacts.map(row => <ItemRow key={row.module + "." + row.field} title={row.module + "." + row.field}
    subtitle={labels[row.apply]?.[zh ? 1 : 0] ?? row.apply} />);
}
const short = (id?: string | null) => id?.slice(0, 12) ?? "—";
export function GenerationSettings() {
  const locale = useLocale(), zh = locale === "zh-CN", t = (en: string, cn: string) => zh ? cn : en;
  const [open, setOpen] = useState(false);
  const query = useQuery<GenerationView>("generations", {}, 0, true, open ? 10000 : false);
  const current = query.data, progress = current?.progress;
  const label = (key: string) => labels[key]?.[zh ? 1 : 0] ?? key;
  const date = (value: string) => new Date(value).toLocaleString(locale);
  return <SectionPanel title={t("System generations", "系统代际")} action={<Button size="xs" onClick={query.retry}>{t("Refresh", "刷新")}</Button>}>
    <QueryStatus query={query} />
    {current?.last && <div className="ui-stack module-status-list">
      <ItemRow title={t("Current", "当前代际") + " · " + short(current.generationId)}
        subtitle={t("Stable", "稳定代际") + " · " + (current.stableGenerationId ? short(current.stableGenerationId) : t("Awaiting verification", "等待验证"))} />
      {!current.last.current && <StatusBanner tone="warning" title={t("Runtime state changed after publication.", "发布后运行状态已变化。")} />}
      {progress && (progress.state === "unavailable" ? <StatusBanner tone="warning" title={t("Progress unavailable", "暂时无法读取进度")} /> :
        <ItemRow title={[label(progress.operation), label(progress.state), progress.completed + " / " + progress.total].join(" · ")}
          subtitle={[short(progress.planId), Math.floor(progress.elapsedMs / 1000) + " s", date(progress.heartbeat)].join(" · ")} />)}
      <Disclosure title={t("Apps and verification", "应用与验证状态")}>
        {current.members.map(item => {
          const observed = current.last?.observations.find(row => row.name === item.name);
          const state = !item.enabled ? t("Disabled", "已停用") : item.hold === "fault" ? t("Enabled · paused after failure", "已启用 · 故障暂停") :
            item.hold === "restore" ? t("Enabled · frozen after restore", "已启用 · 恢复后冻结") : item.status === "active" ? t("Enabled", "已启用") : t("Enabled · unavailable", "已启用 · 不可用");
          return <ItemRow key={item.name} title={item.name + " · " + short(item.hash)} subtitle={observed ? state + " · " + label(observed.status) : state} />;
        })}
      </Disclosure>
      <Disclosure title={t("Publication history", "发布历史")} onOpenChange={setOpen}>
        {open && current.history.map(row => <Review key={row.generationId} row={row} current={current} date={date} label={label} />)}
      </Disclosure>
    </div>}
  </SectionPanel>;
}

function Review({ row, current, label, date }: { row: Entry; current: GenerationView; label: (value: string) => string; date: (value: string) => string }) {
  const id = row.generationId, { baseline } = current;
  const zh = useLocale() === "zh-CN", t = (en: string, cn: string) => zh ? cn : en;
  const action = useAction(), confirm = useConfirmation();
  const [preview, setPreview] = useState<Preview>();
  const generation = { generationId: id, baseline };
  const plan = preview?.generation;
  const blocked = !!(preview?.blockers.length || plan?.pending.length || plan?.maintenance);
  async function apply() {
    if (!plan || !await confirm({ title: t("Switch the entire system?", "切换整个系统？"),
      message: t("Activate generation ", "激活代际 ") + short(id) + t(". Keep current business data and drafts.", "，保留当前业务数据和草稿。"),
      action: t("Confirm switch", "确认切换") })) return;
    await action.call("generation-switch", { generation, planId: plan.planId, key: crypto.randomUUID() });
    setPreview(undefined);
    action.refresh();
  }
  const affected = plan?.groups.flatMap(group => group.review) ?? [];
  return <ItemRow title={short(id) + " · " + label(row.source)} subtitle={date(row.at) + " · " + label(row.status)}
    expanded={!!plan || !!action.error} primaryAction={id !== current.generationId &&
      <Button size="xs" disabled={action.pending} onClick={() => void action.act(async () => {
      setPreview(await action.call("generation-preview", generation) as Preview);
      })}>{t("Compare", "比较差异")}</Button>}>
    {action.error && <StatusBanner tone="danger" title={action.error} />}
    {preview && plan && <div className="ui-stack">
      {plan.changes.map(row => <ItemRow key={row.name} title={row.name + " · " + (row.enabled ? t("Enable", "启用") : row.after ? t("Disable", "停用") : t("Remove", "移除"))}
        subtitle={[short(row.before) + " → " + short(row.after), row.migration && t("Migration", "数据迁移"), ...row.addedPermissions].filter(Boolean).join(" · ")} />)}
      {plan.kernelChanges.map(name => <ItemRow key={name} title={label(name)} />)}
      <SettingImpacts impacts={plan.impacts} />
      {affected.length > 0 && <ItemRow title={t("Affected apps", "受影响的应用")} subtitle={affected.join(", ")} />}
      {![...plan.changes, ...plan.kernelChanges, ...plan.impacts].length && <ItemRow title={t("Configuration revision only", "仅配置修订变化")} />}
      {[...preview.blockers, ...preview.warnings, ...plan.pending].map(reason => <StatusBanner key={reason} title={reason} tone="warning" />)}
      {plan.maintenance && <StatusBanner tone="warning" title={t("Run this command on the host to restore the system and its configuration.", "在主机上运行以下命令，恢复系统及其配置。")}><code style={{ overflowWrap: "anywhere" }}>chrona rollback {id}</code></StatusBanner>}
      {baseline !== plan.baseline ? <StatusBanner tone="warning" title={t("Selection changed. Compare again.", "当前选择已变化，请重新比较。")} /> :
        !blocked && <Button size="sm" variant="primary" disabled={action.pending} onClick={() => void action.act(apply)}>{t("Switch generation", "切换代际")}</Button>}
    </div>}
  </ItemRow>;
}
