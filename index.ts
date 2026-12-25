import { applicationCall, chrona, ModelError, on, onDisconnect, readItems } from "chrona";
import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
import { storage } from "chrona/storage";
import { settingsAction, settingsActionResult, settingsView as declarativeSettingsView } from "./declarative-settings";
import { createPages, pageDirectory, PageRejection, pageToolNames, vendorJavascriptFile, type Caller, type ModuleState } from "./pages";
import { shareVendorImports } from "./page-resources";
import { transferPageFile } from "./page-transfer";
import { todayView } from "./today";
import { declaredView, derived, settingsControls, online, publishSettings, settingsView, updateSettings, type DeclaredSettings } from "./settings";
import { appOverview, systemApps } from "./app-overview";
import { decodeBase64 } from "./attachments";
import { createWebHttp, readWebHostConfiguration } from "./http";
import { readOnboarding, saveOnboarding } from "./onboarding";
import { webAssets } from "./web-assets";
import { providerDashboard, providerModels } from "./provider-dashboard";
import { createFilePreview, fileRoots } from "./file-preview";
import { resolveModalSlot } from "./extension-slots";

const filePreview = createFilePreview(args => chrona.call("agent.inspect", args), args => chrona.call("agent.providers", args), async args => {
  const chat = await pages.getActive("chat", "main");
  if (!chat) throw Object.assign(new Error("Chat is unavailable"), { code: "unavailable" });
  return chrona.call({ moduleId: chat.moduleId, tool: "run-file-preview" }, args,
    { expectedTarget: { moduleId: chat.moduleId, hash: chat.hash } });
});

// Web owns browser authentication before dispatching its private data API.
type Args = Record<string, unknown>;
type UserTool = { target: string | { moduleId: string; tool: string }; 
  label?: string; moduleId?: string; inputSchema: Record<string, unknown>; outputSchema: Record<string, unknown> | null };
type TargetPin = { moduleId: string; hash: string };
const call = (target: string, args: Args = {}, options: { key?: string } = {}) => applicationCall(target, Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined)), options);
const STATUS: Record<string, number> = { forbidden: 403, not_found: 404, invalid: 400, undeclared: 403, cycle: 409, conflict: 409, page_revision_changed: 409, unknown: 409, unavailable: 503 };
const NO_ROUTE = Symbol("no-route");
type ApiContext = { request: Request; url: URL; path: string[]; body: Args; route: string };
type ApiResult = unknown | typeof NO_ROUTE;
type ApiHandler = (context: ApiContext) => Promise<ApiResult>;

// Share system invalidations and module events with authenticated browser clients.
const streams = new Set<ReadableStreamDefaultController<Uint8Array>>(), encoder = new TextEncoder();
let ping: ReturnType<typeof setInterval> | undefined;
const streamId = crypto.randomUUID();
let sequence = 0;
const scopes = ["today", "approvals", "runs", "modules", "pages", "settings", "recent-chat"] as const;
type Scope = typeof scopes[number];
function removeStream(stream: ReadableStreamDefaultController<Uint8Array>) {
  streams.delete(stream);
  if (!streams.size && ping) { clearInterval(ping); ping = undefined; }
}
function send(chunk: string) {
  const bytes = encoder.encode(chunk);
  for (const stream of streams) try { stream.enqueue(bytes); } catch (error) {
    console.error(JSON.stringify({ component: "web", event: "sse_write_failed", error: String(error) }));
    removeStream(stream);
  }
}
function broadcast(event: Args) { send(`id: ${streamId}:${++sequence}\ndata: ${JSON.stringify(event)}\n\n`); }
function invalidate(...updated: Scope[]) { broadcast({ type: "system.invalidate", scopes: updated }); }
const reports = new Map<string, { hash: string; capability: string; reason: string; at: string }>();
const healthReport = z.discriminatedUnion("state", [
  z.object({ state: z.literal("clear") }).strict(),
  z.object({ state: z.literal("degraded"), capability: z.string().regex(/^[a-z][a-z0-9-]{0,60}$/),
    reason: z.enum(["unconfigured", "disconnected", "unavailable", "failed"]) }).strict(),
]);
function reported<T extends { id: string; activeHash?: string | null }>(app: T) {
  const report = reports.get(app.id);
  if (!report || report.hash !== app.activeHash || Date.now() - Date.parse(report.at) >= 600_000) return app;
  return { ...app, report };
}
type Registration = { state: string; keys?: Record<string, string[]>; at?: string; reason?: string };
type StatusApp = ModuleState & { health?: { registration?: Registration } };
async function checkedRegistration(app: ModuleState, registration?: Registration) {
  const expected = registration?.keys?.["web.page-set"];
  if (app.status !== "active" || registration?.state !== "ready" || !expected?.length) return registration;
  const missing = await pages.missing(app, expected);
  return missing.length ? { ...registration, state: "failed", reason: "missing", missing } : registration;
}
async function statusInventory() {
  const apps = await readItems<StatusApp>(call, "modules.list", { detail: true });
  return Promise.all(apps.map(async app => {
    if (app.health?.registration) app.health.registration = await checkedRegistration(app, app.health.registration);
    return reported(app);
  }));
}
const repairs = new Map<string, string>();
let checkAfter = 0;
async function repairMissingPages() {
  if (Date.now() < checkAfter) return;
  checkAfter = Date.now() + 30_000;
  const apps = await statusInventory();
  for (const id of repairs.keys()) if (!apps.some(app => app.id === id)) repairs.delete(id);
  for (const app of apps) {
    if (!app.activeHash || app.health?.registration?.reason !== "missing") {
      if (app.health?.registration?.state === "ready") repairs.delete(app.id);
      continue;
    }
    if (repairs.get(app.id) === app.activeHash) continue;
    await call("modules.register", { moduleId: app.id, hash: app.activeHash }, { key: crypto.randomUUID() });
    repairs.set(app.id, app.activeHash);
  }
}
const readApprovals = () => readItems(call, "approvals.list");
const readRuns = () => readItems(call, "activity.runs");
let watched: string[] | undefined;
async function detectChanges() {
  if (!streams.size) { watched = undefined; return; }
  const next = (await Promise.all([readApprovals(), readRuns()])).map(value => JSON.stringify(value));
  if (watched && watched[0] !== next[0]) invalidate("today", "approvals");
  if (watched && watched[1] !== next[1]) invalidate("today", "runs");
  watched = next;
  await repairMissingPages();
}
let polling = false;
setInterval(() => {
  if (polling) return;
  polling = true;
  void detectChanges().catch(error => console.error(JSON.stringify({ component: "web", event: "system_poll_failed", error: String(error).slice(0, 300) }))).finally(() => { polling = false; });
}, 1000);
function events() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(stream) {
      controller = stream; streams.add(stream);
      stream.enqueue(encoder.encode(": connected\n\n"));
      // The ping keeps the stream under the servers' idle timeouts.
      ping ??= setInterval(() => send(": ping\n\n"), 5000);
    },
    cancel() {
      removeStream(controller);
    },
  });
  return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache", "x-chrona-reconnect": "update", "x-accel-buffering": "no" } });
}
// Pages apps register (module-dependency-direction §4); `tools` is what this page may call of that app.
const workspace = storage.resource("workspace", "tree");
const pages = createPages({ dataDir: workspace, moduleDir: chrona.paths.module, ...pageDirectory(call) });
on("tool", async (event: { id: string; args: Args; caller?: Caller }) => {
  // Chrona records the caller of every routed call; only the build's smoke start sends a tool event without one.
  if (event.id === "today") return { result: event.caller ? await todayView(call, async () => (await recentChat()).map(row => ({
    ...row, status: row.runState ?? "idle", lastActivityAt: row.updatedAt,
  }))) : { ignored: "no caller" } };
  if (event.id === "remote-entry" || event.id === "cloudflare-entry") {
    if (event.caller?.kind !== "module" || event.caller.module !== "device-access") {
      throw Object.assign(new Error("Device Access module required"), { code: "forbidden" });
    }
    const { origin, cloudflare } = z.object({ origin: z.string().nullable(), cloudflare: z.boolean().optional() }).strict().parse(event.args);
    if (origin === null) {
      webHttp.closeRemote();
      return { result: { port: null } };
    }
    return { result: { port: webHttp.openRemote(origin, event.id === "cloudflare-entry" || cloudflare) } };
  }
  if (event.id === "publish") {
    const caller = event.caller;
    if (caller?.kind !== "module" || !caller.module || !caller.moduleId) throw Object.assign(new Error("Module identity required"), { code: "forbidden" });
    const input = z.object({ topic: z.string().min(1).max(120), payload: z.record(z.string(), z.unknown()).optional(), invalidate: z.array(z.string()).optional() }).strict().parse(event.args);
    if (input.topic === "app.health") {
      if (!caller.hash) throw new Error("Missing reporting version");
      const report = healthReport.parse(input.payload);
      if (report.state === "degraded") {
        reports.delete(caller.moduleId);
        reports.set(caller.moduleId, { hash: caller.hash, capability: report.capability, reason: report.reason, at: new Date().toISOString() });
        if (reports.size > 256) reports.delete(reports.keys().next().value!);
      } else if (reports.get(caller.moduleId)?.hash === caller.hash) reports.delete(caller.moduleId);
      invalidate("modules");
    }
    broadcast({ type: "module.event", moduleId: caller.moduleId, module: caller.module, topic: input.topic, payload: input.payload ?? null, at: new Date().toISOString() });
    const updated = scopes.filter(scope => input.invalidate?.includes(scope));
    if (updated.length) invalidate(...updated);
    return { result: { subscribers: streams.size } };
  }
  if (!event.caller && event.id !== "catalog") return { result: { ignored: "no caller" } };
  const result = await pages.tool(event.id, event.args, event.caller).catch(error => {
    if (error instanceof PageRejection) throw new ModelError(error.code, error.message);
    throw error;
  });
  if (event.caller && ["page-set", "page-remove"].includes(event.id)) invalidate("pages", "modules");
  return { result };
});

async function recentChat(inventory = listPages()) {
  const page = (await inventory).find(page => page.module === "chat" && page.id === "main");
  if (!page) return [];
  const reply = await applicationCall({ moduleId: page.moduleId, tool: "list" }, {}, { expectedTarget: { moduleId: page.moduleId } }) as { json: string };
  const rows = z.object({ items: z.array(z.object({ id: z.string(), title: z.string(), updatedAt: z.string(), archived: z.boolean().optional(),
    runState: z.string().optional(), queuePaused: z.boolean().optional(), needsCheck: z.boolean().optional() })) }).parse(JSON.parse(reply.json)).items;
  const sorted = rows.filter(row => !row.archived).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return sorted.filter((row, index) => index < 5 || row.runState === 'waiting' || row.queuePaused || row.needsCheck);
}

async function getSettings() {
  return settingsView(call);
}
async function approvalRoute({ request, path, body }: ApiContext): Promise<ApiResult> {
  if (request.method === "POST" && path[0] === "approvals" && path[2] === "resolve" && path.length === 3) {
    if (Object.keys(body).some(key => key !== "decision") || body.decision !== "approve" && body.decision !== "deny") throw Object.assign(new Error("审批参数无效"), { code: "invalid" });
    const result = await call("approvals.resolve", { approval: path[1], decision: body.decision });
    invalidate("today", "approvals", "runs", "modules");
    return result;
  }
  return NO_ROUTE;
}
/** A credential the user typed goes straight to the kernel (v2-16); the page never reads one back. */
async function secretRoute({ request, path, body }: ApiContext): Promise<ApiResult> {
  if (request.method !== "POST" || path[0] !== "secrets") return NO_ROUTE;
  // The page saves field by field: what is left blank keeps its saved value (v2-16 §2.1).
  if (path.length === 2) return call("secrets.set", { name: path[1], value: body.value, merge: true });
  if (path[2] === "remove" && path.length === 3) return call("secrets.remove", { name: path[1], ...(typeof body.field === "string" ? { field: body.field } : {}) });
  // v2-30 §4: the scopes come from the declaring app's manifest, shown on the page.
  if (path[2] === "authorize" && path.length === 3) return call("secrets.authorize", { name: path[1], provider: body.provider, scopes: typeof body.scopes === "string" ? body.scopes.split(/\s+/).filter(Boolean) : body.scopes, ...(body.account ? { account: body.account } : {}) });
  return NO_ROUTE;
}
async function moduleSettings(moduleId: string, body?: Args) {
  const parsed = body === undefined ? undefined : settingsAction.safeParse(body);
  if (parsed && !parsed.success) throw Object.assign(new Error("设置操作格式无效"), { code: "invalid" });
  const action = parsed?.data ?? { action: "read" as const };
  const [modules, secrets, { generation: config }] = await Promise.all([
    readItems<{ id: string; name: string; status: string }>(call, "modules.list"),
    readItems<{ name: string; configured: boolean; modules: string[] }>(call, "secrets.list"),
    call("modules.compatibility", { settingsModuleId: moduleId }) as Promise<{ generation: DeclaredSettings | null }>,
  ]);
  const module = modules.find(item => item.id === moduleId);
  if (!module) throw Object.assign(new Error("没有这个模块"), { code: "not_found" });
  if (config) settingsControls(config);
  const credentials = secrets.filter(secret => secret.modules.includes(module.name)).map(({ name, configured }) => ({ name, configured, accounts: config?.accounts?.[name] }));
  const target = { moduleId, tool: "settings" };
  const reference = module.status !== "active" ? null : await call("modules.tools", { target }).catch((error: unknown) => {
    if (error && typeof error === "object" && "code" in error && error.code === "not_found") return null;
    throw error;
  }) as { admission?: { visibility: string[] }; inputSchema?: { properties?: Args }; source?: { hash?: string } } | null;
  const visibility = reference?.admission?.visibility;
  const properties = reference?.inputSchema?.properties;
  const supported = visibility?.length === 1 && visibility[0] === "owner" && Object.hasOwn(properties ?? {}, "action");
  const hash = config?.hash ?? reference?.source?.hash;
  const options = { expectedTarget: { moduleId, ...(hash ? { hash } : {}) } };
  if (config?.settingsTool && !supported && action.action !== "read") throw new ModelError("forbidden", "请修改配置源码。");
  if (config && (action.action === "write" || action.action === "upsert-item" || action.action === "delete-item" || action.action === "validate")) {
    const input = action.action === "validate" ? action.input : action;
    if (input.action !== "delete-item") {
      const fields = input.action === "write" ? config.schema : config.schema[input.collection]?.fields;
      for (const [name, value] of Object.entries(input.action === "write" ? input.values : input.item)) {
        if (fields?.[name]?.type === "strings" && (!Array.isArray(value) || value.some(item => typeof item !== "string"))) {
          throw new ModelError("invalid", `${name}: expected string[]`);
        }
      }
    }
    if (input.action !== "write" && config.schema[input.collection]?.type === "collection") {
      if (!online(config, input.collection) || derived(config, input.collection)) throw new ModelError("forbidden", "请修改配置源码。");
      if (action.base?.baseline !== config.base.baseline || action.base.revision !== config.base.revision) {
        throw new ModelError("conflict", "配置已变化，请刷新后重试。");
      }
      const spec = config.schema[input.collection]!;
      const key = spec.itemKey!;
      const id = input.action === "upsert-item" ? input.item[key] : input.itemKey;
      const current = config.values[input.collection] as Args[];
      const index = current.findIndex(row => row[key] === id);
      const protectedFields = config.origins?.[input.collection]?.rows?.[String(id)];
      if (protectedFields && Object.keys(protectedFields).some(name => input.action === "delete-item" || !isDeepStrictEqual(input.item[name], current[index]?.[name]))) {
        throw new ModelError("forbidden", "请修改配置源码。");
      }
      const explicit = config.explicit?.[input.collection] as Args[] | undefined;
      function intent(rows: Args[]) {
        if (!config?.explicit) return rows;
        return rows.map(row => {
          const original = explicit?.find(old => old[key] === row[key]);
          const effective = current.find(old => old[key] === row[key]);
          if (!effective) return row;
          return Object.fromEntries(Object.entries(row).filter(([field, value]) => field === key ||
            Object.hasOwn(original ?? {}, field) || !isDeepStrictEqual(value, effective[field])));
        });
      }
      if (!supported) {
        const rows = [...current];
        if (input.action === "delete-item") {
          if (index < 0) throw new ModelError("not_found", "没有这条记录。");
          rows.splice(index, 1);
        } else rows[index < 0 ? rows.length : index] = Object.fromEntries(Object.entries(input.item).filter(([name, value]) => protectedFields?.[name] || !spec.fields?.[name]?.optional || value !== "" && value !== null));
        const generation = { ...action.base, change: { name: module.name, settings: { [input.collection]: intent(rows) } } };
        if (action.action === "validate") await call("modules.compatibility", { generation });
        else await publishSettings(call, generation);
        return { ok: true, message: "" };
      }
      const change = input.action === "upsert-item" ? { action: input.action, collection: input.collection, item: input.item }
        : { action: input.action, collection: input.collection, itemKey: input.itemKey };
      const checked = settingsActionResult.parse(await applicationCall(target, { action: "validate", input: change }, options));
      if (action.action === "validate") return checked;
      const rows = checked.settings?.[input.collection];
      if (!checked.ok || !Array.isArray(rows)) throw new ModelError("invalid", checked.message);
      await publishSettings(call, { ...action.base, change: { name: module.name, settings: { [input.collection]: intent(rows) } } });
      return { supported: true, credentials };
    }
  }
  if (config && action.action === "write") {
    if (Object.keys(action.values).some(key => config.schema[key]?.type === "collection")) throw new ModelError("invalid", "请逐项编辑集合。");
    if (!action.base || action.base.baseline !== config.base.baseline || action.base.revision !== config.base.revision) {
      throw new ModelError("conflict", "配置已变化，请刷新后重试。");
    }
    const keys = Object.keys(action.values);
    if (keys.some(key => !Object.hasOwn(config.schema, key))) {
      // Authorization-bound controls belong to the application, never to the settings file.
      if (!supported || keys.some(key => Object.hasOwn(config.schema, key))) throw new ModelError("invalid", "不能混合修改配置与动态选项。");
      const current = declarativeSettingsView.parse(await applicationCall(target, { action: "read" }, options));
      const fields = current.sections.flatMap(section => section.fields);
      if (!keys.every(key => fields.some(field => field.key === key && field.kind !== "secret" && field.kind !== "collection"))) throw new ModelError("invalid", "未知设置。");
      const view = declarativeSettingsView.parse(await applicationCall(target, { action: "write", values: action.values }, options));
      return { supported: true, credentials, base: config.base, view: declaredView(config, view) };
    }
    const settings = Object.fromEntries(Object.entries(action.values).filter(([key, value]) => !isDeepStrictEqual(config.values[key], value)));
    if (!Object.keys(settings).length) return { supported: true, credentials };
    if (Object.keys(settings).some(key => !online(config, key) || derived(config, key))) throw new ModelError("forbidden", "请修改配置源码。");
    const actions = properties?.action as { enum?: string[] } | undefined;
    if (supported && actions?.enum?.includes("validate")) {
      const validation = properties?.input ? { input: { action: "write", values: { ...config.values, ...settings } } } : { values: settings };
      const result = await applicationCall(target, { action: "validate", ...validation }, options);
      if (properties?.input) {
        const checked = settingsActionResult.parse(result);
        if (!checked.ok) throw new ModelError("invalid", checked.message);
      } else declarativeSettingsView.parse(result);
    }
    await publishSettings(call, { ...action.base, change: { name: module.name, settings } });
    return { supported: true, credentials };
  }
  if (action.action === "read" && config) {
    const view = supported ? declarativeSettingsView.parse(await applicationCall(target, action, options)) : undefined;
    return { supported: true, credentials, base: config.base, view: declaredView(config, view) };
  }
  if (!supported) {
    if (body) throw Object.assign(new Error("此模块没有设置工具"), { code: "not_found" });
    return { supported: false, credentials };
  }
  const result = await applicationCall(target, action, options);
  const resultOnly = action.action === "item-action" || action.action === "validate" || action.action === "test-connection";
  const response = (resultOnly ? settingsActionResult : declarativeSettingsView).safeParse(result);
  if (!response.success) throw Object.assign(new Error("模块设置响应格式无效"), { code: "unavailable" });
  return resultOnly ? response.data : { supported: true, credentials, view: response.data };
}

// Module management routes share the authenticated owner HTTP entry.
const MODULE_ROUTES: Record<string, (module: string, body: Args) => Promise<unknown>> = {
  "GET diagnostics": async module => {
    const items = await readItems<{ moduleId: string; module: string; activeHash: string; configuredStatus: string; registration?: Registration }>(call, "modules.health", { moduleId: chrona.dependencies[module] ?? module, detail: true });
    for (const row of items) if (row.registration) row.registration = await checkedRegistration({ id: row.moduleId, name: row.module, activeHash: row.activeHash, status: row.configuredStatus }, row.registration);
    return items;
  },
  "GET overview": module => appOverview(call, module),
  "GET summary": async module => {
    const summary = await appOverview(call, module, true);
    const app = summary.app as StatusApp | undefined;
    if (app?.health?.registration) app.health.registration = await checkedRegistration(app, app.health.registration);
    return app ? { ...summary, app: reported(app) } : summary;
  },
  "GET settings": module => moduleSettings(module),
  "POST settings": (module, body) => moduleSettings(module, body),
  "POST disable": module => call("modules.disable", { moduleId: module, reason: "用户在网页操作" }, { key: crypto.randomUUID() }),
  "POST register": (module, body) => call("modules.register", { moduleId: module, hash: body.hash }, { key: crypto.randomUUID() }),
  "POST enable": module => call("modules.enable", { moduleId: module, reason: "用户在网页操作" }, { key: crypto.randomUUID() }),
  "POST remove": (moduleId, body) => {
    const parsed = z.object({ deleteData: z.boolean().default(true) }).safeParse(body);
    if (!parsed.success) throw new ModelError("invalid", "Invalid removal request");
    const { deleteData } = parsed.data;
    return call("modules.remove", { moduleId, deleteData, reason: deleteData ? "用户在网页申请删除应用及数据" : "用户在网页卸载应用并保留数据" }, { key: crypto.randomUUID() });
  },
};
async function moduleRoute({ request, path, body }: ApiContext): Promise<ApiResult> {
  const route = `${request.method} ${path[2]}`;
  if (path[0] !== "modules" || path.length !== 3 || !Object.hasOwn(MODULE_ROUTES, route)) return NO_ROUTE;
  const result = await MODULE_ROUTES[route]!(path[1]!, body);
  if (request.method === "POST") invalidate("modules", "pages", "today", "approvals", "settings");
  return result;
}
async function pageRoute({ request, path }: ApiContext): Promise<ApiResult> {
  if (request.method !== "GET" || path[0] !== "pages" || path.length !== 3) return NO_ROUTE;
  const page = await pages.get(path[1]!, path[2]!);
  if (!page) throw Object.assign(new Error("没有这个页面"), { code: "not_found" });
  return page;
}
const listPages = () => pages.list(true);
const dynamicRoutes: ApiHandler[] = [approvalRoute, secretRoute, moduleRoute, pageRoute];

async function api(request: Request, path: string[]) {
  const url = new URL(request.url), body = request.method === "POST" ? await request.json() as Args : {};
  const context: ApiContext = { request, url, path, body, route: `${request.method} /${path.join("/")}` };
  const routes: Record<string, ApiHandler> = {
    "GET /onboarding": () => readOnboarding(workspace),
    "POST /onboarding": () => saveOnboarding(workspace, body),
    "GET /onboarding/catalog": () => onboardingStore("catalog", { official: true }),
    "POST /onboarding/install": () => onboardingStore("install", z.object({ name: z.string(), commit: z.string() }).strict().parse(body)),
    "POST /onboarding/selected": () => onboardingStore("install-selected", z.object({ items: z.array(z.object({ name: z.string(), commit: z.string() }).strict()).min(1).max(20) }).strict().parse(body)),
    "GET /approvals": readApprovals,
    "GET /today": () => todayView(call, recentChat),
    "GET /today-content": () => todayView(call, recentChat, false),
    "GET /runtime": () => call("activity.runtime"),
    "GET /recent-chat": () => recentChat(),
    "GET /settings": () => getSettings(),
    "GET /config/history": () => {
      const commit = url.searchParams.get("commit");
      if (commit === "") throw Object.assign(new Error("Invalid configuration version"), { code: "invalid" });
      return call("modules.compatibility", { configHistory: true, commit: commit ?? undefined });
    },
    "POST /config/commit": async () => {
      const parsed = z.object({ message: z.string(), revision: z.string().min(1) }).strict().safeParse(body);
      if (!parsed.success) throw Object.assign(new Error("Invalid configuration commit"), { code: "invalid" });
      const result = await call("modules.switch", { configCommit: parsed.data }, { key: crypto.randomUUID() });
      invalidate("settings");
      return result;
    },
    "POST /config/restore": async () => {
      const parsed = z.object({ commit: z.string().min(1), revision: z.string().min(1) }).strict().safeParse(body);
      if (!parsed.success) throw Object.assign(new Error("Invalid configuration restore"), { code: "invalid" });
      const result = await call("modules.switch", { configRestore: parsed.data }, { key: crypto.randomUUID() });
      invalidate("modules", "pages", "settings");
      return result;
    },
    "GET /generations/current": () => call("modules.compatibility", { currentGeneration: true }),
    "POST /generations/preview": () => call("modules.compatibility", { generation: body }),
    "POST /generations/switch": () => {
      const parsed = z.object({ generation: z.record(z.string(), z.unknown()),
        planId: z.string().regex(/^[0-9a-f]{64}$/), key: z.string().uuid() }).strict().safeParse(body);
      if (!parsed.success) throw Object.assign(new Error("Invalid generation switch"), { code: "invalid" });
      const { generation, planId, key } = parsed.data;
      return call("modules.switch", { generation, planId }, { key }).then(result => {
        invalidate("modules", "pages", "settings");
        return result;
      });
    },
    "GET /kernel-update": () => call("settings.kernel-update", { action: "status" }),
    "POST /kernel-update": () => call("settings.update-source", z.object({
      source: z.string().min(1).max(1024), autoCheck: z.boolean(), autoDownload: z.boolean(), autoInstall: z.boolean(),
    }).strict().parse(body)),
    "GET /file-roots": async () => {
      const page = await pages.getActive('chat','main');
      if (!page || !matchesPageTool(page,'chat.catalog')) return [];
      const catalog = await applicationCall({moduleId:page.moduleId,tool:'catalog'}, {deferModels:true},
        {expectedTarget:{moduleId:page.moduleId,hash:page.hash}});
      return fileRoots(catalog);
    },
    "GET /providers": () => providerDashboard(applicationCall, true),
    "GET /provider-models": () => providerModels(applicationCall, z.string().min(1).parse(url.searchParams.get("id")), z.string().min(1).parse(url.searchParams.get("hash"))),
    "POST /settings": async () => {
      const result = await updateSettings(call, body);
      invalidate("settings");
      return result;
    },
    "GET /runs": readRuns,
    // v2-18: the kernel's activity trail, worded by the kernel; the page only shows it.
    "GET /activity": () => call("notify.activity", { ...(url.searchParams.get("module") ? { module: url.searchParams.get("module") } : {}), ...(url.searchParams.get("before") ? { before: url.searchParams.get("before") } : {}) }),
    "GET /modules": statusInventory,
    "GET /credentials": () => readItems(call, "secrets.list"),
    "GET /pages": () => {
      const surface = url.searchParams.get("surface");
      return surface === "modal" || surface === "inline" ? pages.list(true, surface) : listPages();
    },
    "GET /system-apps": () => systemApps(call, url.searchParams.get("module") ?? undefined),
    "GET /tools": () => readItems(call, "modules.tools", { query: url.searchParams.get("query") ?? undefined, audience: "user", detail: true }),
    "POST /call": () => moduleCall(body),
    // Authenticated owner HTTP entry only; no app tool can invoke this grant.
  };
  if (Object.hasOwn(routes, context.route)) return routes[context.route]!(context);
  for (const route of dynamicRoutes) {
    const result = await route(context);
    if (result !== NO_ROUTE) return result;
  }
  throw Object.assign(new Error(`No route ${context.route}`), { code: "not_found" });
}
async function onboardingStore(tool: "catalog" | "install" | "install-selected", args: Args) {
  const store = (await listPages()).find(page => page.module === "store" && page.id === "main" && "tools" in page && pageToolNames(page).includes(tool));
  if (!store) throw Object.assign(new Error("App Store is not available"), { code: "not_found" });
  return applicationCall(`store.${tool}`, args, { expectedTarget: { moduleId: store.moduleId } });
}
async function moduleCall(body: Args) {
  const args = (body.args ?? {}) as Args;
  // Conversations, approvals and app records have their own routes above.
  if (typeof body.target === "object" && body.target !== null && !body.page) {
    const target = z.object({ moduleId: z.string().min(1), tool: z.string().regex(/^[a-z][a-z0-9-]{1,40}$/) }).strict().parse(body.target);
    const tool = await userTool(target);
    return applicationCall(tool.target, args, { expectedTarget: { moduleId: target.moduleId } });
  }
  const target = String(body.target);
  if (!/^[a-z][a-z0-9-]{1,40}\.[a-z][a-z0-9-]{1,40}$/.test(target) || /^(approvals|modules|settings|schedules|secrets)\./.test(target)) throw Object.assign(new Error(`Unknown module tool ${target}`), { code: "not_found" });
  const started = performance.now(), startedAt = new Date().toISOString();
  if (body.page && typeof body.page === "object") {
    const ref = body.page as { module: string; id: string; revision: string };
    const pageChanged = () => Object.assign(new Error("页面或工具已变化，请重新打开页面"), { code: "page_revision_changed" });
    const page = await pages.binding(ref.module, ref.id, ref.revision).catch((error: unknown) => {
      if ((error as { code?: string }).code === "conflict") throw pageChanged();
      throw error;
    });
    const pageReadyMs = performance.now() - started;
    if (!page || !matchesPageTool(page, target)) throw pageChanged();
    try { return await pageCall(target, args, { moduleId: page.moduleId, hash: page.hash }, { started, startedAt, pageReadyMs }); }
    catch (error) {
      const failure = error as { code?: string; message?: string };
      if (failure.code === "not_found" || failure.code === "conflict" && failure.message === "Registered target identity or version changed; register again") throw pageChanged();
      throw error;
    }
  }
  if (["notify.feedback", "notify.retry", "notify.routing", "notify.settings"].includes(target)) return call(target, args);
  const tool = await userTool(target);
  return applicationCall(tool.target, args, tool.moduleId ? { expectedTarget: { moduleId: tool.moduleId } } : undefined);
}
function matchesPageTool(page: NonNullable<Awaited<ReturnType<typeof pages.binding>>>, target: string) {
  const name = target.slice(page.module.length + 1);
  return target.startsWith(`${page.module}.`) && name !== page.transfer?.tool && pageToolNames(page).includes(name);
}
async function pageCall(target: string, args: Args, expectedTarget: TargetPin,
  timing: { started: number; startedAt: string; pageReadyMs: number }) {
  try { return await applicationCall(target, args, { expectedTarget }); }
  finally {
    if (target === "chat.catalog") console.error(JSON.stringify({ component: "web", event: "catalog_timing", startedAt: timing.startedAt,
      pageReadyMs: timing.pageReadyMs, callMs: performance.now() - timing.started - timing.pageReadyMs, durationMs: performance.now() - timing.started }));
  }
}
async function userTool(target: UserTool["target"]) {
  const query = typeof target === "string" ? target : target.tool;
  const tools = await readItems(call, "modules.tools", { query, audience: "user", detail: true }) as UserTool[];
  const tool = tools.find(tool => typeof target === "string"
    ? (tool.label ?? (typeof tool.target === "string" ? tool.target : "")) === target
    : typeof tool.target === "object" && tool.target.moduleId === target.moduleId && tool.target.tool === target.tool);
  // Store is only exposed through its registered page and explicit onboarding routes.
  const label = tool?.label ?? (typeof tool?.target === "string" ? tool.target : "");
  if (!tool || label.startsWith("store.") || (typeof tool.target === "object" && !label)) {
    throw Object.assign(new Error(`Unknown user tool ${target}`), { code: "not_found" });
  }
  return tool;
}
function validPageContentRef(ref: string, module: string) {
  return ref.startsWith(`${module}/`) && !ref.split("/").some(part => !part || part === "." || part === "..") && !ref.includes("\\") && !Array.from(ref).some(char => char < " ");
}
function rasterResponse(file: { base64: string; mime: string } | null, imageHeaders: Record<string, string>) {
  if (!file) return new Response("没有这张图片", { status: 404, headers: imageHeaders });
  if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.mime)) return new Response("不支持的图片类型", { status: 403, headers: imageHeaders });
  const bytes = decodeBase64(file.base64, 8 * 1024 * 1024);
  const raster = file.mime === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : file.mime === "image/jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : file.mime === "image/gif" ? ["GIF87a", "GIF89a"].includes(bytes.subarray(0, 6).toString())
    : bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
  if (!raster) return new Response("图片内容无效", { status: 403, headers: imageHeaders });
  return new Response(bytes, { headers: { ...imageHeaders, "content-type": file.mime } });
}
/** Only the registering app's raster images may be displayed on its page. Auth is the /api/* entry's. */
async function pageContentResponse(request: Request, module: string, id: string) {
  const imageHeaders = { "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'", "cache-control": "private, no-cache" };
  try {
    const page = await pages.getActive(module, id);
    if (!page) return new Response("没有这张图片", { status: 404, headers: imageHeaders });
    const url = new URL(request.url);
    if (url.searchParams.get("revision") !== page.revision) throw Object.assign(new Error("页面版本已变化"), { code: "conflict" });
    const ref = url.searchParams.get("ref") ?? "";
    if (!page.content || !validPageContentRef(ref, page.module)) return new Response("只能读取本应用声明的图片", { status: 403, headers: imageHeaders });
    const file = await chrona.call({ moduleId: page.moduleId, tool: page.content.tool }, { ref },
      { expectedTarget: { moduleId: page.moduleId, hash: page.hash } }) as { base64: string; mime: string } | null;
    return rasterResponse(file, imageHeaders);
  } catch (error) {
    console.error(JSON.stringify({ component: "web", event: "page_content_failed", module, id, error: String(error) }));
    const { code } = error as { code?: string };
    const status = code === "conflict" ? 409 : code === "not_found" ? 404 : 502;
    return new Response(status === 409 ? "页面已失效，请恢复应用或重新登记页面" : status === 404 ? "没有这张图片" : "页面状态读取失败，请稍后核对", { status, headers: imageHeaders });
  }
}
function apiError(error: unknown) {
  console.error(JSON.stringify({ component: "web", event: "api_failed", error: String(error) }));
  const { code = "failed", message = "failed" } = error as { code?: string; message?: string };
  return Response.json({ code, message }, { status: STATUS[code] ?? 502 });
}
async function pageSourceResponse(request: Request, module: string, id: string, asset: string, revision?: string) {
  try {
    const page = await pages.getActive(module, id);
    if (!page) throw Object.assign(new Error("页面不存在"), { code: "not_found" });
    if ((revision ?? new URL(request.url).searchParams.get("revision")) !== page.revision) throw Object.assign(new Error("页面版本已变化"), { code: "conflict" });
    const { javascript, css, vendorCss, vendorJavascript } = page.resources;
    if (asset === "style") {
      const stylesheet = (await Promise.all([vendorCss, css].flatMap(hash => hash ? [pages.readResource(hash)] : []))).join("\n");
      const body = stylesheet ? `@layer module-custom { @scope ([data-chrona-app=${JSON.stringify(page.module)}][data-chrona-revision=${JSON.stringify(page.revision)}]) {\n${stylesheet}\n} }` : "";
      return pageAsset(body, "text/css");
    }
    const hash = asset === "source" ? javascript : vendorJavascript?.[asset];
    if (!hash) throw Object.assign(new Error("页面资源不存在"), { code: "not_found" });
    const body = await pages.readResource(hash);
    return pageAsset(vendorJavascript ? shareVendorImports(body, vendorJavascript) : body, "text/javascript");
  } catch (error) { return apiError(error); }
}
function pageAsset(body: string, media: string) {
  return new Response(body, { headers: {
    "content-type": `${media}; charset=utf-8`, "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff",
  } });
}
async function sharedVendor(bundle: string, name: string) {
  try {
    const resource = await pages.vendor(bundle, name);
    if (!resource) throw Object.assign(new Error("页面资源不存在"), { code: "not_found" });
    return pageAsset(shareVendorImports(resource.javascript, resource.vendors), "text/javascript");
  } catch (error) { return apiError(error); }
}
async function fileTransferResponse(request: Request, module: string, id: string) {
  try {
    const revision = new URL(request.url).searchParams.get("revision");
    const page = revision && await pages.binding(module, id, revision);
    if (!page) throw Object.assign(new Error("页面版本已变化"), { code: "page_revision_changed" });
    const tool = page.transfer?.tool;
    if (!tool) throw Object.assign(new Error("页面没有文件通道"), { code: "not_found" });
    return await transferPageFile(request, page.module, args => chrona.call({ moduleId: page.moduleId, tool }, args,
      { expectedTarget: { moduleId: page.moduleId, hash: page.hash } }));
  } catch (error) { return apiError(error); }
}
function resourceResponse(request: Request, path: string[]) {
  const parts = path.join("/");
  if (parts === "events") return events();
  if (path.length === 3 && path[0] === "page-vendors" && /^[a-f0-9]{64}$/.test(path[1]!) && vendorJavascriptFile.test(path[2]!)) {
    return sharedVendor(path[1]!, path[2]!);
  }

  if (path.length === 4 && path[0] === "pages") {
    if (path[3] === "source" || path[3] === "style") return pageSourceResponse(request, path[1]!, path[2]!, path[3]);
    if (path[3] === "content") return pageContentResponse(request, path[1]!, path[2]!);
  }
  if (path.length === 5 && path[0] === "pages" && (path[4] === "source" || vendorJavascriptFile.test(path[4]!))) {
    return pageSourceResponse(request, path[1]!, path[2]!, path[4]!, path[3]!);
  }
}
async function apiResponse(request: Request, path: string[]) {
  if (path.length === 4 && path[0] === "pages" && path[3] === "file" && (request.method === "GET" || request.method === "POST")) {
    return fileTransferResponse(request, path[1]!, path[2]!);
  }
  if (request.method === "GET") {
    const resource = resourceResponse(request, path);
    if (resource) return resource;
  }
  try {

    const result = await api(request, path);
    return result instanceof Response ? result : Response.json(result ?? null);
  }
  catch (error) { return apiError(error); }
}
const serveStatic = webAssets(chrona.paths.module, process.env.CHRONA_PREVIOUS_CHUNKS ? JSON.parse(process.env.CHRONA_PREVIOUS_CHUNKS) : undefined);
async function filePreviewPage() {
  const workspace = (await pages.list(true, 'inline', 'files.workspace')).find(page => page.module === 'files' && page.id === 'workspace');
  if (workspace) return workspace;
  const slot = "chat.file-preview";
  return resolveModalSlot(await pages.list(true, "modal", slot), slot);
}
async function serve(request: Request) {
  const path = new URL(request.url).pathname;
  if (path === "/api/web/file-preview" && request.method === "POST") {
    try {
      if (!await filePreviewPage()) return Response.json({ code: "unavailable" }, { status: 503 });
      return await filePreview.open(request);
    } catch (error) { return error instanceof z.ZodError || error instanceof SyntaxError ? Response.json({ code: "invalid" }, { status: 400 }) : apiError(error); }
  }
  const preview = /^\/api\/web\/file-preview\/([0-9a-f-]{36})$/.exec(path);
  if (preview && request.method === "GET") {
    try {
      if (!await filePreviewPage()) return Response.json({ code: "unavailable" }, { status: 503 });
      return await filePreview.content(request, preview[1]!);
    } catch (error) { return apiError(error); }
  }
  if (path.startsWith("/api/web/")) return apiResponse(request, path.slice("/api/web/".length).split("/").filter(Boolean).map(decodeURIComponent));
  return serveStatic(request);
}

async function bootstrap() {
  async function prefetch<T>(key: string, read: () => Promise<T>) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([read(), new Promise<undefined>(resolve => {
        timer = setTimeout(() => resolve(undefined), 1200);
      })]);
    }
    catch (error) {
      console.error(JSON.stringify({ component: "web", event: "bootstrap_prefetch_failed", key, error: String(error) }));
      return undefined;
    } finally { clearTimeout(timer); }
  }
  const inventory = Promise.resolve().then(listPages);
  const recent = prefetch("recentChat", () => recentChat(inventory));
  const [modules, pages, today, runs, runtime, chat] = await Promise.all([
    prefetch("modules", statusInventory),
    prefetch("pages", () => inventory),
    prefetch("today", () => todayView(call, async () => (await recent) ?? [], false)),
    prefetch("runs", readRuns),
    prefetch("runtime", () => call("activity.runtime")),
    recent,
  ]);
  return { modules, pages, today, runs, runtime, recentChat: chat };
}

const webHttp = await createWebHttp({ dataDir: chrona.paths.data, ...await readWebHostConfiguration(chrona.paths.data), serve, bootstrap });
onDisconnect(webHttp.closeRemote);
chrona.serve(webHttp.handle, { idleTimeout: 30 });
