import { SettingSource } from "./setting-source";
import { useConfirmation } from "../overlays";
import { translate as t, useTranslation } from "../locale";
import { ControlInput as ShadcnInput } from "../controls";
import { Button as ShadcnButton } from "../controls";
import { SettingRow } from "../steward-ui";
import { useEffect, useId, useState } from "react";
import { useAction } from "./action";
import { useQuery } from "./query";
import type { GenerationView } from "./generations";
import type { CapRow } from "./model-settings";
import type { GlobalSettings, KernelModelCaps } from "./types";

const capNumbers = [
  { name: "maxCallsPerEvent", label: "每次事件最多调用", fallback: 3, min: 1, max: 20 },
  { name: "maxOutputTokens", label: "单次最多输出 token", fallback: 4000, min: 1, max: 32000 },
  { name: "dailyCalls", label: "全部应用每天合计", fallback: 30, min: 1, max: 10000 },
  { name: "eventTimeoutMs", label: "事件最长时间（毫秒）", fallback: 180000, min: 5000, max: 600000 },
] as const;
export function kernelCapsValue(caps: CapRow[], numbers: Record<string, string>): KernelModelCaps {
  const moduleDailyCalls = Object.fromEntries(caps.map(row => ({ ...row, module: row.module.trim() })).filter(row => row.module && row.calls !== "").map(row => [row.module, Number(row.calls)]));
  return { maxCallsPerEvent: Number(numbers.maxCallsPerEvent), maxOutputTokens: Number(numbers.maxOutputTokens), dailyCalls: Number(numbers.dailyCalls), eventTimeoutMs: Number(numbers.eventTimeoutMs), moduleDailyCalls };
}
function values(form: HTMLFormElement) {
  const result: Record<string, string> = {};
  new FormData(form).forEach((value, name) => { result[name] = String(value); });
  return result;
}
function useSaveSettings() {
  const action = useAction(), [message, setMessage] = useState("");
  const current = useQuery<GenerationView>("generations");
  const save = (settings: Record<string, unknown>, success = t("已保存")) => {
    setMessage(t("正在保存……"));
    void action.act(async () => {
      const base = current.data;
      if (!base?.last) throw new Error(t("请刷新页面后重试。"));
      await action.call("settings-update", { settings, baseline: base.baseline, revision: base.last.revision });
      setMessage(success);
      action.refresh();
    });
  };
  const data = current.data;
  const source = (field: string, value: unknown) => <SettingSource origin={data?.origins?.[field]} value={value} />;
  const locked = (field: string) => !data?.last || ["expression", "inherited"].includes(data.origins?.[field]?.kind ?? "");
  return { ...action, message, save, source, locked };
}
type Save = ReturnType<typeof useSaveSettings>;
function Status({ save }: { save: Save }) {
  if (!save.error && !save.message) return null;
  return <span role={save.error ? "alert" : "status"} className={save.error ? "error" : "muted"}>{save.error || save.message}</span>;
}
function NumberField({ name, label, value, min, max }: { name: string; label: string; value: number; min: number; max: number }) {
  const t = useTranslation();
  return <label>{t(label)} <ShadcnInput name={name} type="number" min={min} max={max} step={1} required defaultValue={value} /></label>;
}
export function RunTimeoutSettings({ props: { settings } }: { props: { settings: GlobalSettings } }) {
  const t = useTranslation();
  const id = useId();
  const save = useSaveSettings();
  const [minutes, setMinutes] = useState(String(settings.runTimeoutMinutes ?? ""));
  useEffect(() => setMinutes(String(settings.runTimeoutMinutes ?? "")), [settings.runTimeoutMinutes]);
  const persist = (value: string) => save.save({ runTimeoutMinutes: value === "" ? null : Number(value) }, value === "" ? t("已取消任务总超时限制") : t("任务总超时已保存"));
  return <form onSubmit={event => { event.preventDefault(); persist(minutes); }}>
    <SettingRow
      label={t("任务总超时（分钟）")}
      htmlFor={id}
      description={t("默认不限时。填写 1–525600 的整数；留空并保存可取消限制。仅对新启动的前台和后台任务生效，已启动的任务不受影响。")}
    >
      {save.source("runTimeoutMinutes", settings.runTimeoutMinutes ?? null)}
      {save.locked("runTimeoutMinutes") ? <span>{settings.runTimeoutMinutes ?? t("留空表示不限时")}</span> : <>
      <ShadcnInput id={id} name="runTimeoutMinutes" type="number" min={1} max={525600} step={1} placeholder={t("留空表示不限时")} value={minutes} disabled={save.pending} onChange={event => setMinutes(event.target.value)} />
      <div className="row"><ShadcnButton type="submit" size="sm" className="primary" disabled={save.pending}>{t("保存任务总超时")}</ShadcnButton><ShadcnButton variant="outline" size="sm" type="button" disabled={save.pending} onClick={() => { setMinutes(""); persist(""); }}>{t("清除限制")}</ShadcnButton><Status save={save} /></div></>}
    </SettingRow>
  </form>;
}
export function TimerIntervalSettings({ minIntervalMs }: { minIntervalMs: number }) {
  const t = useTranslation();
  const save = useSaveSettings();
  const id = useId();
  return <form aria-labelledby={id} onSubmit={event => {
    event.preventDefault();
    const seconds = Number(values(event.currentTarget).minIntervalSeconds);
    save.save({ wake: { minIntervalMs: Math.round(seconds * 1000) } });
  }}>
    <SettingRow
      label={<span id={id}>{t("最短定时唤醒间隔（秒）")}</span>}
      htmlFor={`${id}-input`}
      description={<span id={`${id}-help`}>{t("同一个应用的两次定时唤醒至少相隔这么久。不同应用分别计时。")}</span>}
    >
      {save.source("wake", { minIntervalMs })}
      {save.locked("wake") ? <span>{minIntervalMs / 1000}</span> : <>
      <ShadcnInput id={`${id}-input`} name="minIntervalSeconds" type="number" min={1} max={86400} step={0.001}
        defaultValue={minIntervalMs / 1000} required disabled={save.pending} aria-describedby={`${id}-help`} />
      <div className="row"><ShadcnButton type="submit" size="sm" variant="primary" disabled={save.pending}>{t("保存唤醒间隔")}</ShadcnButton><Status save={save} /></div></>}
    </SettingRow>
  </form>;
}
/** This form edits only the kernel budget timezone. */
export function NotificationSettings({ props: { settings } }: { props: { settings: GlobalSettings; section?: "budget" } }) {
  return <BudgetTimezone key={settings.timezone} settings={settings} />;
}
function BudgetTimezone({ settings }: { settings: GlobalSettings }) {
  const t = useTranslation();
  const id = useId();
  const save = useSaveSettings();
  return <form onSubmit={event => { event.preventDefault(); save.save({ timezone: values(event.currentTarget).timezone }); }}>
    <SettingRow
      label={t("内核预算时区")}
      htmlFor={id}
      description={t("应用模型的每日额度按此时区重置，与通知的免打扰时段分开。")}
    >
      {save.source("timezone", settings.timezone)}
      {save.locked("timezone") ? <span>{settings.timezone}</span> : <>
      <ShadcnInput id={id} name="timezone" defaultValue={settings.timezone} required />
      <div className="row"><ShadcnButton type="submit" size="sm" variant="primary" disabled={save.pending}>{t("保存预算时区")}</ShadcnButton><Status save={save} /></div></>}
    </SettingRow>
  </form>;
}
function CapFields({ row, change }: { row: CapRow; change: (value: CapRow) => void }) {
  const t = useTranslation();
  return <div className="fields pair"><ShadcnInput name="capModule" aria-label={t("应用标识")} placeholder={t("应用标识")} autoComplete="off" value={row.module} onChange={event => change({ ...row, module: event.target.value })} /><ShadcnInput name="capCalls" aria-label={t("每日上限")} type="number" min={0} max={10000} value={row.calls} onChange={event => change({ ...row, calls: event.target.value })} /></div>;
}
export function ModuleModelSettings({ props: { settings } }: { props: { settings: GlobalSettings; section?: "caps" } }) {
  return <KernelCapsSettings key={JSON.stringify(settings.moduleModel)} current={settings.moduleModel} />;
}
function KernelCapsSettings({ current }: { current: GlobalSettings["moduleModel"] }) {
  const t = useTranslation();
  const confirm = useConfirmation();
  const save = useSaveSettings();
  const [caps, setCaps] = useState<CapRow[]>(() => Object.entries(current?.moduleDailyCalls ?? {}).map(([module, calls]) => ({ module, calls: String(calls) })));
  return <form onSubmit={event => { event.preventDefault(); save.save({ moduleModel: kernelCapsValue(caps, values(event.currentTarget)) }); }}>
    <SettingRow
      label={t("模型调用硬上限")}
      description={t("内核限制全部应用的模型调用额度和事件时长。未单独列出的应用共享每日合计上限。")}
    >
      {save.source("moduleModel", current)}
      {save.locked("moduleModel") ? <code style={{ overflowWrap: "anywhere" }}>{JSON.stringify(current)}</code> : <>
      <div className="settings-number-fields">{capNumbers.map(field => <NumberField key={field.name} {...field} value={current?.[field.name] ?? field.fallback} />)}</div>
      {caps.length > 0 && <span className="muted">{t("单独应用每日上限（应用标识 / 每日次数）：")}</span>}
      {caps.map((row, index) => <div className="cap-row" key={index}><CapFields row={row} change={value => setCaps(rows => rows.map((item, at) => at === index ? value : item))} /><ShadcnButton variant="ghost" size="xs" type="button" onClick={() => setCaps(rows => rows.filter((_, at) => at !== index))}>{t("移除此上限")}</ShadcnButton></div>)}
      <div className="row">
        <ShadcnButton type="submit" size="sm" className="primary" disabled={save.pending}>{t("保存内核额度")}</ShadcnButton>
        <ShadcnButton variant="outline" size="sm" type="button" onClick={() => setCaps(rows => [...rows, { module: "", calls: "" }])}>{t("加一个应用上限")}</ShadcnButton>
        {current ? <ShadcnButton variant="ghost" size="sm" type="button" disabled={save.pending} onClick={async () => { if (await confirm({ title: t("关闭后应用都不能调用模型，确定？"), danger: true })) save.save({ moduleModel: null }); }}>{t("关闭模型调用额度")}</ShadcnButton> : null}
        <Status save={save} />
      </div></>}
    </SettingRow>
  </form>;
}
