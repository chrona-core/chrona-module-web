import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { watch } from "node:fs";
import { pathToFileURL } from "node:url";
import { buildChronaPage } from "./sdk/build-page";
import { additiveInlineSlots } from "./extension-slots";

const base = import.meta.dirname;
const scratch = resolve(process.env.CHRONA_WORKBENCH_DIR ?? join(base, "../chrona-web-review/web-v2-redesign"));
await mkdir(scratch, { recursive: true });
const temporary = await mkdtemp(join(scratch, ".workbench-"));
const now = Date.now();
const iso = (minutesOffset: number) => new Date(now + minutesOffset * 60_000).toISOString();
const args = new URLSearchParams(process.env.CHRONA_WORKBENCH_STATE ?? "");
const state = args.get("state") ?? "full";

const approval = { id: "review-plan", action: "modify_external", title: "审阅并发送本周项目周报摘要", detail: "确认无误后将通过邮件发送给协作组，外部发送后不可撤回。", preview: "本周完成项：Web 工作台高密度改造、通知限流收敛\n待决事项：下周发布窗口确认", createdAt: iso(-18) };
const removal = { id: "remove-demo", action: "delete_data", title: "清理归档的旧测试沙箱数据", detail: "批准后将在自动备份完成后永久移除旧沙箱目录。", preview: "目标目录：sandbox-2026-q3（共 142 MB）", createdAt: iso(-45) };

const workbenchApp = { id: "workbench-id", name: "workbench", description: "三套零 CSS 黄金样板页（列表管理、分栏工作台、吸底设置表单）", status: "active", activeHash: "fixture-version", builtin: false, origin: "local", capabilities: { disable: true, remove: true }, health: { module: "workbench", moduleId: "workbench-id", open: false, runtime: { state: "ready" } }, versions: [{ hash: "fixture-version", status: "approved", createdAt: iso(-120) }], runs: [] };
const chatApp = { id: "chat-id", name: "chat", description: "继续多轮对话、调用工具与核对执行结果", status: "active", activeHash: "chat-version", builtin: false, origin: "local", capabilities: { disable: true, remove: false }, health: { module: "chat", moduleId: "chat-id", open: false, runtime: { state: "running" } }, versions: [], runs: [] };
const mindApp = { id: "mind-id", name: "mind", description: "跟踪长期改进事项、偏好记忆与页面反馈", status: "active", activeHash: "mind-version", builtin: false, origin: "local", capabilities: { disable: true, remove: false }, health: { module: "mind", moduleId: "mind-id", open: false, runtime: { state: "ready" } }, versions: [], runs: [] };
const mailApp = { id: "mail-id", name: "mail", description: "检查重要邮件收件箱并按打扰预算投递提醒", status: "paused", activeHash: "mail-version", builtin: false, origin: "local", capabilities: { enable: true, remove: true }, health: { module: "mail", moduleId: "mail-id", open: false, runtime: { state: "stopped" } }, versions: [], runs: [] };

const approvals = state === "empty" || state === "calm" ? [] : [approval, removal];
const apps = state === "empty" ? [] : [workbenchApp, chatApp, mindApp, mailApp];
const runs = state === "empty" || state === "calm" ? [] : [{ id: "run-1", active: true, status: "running", sessionTitle: "整理并对比三端响应式布局指标", interactions: [], progress: { phase: "正在核对 1440 / 1024 / 390 视口对比度" } }];

const highDensityNotifications = Array.from({ length: 20 }, (_, index) => ({
  id: `notice-${index + 1}`,
  title: index === 0
    ? "每日晨间汇总：3 项任务已完成，1 封重要邮件待看"
    : index === 1
      ? "备份校验通过：最近一次完整快照已落盘"
      : index === 2
        ? "依赖安全巡检：未发现高危漏洞"
        : `后台巡检记录 #${20 - index}：指标采集与归档已完成`,
  body: index % 2 === 0
    ? `这是第 ${index + 1} 条真实压力测试通知正文。包含多句详细说明：已完成数据目录核对、输出契约检查与定时触发器状态同步；如果用户在首页点击该行，才会按需展开完整内容与评价按钮，避免单张卡片把首页拉成几千像素长卷轴。`
    : `摘要记录 ${index + 1}：所有受控工具均在预算时间内返回。`,
  createdAt: iso(-(index * 23 + 5)),
  status: index === 3 && state !== "calm" ? "failed" : "delivered",
  ...(index === 3 && state !== "calm" ? { lastError: "目标推送通道连接超时（已保留本地记录，未丢失）" } : {}),
}));

const highDensityReminders = Array.from({ length: 7 }, (_, index) => ({
  label: ["每周项目复盘与发布核对", "续期域名与 TLS 证书检查", "核对月度模型 Token 预算账单", "归档本月调研笔记到 Files", "清理临时构建缓存", "检查备份恢复演练结果", "同步下周跟进清单"][index]!,
  text: `提醒事项 ${index + 1}`,
  nextAt: iso((index + 1) * 95),
}));

const highDensityConversations = Array.from({ length: 9 }, (_, index) => ({
  id: `conv-${index + 1}`,
  title: ["重塑 Chrona Web 紧凑工作台与槽位组件", "排查每日通知摘要过长与卡片留白问题", "整理 Q4 个人工具自动化清单", "对比 SQLite 备份与增量校验策略", "起草新模块 Author 零 CSS 黄金样板", "审查定时唤醒间隔与打扰预算", "汇总近期论文阅读笔记", "调试本地多视口浏览器几何门禁", "归档旧测试记录"][index]!,
  updatedAt: iso(-(index * 47 + 4)),
}));

const tools = [
  { target: { moduleId: workbenchApp.id, tool: "settings" }, label: "workbench.settings", moduleId: workbenchApp.id, inputSchema: { type: "object", properties: { action: { type: "string" } } } },
  { target: "agent.providers", inputSchema: { type: "object" } },
  { target: { moduleId: workbenchApp.id, tool: "list" }, label: "workbench.list", readOnly: true, moduleId: workbenchApp.id, inputSchema: { type: "object" } },
  { target: { moduleId: chatApp.id, tool: "list" }, label: "chat.list", moduleId: chatApp.id, inputSchema: { type: "object" } },
  { target: { moduleId: mindApp.id, tool: "list" }, label: "mind.list", moduleId: mindApp.id, inputSchema: { type: "object" } },
];
let workbenchSettings = { compact: false };
const declaredSettings = {
  managed: true, hash: workbenchApp.activeHash, base: { baseline: "first", revision: "original" },
  values: { compact: false, timezone: "UTC", privateField: "other", channelTools: ["files.read"],
    rules: [{ id: "one", amount: 0, note: "first", senders: ["one@example.test"], keywords: ["hello, world"] }, { id: "two", amount: 2, note: "second" }] },
  origins: {
    timezone: { kind: "expression", path: "modules/workbench.ts", expression: "sharedZone" },
    rules: { kind: "literal", path: "modules/workbench.ts", rows: { one: {
      amount: { kind: "expression", path: "modules/workbench.ts" }, senders: { kind: "expression", path: "modules/workbench.ts" },
    } } },
  },
  schema: {
    compact: { type: "boolean", description: "Compact", apply: "reload" },
    timezone: { type: "string", description: "Zone", apply: "reload" },
    privateField: { type: "string", description: "Hidden", apply: "reload" },
    channelTools: { type: "strings", description: "Tools", apply: "next-task" },
    rules: { type: "collection", description: "Rules", apply: "reload", itemKey: "id", fields: {
      id: { type: "string" }, amount: { type: "number" }, note: { type: "string" }, senders: { type: "strings", optional: true }, keywords: { type: "strings", optional: true },
    } },
  },
};
let hostAction = "update";
let hostStatus = "Update available";
const hostCollection = {
  key: "hosts", kind: "collection", label: "主机", itemKey: "slug", itemTitleField: "name",
  fields: [{ key: "name", kind: "string", label: "Name" }],
  rowAction: { id: "test", label: "测试连接" },
  rowActions: [
    { id: "update", label: "Update host", confirm: "Request a host update?" },
    { id: "cancel", label: "Cancel update" },
    { id: "rollback", label: "Roll back", confirm: "Request a host rollback?" },
  ],
};
const hostSettings = () => ({
  version: 1,
  sections: [{ id: "remote", title: "远端主机", fields: [hostCollection, { ...hostCollection, key: "empty", label: "Spare hosts" }] }],
  values: { hosts: [
    { slug: "primary", name: "Build host", _actions: [hostAction, "undeclared"], _status: { label: hostStatus } },
    { slug: "fallback", name: `${"east-region-build-host-".repeat(5)}01.test` },
    { slug: "offline", name: "Offline host", _actions: [] },
  ], empty: [] },
});
const list = (items: unknown[] = []) => ({ items, nextCursor: null });
let handler: (request: Request) => Promise<Response>;
let tool: (event: unknown) => Promise<unknown>;
const disconnectHandlers: (() => void | Promise<void>)[] = [];
class ModelError extends Error { constructor(readonly code: string, message: string) { super(message); } }
const data = join(temporary, "data");
await mkdir(data);
await Bun.write(join(data, "web-host.json"), JSON.stringify({ apiKey: "local-workbench-only" }));
process.env.CHRONA_DATA = data;
process.env.CHRONA_RESOURCES = JSON.stringify({ workspace: { kind: 'tree', area: 'data' } });
const fixture = {
  ModelError,
  readItems: async (call: (target: string, args: Record<string, unknown>) => Promise<unknown>, target: string, args = {}) =>
    ((await call(target, args)) as { items: unknown[] }).items,
  applicationCall: (target: string | { moduleId: string; tool: string }, input?: { approval?: string }, options?: { expectedTarget?: { moduleId: string } }): Promise<unknown> => fixture.chrona.call(
    typeof target === "string" ? target.replace(/^[^.]+(?=\.)/, name => options?.expectedTarget?.moduleId ?? fixture.chrona.dependencies[name as keyof typeof fixture.chrona.dependencies] ?? name) : target,
    input,
  ),
  on: (kind: string, callback: typeof tool) => { if (kind === "tool") tool = callback; },
  onDisconnect: (callback: () => void | Promise<void>) => { disconnectHandlers.push(callback); },
  chrona: {
    paths: { module: base, data, content: join(temporary, "content") },
    dependencies: { notify: "notify-id", remind: "remind-id" },
    serve: (callback: typeof handler) => { handler = callback; },
    async call(address: string | { moduleId: string; tool: string }, input?: { settingsModuleId?: string; generation?: { change: { settings: object } }; approval?: string; moduleId?: string; target?: { moduleId: string; tool: string }; action?: string; values?: { compact: boolean }; collection?: string; itemKey?: string; actionId?: string }) {
      const target = typeof address === "string" ? address : `${address.moduleId}.${address.tool}`;
      if (state === "slow") await Bun.sleep(350);
      if (state === "error" && target === "activity.runtime") throw new ModelError("unavailable", "Fixture runtime unavailable");
      switch (target) {
        case "modules.list": return list(apps);
        case "modules.compatibility":
          if (state === "declared-settings" && input?.settingsModuleId === workbenchApp.id) return { generation: declaredSettings };
          return { generation: state === "declared-settings" && input?.generation ? { planId: "settings-plan", revision: "changed" } : null };
        case "modules.switch":
          if (state !== "declared-settings" || !input?.generation) return list();
          Object.assign(declaredSettings.values, input.generation.change.settings);
          return { status: "configured" };
        case "modules.disable":
        case "modules.enable": {
          const app = apps.find(app => app.id === input?.moduleId);
          if (!app) throw new ModelError("not_found", "No fixture app");
          app.status = target === "modules.disable" ? "paused" : "active";
          return { status: app.status };
        }
        case "modules.tools":
          if (!input?.target) return list(tools.map(tool => ({ ...tool, visibility: ["owner"] })));
          if (state === "declared-settings" || input.target.moduleId !== workbenchApp.id || input.target.tool !== "settings") throw new ModelError("not_found", "No settings tool");
          return { admission: { visibility: ["owner"] }, inputSchema: tools[0]!.inputSchema, source: { hash: workbenchApp.activeHash } };
        case "modules.overview": return { app: apps[0], permissions: { module: "workbench", secrets: [] } };
        case "approvals.list": return list(approvals);
        case "approvals.resolve": {
          const index = approvals.findIndex(item => item.id === input?.approval);
          if (index >= 0) approvals.splice(index, 1);
          return { status: "approved" };
        }
        case "activity.runs": return list(runs);
        case "activity.runtime": return { at: iso(0), provider: { name: "Workbench", available: true } };
        case "settings.get": return {
          timezone: "Asia/Shanghai",
          runTimeoutMinutes: 45,
          wake: { minIntervalMs: 180000 },
          moduleModel: { maxCallsPerEvent: 4, maxOutputTokens: 4096, dailyCalls: 60, eventTimeoutMs: 180000, moduleDailyCalls: { mind: 20, mail: 10 } },
          modelUsage: [
            { module: "mind", calls: 8, inputTokens: 14200, outputTokens: 3180, unreportedCalls: 0 },
            { module: "chat", calls: 15, inputTokens: 28400, outputTokens: 6910, unreportedCalls: 1 },
          ],
        };
        case "notify-id.list": return list(state === "empty" ? [] : highDensityNotifications);
        case "notify-id.counts": return { queued: 0, failed: state === "empty" || state === "calm" ? 0 : 1 };
        case "notify-id.activity": return list();
        case "remind-id.list": return { reminders: state === "empty" ? [] : highDensityReminders };
        case "chat-id.list": return { json: JSON.stringify({ items: state === "empty" ? [] : highDensityConversations }) };
        case "mind-id.list": return { json: '{"value":"Mind overview ready."}' };
        case "workbench-id.settings":
          if (state === "row-actions") {
            if (input?.action === "read") return hostSettings();
            if (input?.action !== "item-action" || input.collection !== "hosts" || input.itemKey !== "primary") throw new ModelError("invalid", "Unexpected host settings request");
            if (input.actionId === "test") {
              hostStatus = "Host unreachable";
              return { ok: false, message: "Connection failed" };
            }
            if (input.actionId !== hostAction) throw new ModelError("invalid", "Action unavailable for host");
            if (hostAction === "rollback") return { ok: false, message: "Rollback unavailable" };
            const updating = hostAction === "update";
            hostAction = updating ? "cancel" : "rollback";
            hostStatus = updating ? "Update pending" : "Update canceled";
            return { ok: true, message: updating ? "Update requested" : "Update canceled" };
          }
          if (input?.action === "write" && input.values) workbenchSettings = input.values;
          return { version: 1, sections: [{ id: "display", title: "Workbench display", fields: [{ key: "compact", kind: "boolean", label: "Compact workbench" }] }], values: workbenchSettings };
        case "workbench-id.list": return { json: JSON.stringify({
          value: "Shared React and Query context are active.",
          items: [
            { id: "item-1", title: "核对每周备份快照完整性", category: "ops", status: "active", updatedAt: iso(-12), summary: "自动校验 SQLite、sessions 与凭据目录哈希" },
            { id: "item-2", title: "整理外部邮件重要发件人白名单", category: "mail", status: "active", updatedAt: iso(-65), summary: "仅对命中关键词的邮件发送即时推送" },
            { id: "item-3", title: "归档上月已完成调研报告", category: "files", status: "paused", updatedAt: iso(-240), summary: "按月份移入 files 应用归档目录" },
            { id: "item-4", title: "验证新页面三视口零横向溢出门禁", category: "qa", status: "active", updatedAt: iso(-310), summary: "覆盖 1440×900、1024×768 与 390×844" },
          ],
        }) };
        default: return list();
      }
    },
  },
};
Object.assign(globalThis, { chronaWorkbenchFixture: fixture });
const serverBundle = await Bun.build({ entrypoints: [join(base, "index.ts")], target: "bun", format: "esm", plugins: [{
  name: "workbench chrona fixture", setup(build) {
    build.onResolve({ filter: /^chrona$/ }, () => ({ path: "fixture", namespace: "workbench" }));
    build.onLoad({ filter: /.*/, namespace: "workbench" }, () => ({ contents: "export const { chrona, on, onDisconnect, ModelError, applicationCall, readItems } = globalThis.chronaWorkbenchFixture", loader: "js" }));
  },
}] });
const entry = join(temporary, "server.mjs");
await Bun.write(entry, await serverBundle.outputs[0]!.text());
await import(pathToFileURL(entry).href);

const listArchetypeSource = `import {
  defineChronaPage, PageShell, PageHeader, FilterBar, SectionPanel, StatusBanner,
  ItemRow, Badge, Button, Select, Dialog, Input, Stack, Time, useModuleQuery, useConfirmation,
} from "@chrona/web-ui";
import { useState } from "react";

type TaskItem = { id: string; title: string; category: string; status: string; updatedAt: string; summary: string };
export default defineChronaPage(function GoldenListPage() {
  const query = useModuleQuery<{ value: string; items: TaskItem[] }>("list");
  const confirm = useConfirmation();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [removed, setRemoved] = useState<string[]>([]);
  const [editing, setEditing] = useState<TaskItem | null>(null);
  const items = (query.data?.items ?? []).filter(item => !removed.includes(item.id))
    .filter(item => (status === "all" || item.status === status) && item.title.toLowerCase().includes(search.trim().toLowerCase()));
  return <PageShell width="standard">
    <PageHeader
      level={1}
      title="Project guide"
      description="零自定义 CSS 黄金样板 1：吸顶筛选栏 + 高对比分组面板 + 单主操作配 ⋯ 菜单。"
      actions={<Button size="sm" variant="primary" onClick={() => setEditing({ id: "new", title: "", category: "ops", status: "active", updatedAt: new Date().toISOString(), summary: "" })}>新建条目</Button>}
      filters={<FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜索规则或任务…"
        onReset={search || status !== "all" ? () => { setSearch(""); setStatus("all"); } : undefined}
        meta={\`共 \${items.length} 项\`}
      >
        <Select label="状态" value={status} onChange={setStatus} options={[
          { value: "all", label: "全部状态" },
          { value: "active", label: "运行中" },
          { value: "paused", label: "已暂停" },
        ]} />
      </FilterBar>}
    />
    {query.data?.value && <StatusBanner tone="success" title={query.data.value} />}
    <SectionPanel title="自动化规则清单" count={items.length} flush>
      {items.length ? <ul className="ui-item-list">{items.map(item => <li key={item.id}>
        <ItemRow
          title={item.title}
          subtitle={item.summary}
          badge={<Badge variant={item.status === "active" ? "success" : "warning"}>{item.status === "active" ? "运行中" : "已暂停"}</Badge>}
          meta={<Time value={item.updatedAt} />}
          primaryAction={<Button size="xs" variant="outline" onClick={() => setEditing(item)}>编辑</Button>}
          menuItems={[
            { label: "删除条目", danger: true, onClick: async () => {
              if (await confirm({ title: \`删除「\${item.title}」？\`, danger: true, action: "删除" })) setRemoved(prev => [...prev, item.id]);
            } },
          ]}
        />
      </li>)}</ul> : <div className="ui-bounded-footer"><span>没有匹配的条目。</span></div>}
    </SectionPanel>
    <Dialog open={!!editing} title={editing?.id === "new" ? "新建条目" : "编辑条目"} closeLabel="关闭" onClose={() => setEditing(null)}>
      {editing && <Stack>
        <Input label="标题" value={editing.title} onChange={event => setEditing({ ...editing, title: event.target.value })} />
        <div className="row ui-dialog-actions">
          <Button variant="outline" onClick={() => setEditing(null)}>取消</Button>
          <Button variant="primary" onClick={() => setEditing(null)}>保存</Button>
        </div>
      </Stack>}
    </Dialog>
  </PageShell>;
});`;

const workspaceArchetypeSource = `import {
  defineChronaPage, SplitWorkspace, WorkspaceHeader, ViewTabs, ScrollArea,
  ActionOption, Message, CodeDiff, Composer, Textarea, Button, useModuleQuery,
} from "@chrona/web-ui";
import { useState } from "react";

const threads = [
  { id: "weekly", label: "本周架构与前端巡检", desc: "已完成三视口对比度与字号门禁" },
  { id: "digest", label: "通知打扰预算收敛", desc: "默认折叠前 5 条并支持抽屉展开" },
  { id: "sdk", label: "Author 零 CSS 样板生成", desc: "等待确认最终字段" },
];
export default defineChronaPage(function GoldenWorkspacePage() {
  const [selected, setSelected] = useState(threads[0]!.id);
  const [tab, setTab] = useState("discussion");
  const [draft, setDraft] = useState("");
  const query = useModuleQuery<{ value: string }>("list");
  const active = threads.find(item => item.id === selected) ?? threads[0]!;
  return <SplitWorkspace
    title="Work queue"
    description="零 CSS 黄金样板 2：紧凑分栏工作台"
    breadcrumb={\`工作队列 / \${active.label}\`}
    mobileSidebarOpen={false}
    sidebar={<ScrollArea label="队列列表">
      {threads.map(item => <ActionOption key={item.id} compact label={item.label} description={item.desc} selected={item.id === selected} onClick={() => setSelected(item.id)} />)}
    </ScrollArea>}
  >
    <WorkspaceHeader title={active.label} status="正在跟进" statusTone="success" subtitle={query.data?.value ?? "加载中…"} />
    <ViewTabs items={[{ value: "discussion", label: "进展记录" }, { value: "changes", label: "变更对比" }]} value={tab} onChange={setTab} />
    <ScrollArea label="工作详情" follow>
      {tab === "discussion" ? <>
        <Message author="你" tone="user"><p>请把首页近期动态控制在首屏高度以内，不要拉成几千像素长列表。</p></Message>
        <Message author="Chrona"><p>已切换为 <strong>BoundedList</strong> 紧凑单行模式，默认展示最新 5 条，点击任意行可展开全文与评价，超出部分通过右侧抽屉查看全部。</p></Message>
      </> : <CodeDiff filename="src/tokens.css" diff={"--- a/src/tokens.css\\n+++ b/src/tokens.css\\n@@ -1,3 +1,3 @@\\n---bg-canvas: light-dark(#f6f7f6, #111413);\\n+--bg-canvas: light-dark(#ebefed, #0e1110);\\n --bg-surface: light-dark(#ffffff, #171c1b);"} />}
    </ScrollArea>
    <Composer hint="按 Enter 发送，Shift+Enter 换行" onSubmit={() => setDraft("")} actions={<Button variant="primary" disabled={!draft.trim()} onClick={() => setDraft("")}>发送</Button>}>
      <Textarea aria-label="继续补充" placeholder="继续交代下一步安排…" value={draft} onChange={event => setDraft(event.target.value)} />
    </Composer>
  </SplitWorkspace>;
});`;

const settingsArchetypeSource = `import {
  defineChronaPage, PageShell, SectionPanel, ModuleSettings, SettingsForm, SettingRow, Input, Select,
} from "@chrona/web-ui";
import { useState } from "react";

export default defineChronaPage(function GoldenSettingsPage() {
  const [saved, setSaved] = useState({ name: "Default Workspace", digestHour: "09:00", level: "important" });
  const [draft, setDraft] = useState(saved);
  const [message, setMessage] = useState("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  return <PageShell width="narrow">
    <SectionPanel title="Workbench settings" subtitle="零 CSS 黄金样板 3：左说明右控件 + 吸底未保存更改栏" flush>
      <SettingsForm
        dirty={dirty}
        message={message}
        onDiscard={() => { setDraft(saved); setMessage(""); }}
        onSave={() => { setSaved(draft); setMessage("设置已保存。"); }}
      >
        <SettingRow label="工作区名称" htmlFor="wb-name" description="用于侧栏标题与通知来源标识。">
          <Input id="wb-name" value={draft.name} onChange={event => { setDraft({ ...draft, name: event.target.value }); setMessage(""); }} />
        </SettingRow>
        <SettingRow label="每日汇总时间" htmlFor="wb-hour" description="非紧急动态将在此时间合并投递。">
          <Input id="wb-hour" value={draft.digestHour} onChange={event => { setDraft({ ...draft, digestHour: event.target.value }); setMessage(""); }} />
        </SettingRow>
        <SettingRow label="默认推送级别" description="控制后台巡检消息的打扰程度。">
          <Select hideLabel label="推送级别" value={draft.level} onChange={level => { setDraft({ ...draft, level }); setMessage(""); }} options={[
            { value: "important", label: "仅重要事项立即提醒" },
            { value: "digest", label: "全部转入每日汇总" },
          ]} />
        </SettingRow>
      </SettingsForm>
    </SectionPanel>
    <ModuleSettings fields={["compact", "timezone", "channelTools", "rules"]} />
  </PageShell>;
});`;

const chatSlotsFixture = `import { Button, InlineRenderer, Markdown, useModuleModal } from "@chrona/web-ui";
export default function ChatSlotsFixture() {
  const { openModal, openModalSlot } = useModuleModal();
  return <>
    <Button onClick={() => openModalSlot({ slot: "chat.file-preview", title: "Report preview", props: {
      providerId: "provider-1", baseDir: "/workspace", path: "report.txt", startLine: 4, endLine: 6,
    } })}>Preview report</Button>
    <Button onClick={() => openModal({ module: "workbench", id: "generic-modal", props: { message: "Explicit modal" } })}>Open generic modal</Button>
    <Markdown content={${JSON.stringify("| Name | Value |\n| :--- | ---: |\n| **Report** | 12 |\n\n```mermaid\ngraph TD\n```")}}
      renderTable={(input, fallback) => <InlineRenderer input={input} fallback={fallback} />}
      renderCode={(language, source, fallback) => <InlineRenderer input={{ slot: "chat.markdown-code", language, source }} fallback={fallback} />} />
    <InlineRenderer input={{ slot: "chat.tool-result", tool: "m_fixture_read", error: false, text: "Tool body" }} fallback={<p>Tool fallback</p>} />
    <InlineRenderer input={{ slot: "chat.tool-result", tool: "m_fixture_other", error: false, text: "Other tool body" }} fallback={<p>Other tool fallback</p>} />
    {${JSON.stringify(additiveInlineSlots)}.map(slot => <section key={slot} data-slot={slot}>
      <p>Built-in control</p>
      <InlineRenderer input={{ slot, conversationId: "conversation-1", runId: "run-1", outputId: "output-1", text: "Output body" }} />
    </section>)}
  </>;
}`;

if (apps.length && state !== "row-actions") {
  for (const [owner, id, title, layout, icon, description, sourceCode] of [
    [workbenchApp, "guide", "Project guide", "document", "folder", "零 CSS 列表管理黄金样板（吸顶筛选 + ⋯ 行操作菜单）", listArchetypeSource, undefined],
    [workbenchApp, "main", "Work queue", "workspace", "wrench", "零 CSS 分栏工作台黄金样板（紧凑会话与 Diff 对比）", workspaceArchetypeSource, undefined],
    [workbenchApp, "preferences", "Workbench settings", "document", "folder", "零 CSS 设置表单黄金样板（左说明右控件 + 吸底保存栏）", settingsArchetypeSource],
    [chatApp, "main", "Chat", "workspace", "message-square", "继续对话、调用工具和查看结果。", state === "slots" ? chatSlotsFixture : workspaceArchetypeSource, undefined],
    [mindApp, "main", "Mind", "document", "brain", "查看改进进展、管理记忆和学习范围。", listArchetypeSource, undefined],
  ] as const) {
    const source = join(temporary, `${owner.name}-${id}.tsx`);
    await Bun.write(source, sourceCode);
    const bundle = await buildChronaPage({ entry: source, module: owner.name });
    await tool!({ id: "page-set", caller: { kind: "module", module: owner.name, moduleId: owner.id, hash: owner.activeHash }, args: {
      id, title, layout, tools: ["list"], description, icon, ...bundle,
      ...(id === "guide" && { localizations: { en: { description: "Browse the example project." }, "zh-CN": { title: "项目指南", description: "浏览示例项目。" } } }),
    } });
  }
}
if (state === "slots") {
  const extension = `import { jsx } from "react/jsx-runtime";
import { useModuleHost } from "@chrona/web-ui";
export default function Contribution() {
  const { props, module, id } = useModuleHost();
  return jsx("output", { "data-contribution": id, children: module + "/" + id + ": " + JSON.stringify(props.input ?? props) });
}`;
  for (const [owner, id, surface, match, javascript] of [
    ...additiveInlineSlots.flatMap(slot => [
      [workbenchApp, slot.slice(5), "inline", { slot }, extension] as const,
      [mindApp, slot.slice(5), "inline", { slot }, extension] as const,
    ]),
    [mindApp, "broken", "inline", { slot: "chat.composer-footer" }, 'export default function Broken() { throw new Error("Fixture contribution failed"); }'],
    [mindApp, "actions", "inline", { slot: "chat.composer-footer" }, extension],
    [mindApp, "table", "inline", { slot: "chat.markdown-table" }, extension],
    [mindApp, "diagram", "inline", { slot: "chat.markdown-code", language: "mermaid" }, extension],
    [mindApp, "tool-result", "inline", { slot: "chat.tool-result", tool: "m_fixture_read" }, extension],
    [workbenchApp, "file-preview", "modal", { slot: "chat.file-preview" }, extension],
    [workbenchApp, "generic-modal", "modal", undefined, extension],
  ] as const) {
    await tool!({ id: "page-set", caller: { kind: "module", module: owner.name, moduleId: owner.id, hash: owner.activeHash },
      args: { id, title: id, surface, match, javascript } });
  }
}
if (state === "apps-tabs") {
  const source = join(temporary, "apps-tab.tsx");
  await Bun.write(source, `import { Button, PageShell, SectionPanel, StatusBanner, useModuleHost, useModuleQuery } from "@chrona/web-ui";
export default function AppsTabFixture() {
  const { props, openModal } = useModuleHost();
  const result = useModuleQuery("list");
  return <PageShell><SectionPanel title="Tab fixture">
    <div data-tab-props>{JSON.stringify(props)}</div>
    {result.data && <StatusBanner title={result.data.value} />}
    <Button onClick={() => openModal({ module: "workbench", id: "tab-modal", title: "Tab modal" })}>Open tab modal</Button>
  </SectionPanel></PageShell>;
}`);
  for (const [owner, id, title, titleZh] of [
    [workbenchApp, "reports", "Reports", "报告"],
    [workbenchApp, "browse", "Workbench browser", "工作台浏览"],
    [mindApp, "index", "Mind resources", "记忆资源"],
  ] as const) {
    const bundle = await buildChronaPage({ entry: source, module: owner.name });
    await tool!({ id: "page-set", caller: { kind: "module", module: owner.name, moduleId: owner.id, hash: owner.activeHash }, args: {
      id, title, description: "Default tab description", icon: "folder-open", layout: "workspace", tools: ["list"],
      match: { slot: "apps.tab" }, ...(id === "reports" && { surface: "page" }),
      props: { marker: id, embedded: false },
      localizations: { en: { description: "Browse fixture content." }, "zh-CN": { title: titleZh, description: "浏览测试内容。" } },
      ...bundle, css: "[data-tab-props] { border-inline-start: 3px solid var(--accent); }",
    } });
  }
  await tool!({ id: "page-set", caller: { kind: "module", module: workbenchApp.name, moduleId: workbenchApp.id, hash: workbenchApp.activeHash }, args: {
    id: "tab-modal", title: "Tab modal", surface: "modal",
    javascript: 'import { jsx } from "react/jsx-runtime"; export default function TabModal() { return jsx("p", { children: "Modal contents" }); }',
  } });
}
const clients = new Set<ReadableStreamDefaultController<string>>();
const server = Bun.serve({ hostname: "127.0.0.1", port: Number(process.env.CHRONA_WORKBENCH_PORT ?? 0), async fetch(request) {
  const url = new URL(request.url);
  if (url.pathname === "/__workbench/reload") {
    let own: ReadableStreamDefaultController<string>;
    return new Response(new ReadableStream<string>({ start(stream) { own = stream; clients.add(stream); stream.enqueue(": ready\n\n"); }, cancel() { clients.delete(own); } }), { headers: { "content-type": "text/event-stream" } });
  }
  if (url.pathname === "/__workbench/client.js") return new Response(`new EventSource('/__workbench/reload').onmessage = () => location.reload();`, { headers: { "content-type": "text/javascript" } });
  if (url.pathname === "/__workbench/publish" && request.method === "POST") {
    const payload = await request.json();
    const invalidate = url.searchParams.getAll("invalidate");
    return Response.json(await tool!({ id: "publish", caller: { kind: "module", moduleId: workbenchApp.id, module: workbenchApp.name }, args: { topic: "workbench.updated", payload, invalidate: invalidate.length ? invalidate : ["today"] } }));
  }
  const response = await handler!(request);
  if (process.argv.includes("--watch") && response.headers.get("content-type")?.startsWith("text/html"))
    return new Response((await response.text()).replace("</body>", '<script src="/__workbench/client.js" type="module"></script></body>'), { headers: response.headers, status: response.status });
  return response;
} });
const origin = `http://127.0.0.1:${server.port}`;
if (args.get("auth") !== "setup") {
  await handler!(new Request(`${origin}/api/web/auth/setup`, { method: "POST", headers: { authorization: "Bearer local-workbench-only", "content-type": "application/json" }, body: JSON.stringify({ password: "workbench-password" }) }));
}
console.log(origin);
const watchers = [];
if (process.argv.includes("--watch")) {
  let pending: ReturnType<typeof setTimeout>;
  const rebuild = () => { clearTimeout(pending); pending = setTimeout(async () => {
    const child = Bun.spawn([process.execPath, "run", "build"], { cwd: base, stdout: "inherit", stderr: "inherit" });
    if (await child.exited === 0) for (const client of clients) client.enqueue("data: reload\n\n");
  }, 100); };
  watchers.push(watch(join(base, "src"), { recursive: true }, rebuild), watch(join(base, "sdk"), { recursive: true }, rebuild), watch(join(base, "shell.css"), rebuild));
}
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, async () => {
  for (const watcher of watchers) watcher.close();
  server.stop(true);
  for (const disconnect of disconnectHandlers) await disconnect();
  await rm(temporary, { recursive: true, force: true });
  process.exit();
});
