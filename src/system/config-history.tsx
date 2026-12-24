import { useState } from "react";
import { translate as t, useLocale } from "../locale";
import { useConfirmation } from "../overlays";
import { useUnsavedChanges } from "../router";
import { BoundedList, ItemRow } from "../steward-ui";
import { Button, CodeDiff, Dialog, Disclosure, Input, SectionPanel, StatusBanner, Table, Tabs } from "../ui";
import { useAction } from "./action";
import { SettingImpacts, type SettingImpact } from "./generations";
import { QueryStatus, useQuery } from "./query";

type Change = { path: string; before?: unknown; after?: unknown };
type Version = { commit: string; message: string; time: string; generationId?: string };
type Values = { kernel: Record<string, unknown>; modules: Record<string, { enabled: boolean; settings: Record<string, unknown> }> };
type Configuration = {
  root: string; revision: string; entries: Version[]; changes: Change[]; sourceDiff: string; pending: Change[];
  effective: Values; defaults: Values; overrides: Values;
};
type Preview = Configuration & { impacts: SettingImpact[]; blockers: string[] };

function fields(values: Values) {
  const result = new Map<string, unknown>();
  for (const [key, value] of Object.entries(values.kernel)) result.set(`kernel.${key}`, value);
  for (const [name, app] of Object.entries(values.modules)) {
    result.set(`modules.${name}.enabled`, app.enabled);
    for (const [key, value] of Object.entries(app.settings)) result.set(`modules.${name}.settings.${key}`, value);
  }
  return result;
}
const fieldPath = (path: string) => path.split(".").map((part, index) => <span key={index}>{index > 0 && <>.<wbr /></>}{part}</span>);
const display = (value: unknown) => value === undefined ? t("未设置") : JSON.stringify(value);

function CurrentValues({ config }: { config: Configuration }) {
  const columns = [config.overrides, config.defaults, config.effective].map(fields);
  const paths = new Set(columns.flatMap(column => [...column.keys()]));
  return <Table columns={[t("字段路径"), t("显式值"), t("默认值"), t("生效值")]}
    rows={[...paths].map(path => [fieldPath(path), ...columns.map(column => display(column.get(path)))])} />;
}

function Changes({ changes, from, to }: { changes: Change[]; from: string; to: string }) {
  return changes.length ? <Table columns={[t("字段路径"), from, to]}
    rows={changes.map(row => [fieldPath(row.path), display(row.before), display(row.after)])} /> : <StatusBanner title={t("没有设置变化")} />;
}

function Comparison({ config, selected }: { config: Configuration; selected?: boolean }) {
  const [tab, setTab] = useState("settings");
  return <div className="ui-stack">
    <Tabs label={t("差异视图")} value={tab} onChange={setTab} items={[
      { value: "settings", label: t("设置差异") }, { value: "source", label: t("源码差异") },
    ]} />
    {tab === "settings" ? <Changes changes={config.changes} from={selected ? t("当前配置") : t("上次保存")}
      to={selected ? t("选中版本") : t("当前配置")} /> : config.sourceDiff ? <CodeDiff diff={config.sourceDiff} /> : <StatusBanner title={t("没有源码变化")} />}
  </div>;
}

function RestorePreview({ commit, revision, close, restored }: {
  commit: string; revision: string; close: () => void; restored: (commit: string) => void;
}) {
  const query = useQuery<Preview>("config-history", { commit, revision });
  const preview = query.data, action = useAction(), confirm = useConfirmation();
  async function restore() {
    if (!preview || !await confirm({ title: t("确认恢复配置？"), danger: true, action: t("确认恢复"),
      message: t("将恢复 {{commit}} 中适用的设置和启停状态。应用版本、业务数据和凭据保持不变。", { commit: commit.slice(0, 12) }) })) return;
    const result = await action.call("config-restore", { commit, revision: preview.revision }) as { commit: string };
    restored(result.commit);
    action.refresh();
  }
  return <Dialog open title={t("当前配置 → 选中版本") + " · " + commit.slice(0, 12)} closeLabel={t("关闭")} onClose={() => { if (!action.pending) close(); }}>
    <QueryStatus query={query} />
    {preview && !query.error && <div className="ui-stack module-status-list config-history">
      <Comparison config={preview} selected />
      <SettingImpacts impacts={preview.impacts} />
      {preview.blockers.map(reason => <StatusBanner key={reason} tone="warning" title={reason} />)}
      {preview.blockers.length ? <StatusBanner title={t("需要恢复软件版本时，请在「系统代际」中选择发布历史。")} /> :
        <Button variant="primary" loading={action.pending} disabled={action.pending || !(preview.changes.length || preview.pending.length)} onClick={() => void action.act(restore)}>{t("恢复配置")}</Button>}
      {action.error && <StatusBanner tone="danger" title={action.error} />}
    </div>}
  </Dialog>;
}

function versionType(message: string) {
  if (message.startsWith("auto:")) return t("自动保存");
  if (message.startsWith("generation:")) return t("代际切换");
  if (message.startsWith("restore:")) return t("恢复配置");
  return t("手动保存");
}

export function ConfigHistory() {
  const locale = useLocale(), query = useQuery<Configuration>("config-history"), action = useAction();
  const config = query.data;
  const [message, setMessage] = useState(""), [result, setResult] = useState("");
  const [selected, setSelected] = useState<string>();
  useUnsavedChanges(!!message || action.pending);
  async function save() {
    if (!config) return;
    setResult("");
    const saved = await action.call("config-commit", { message, revision: config.revision }) as { commit: string };
    setMessage("");
    setResult(t("已保存版本") + " · " + saved.commit.slice(0, 12));
    query.retry();
  }
  return <SectionPanel title={t("当前配置")} action={<Button size="xs" onClick={query.retry} disabled={action.pending}>{t("刷新")}</Button>}>
    <QueryStatus query={query} />
    {config && <div className="ui-stack module-status-list config-history">
      <ItemRow title={config.root} subtitle={config.pending.length ? t("待应用 {{count}} 项", { count: config.pending.length }) : t("已生效")} />
      {config.pending.length > 0 && <Changes changes={config.pending} from={t("生效值")} to={t("待应用值")} />}
      <Disclosure title={t("配置字段与来源")}><CurrentValues config={config} /></Disclosure>
      <Disclosure title={t("距上次保存版本的变化")}><Comparison config={config} /></Disclosure>
      <form className="ui-stack" onSubmit={event => { event.preventDefault(); void action.act(save); }}>
        <Input label={t("版本备注（可选）")} value={message} disabled={action.pending} onChange={event => setMessage(event.target.value)} />
        <div className="row">
          <Button type="submit" variant="primary" size="sm" loading={action.pending}
            disabled={action.pending || !!query.error || !(config.changes.length || config.sourceDiff || !config.entries.length)}>{t("保存版本")}</Button>
          <span className="muted">{t("仅保存到 Git，不应用草稿。")}</span>
        </div>
        {action.error && <StatusBanner tone="danger" title={action.error} />}
      </form>
      {result && <StatusBanner tone="success" title={result} />}
      <Disclosure title={t("配置历史")}>
        <BoundedList items={config.entries} getKey={row => row.commit} emptyTitle={t("还没有版本记录。")} drawerTitle={t("配置历史")}
          renderItem={row => <ItemRow title={row.message || row.commit.slice(0, 12)} subtitle={[
            versionType(row.message), new Date(row.time).toLocaleString(locale), row.commit.slice(0, 12),
            row.generationId && t("代际 {{id}}", { id: row.generationId.slice(0, 12) }),
          ].filter(Boolean).join(" · ")} primaryAction={<Button size="xs" disabled={action.pending} onClick={() => setSelected(row.commit)}>{t("比较差异")}</Button>} />} />
      </Disclosure>
      {selected && <RestorePreview commit={selected} revision={config.revision} close={() => setSelected(undefined)} restored={commit => {
        setSelected(undefined);
        setResult(t("已恢复配置") + " · " + commit.slice(0, 12));
      }} />}
    </div>}
  </SectionPanel>;
}
