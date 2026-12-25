import { checkSystemPages, checkHealthRendering } from "./test-system-pages";
import { strict as assert } from "node:assert";
import { systemCall } from "./src/system/adapter";
import { checkRasterContent } from "./test-content";
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 255]);
// @ts-expect-error Chrona supplies the test kernel at run time.
import { startModule, paths } from "chrona/testing";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
await writeFile(join(paths.data, "web-host.json"), JSON.stringify({ apiKey: "web-test-key" }));
const logFile = join(paths.data, "web-test-diagnostics.jsonl");
const launch = join(paths.data, "web-test-entry.ts");
await writeFile(launch, `import { appendFileSync } from "node:fs";
const error = console.error;
console.error = (...values) => {
  error(...values);
  if (typeof values[0] === "string" && /"event":"(?:bootstrap_prefetch_failed|api_failed)"/.test(values[0])) {
    appendFileSync(${JSON.stringify(logFile)}, values[0] + "\\n");
  }
};
await import(${JSON.stringify(join(paths.module, "web-entry.ts"))});
`);

type Args = Record<string, unknown>;
const calls: [string, Args][] = [];
const previewRef = crypto.randomUUID();
let previewReply: () => Response = () => Response.json({ code: "not_found" }, { status: 404 });
let previewSupported = true;
const previewServer = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: request =>
  new URL(request.url).pathname === `/${previewRef}` ? previewReply() : new Response(null, { status: 404 }),
});
const stub = (target: string, answer: (args: Args, options: { key?: string }) => unknown) => [target, (args: Args, options: { key?: string }) => { calls.push([target, args]); return answer(args, options); }] as const;
let inventoryFailure = false;
let chatReadFailure = false;
let approvalReadFailure = false;
let approvalDecisionFailure = false;
let todaySourceFailure: string | undefined;
let bootstrapSourceFailure: "runs" | "runtime" | undefined;
let runtimeGate: Promise<void> | undefined;
const todayReminder = { label: null, text: "Prepare report", nextAt: "2026-10-28T04:00:00Z" };
const todayNotice = { id: "notice-one", title: "Report received", status: "sent", format: "plain" };
let approvals: Args[] = [];
const inventory = [
  { id: "m-files", name: "files" }, { id: "m-p", name: "planning" }, { id: "m-chat", name: "chat" },
  { id: "notify", name: "notify" }, { id: "remind", name: "remind" },
].map(app => ({ ...app, status: "active", activeHash: "h", health: { module: app.name, moduleId: app.id, open: false, incident: null, contractFailureCount: 0, nextAction: null, truncated: false } }));
let filesDescription = "Files tool description";
let activityFailure = false, diagnosticsFailure = false, planningChanged = false;
let settingsVisibility = ["owner"], settingsResponse: unknown;
let declaredSettings: Args | null = null;
let credentialsUnavailable = false;
const settingsView = { version: 1, sections: [{ id: "fixture", title: "Settings", fields: [{ kind: "string", key: "label", label: "Label" }] }], values: { label: "Configured" } };
const settingsCredentials = [{ name: "files_fixture", configured: true }];
const credentialMetadata = [
  { name: "okx_demo", configured: false, updatedAt: null, modules: ["okx-ai-trader"] },
  { ...settingsCredentials[0], updatedAt: "2026-11-01T00:00:00Z", modules: ["files"] },
];
const authorizationLink = { url: "https://accounts.example/auth", redirectUri: "https://chrona.example/oauth/callback", expiresAt: "2026-11-02T04:00:00Z" };
const module = await startModule(launch, { stubs: Object.fromEntries([
  stub("agent.providers", args => ({ items: previewSupported ? [{ id: args.id, inspections: [{ query: "preview", version: 1, scope: "provider" }] }] : [], nextCursor: null })),
  stub("agent.inspect", () => {
    if (!previewSupported) throw new Error("Provider does not support this inspection query");
    return { data: { port: previewServer.port, ref: previewRef } };
  }),
  stub("activity.runtime", async () => {
    await runtimeGate;
    if (bootstrapSourceFailure === "runtime") throw new Error("Fixture runtime unavailable");
    return { at: "2026-10-27T04:00:00Z", provider: { name: "fixture", available: false, sandboxed: false, lastError: null }, moduleSandbox: false, queuedRuns: 0, runningRuns: 0, failedRunsToday: 0, dueSchedules: 0, lastTickAt: null };
  }),
  stub("activity.runs", () => {
    if (bootstrapSourceFailure === "runs") throw new Error("Fixture runs unavailable");
    return { items: [], nextCursor: null };
  }),
  stub("approvals.list", () => {
    if (approvalReadFailure) throw new Error("Fixture approvals unavailable");
    return { items: approvals, nextCursor: null };
  }),
  stub("notify.list", args => {
    if (args.failedOnly && (!todaySourceFailure || todaySourceFailure === "remind")) return { items: [{ id: "old", title: "Delivery", status: "uncertain" }] };
    if (todaySourceFailure === "notify") throw new Error("Fixture Notify unavailable");
    return { items: todaySourceFailure === "empty" ? [] : [todayNotice] };
  }),
  stub("notify.counts", () => ({ queued: 0, failed: 0 })),
  stub("remind.list", () => {
    if (todaySourceFailure === "remind") throw new Error("Fixture Remind unavailable");
    return { reminders: todaySourceFailure === "empty" ? [] : [todayReminder] };
  }),
  stub("approvals.resolve", args => {
    if (approvalDecisionFailure) throw new Error("Fixture decision rejected");
    return { id: args.approval };
  }),
  stub("modules.compatibility", args => args.configHistory ? { config: { revision: "worktree" } } : ({ blockers: [], warnings: [], generation: args.settingsModuleId ? declaredSettings : { planId: "a".repeat(64) } })),
  stub("modules.switch", (args, options) => args.configCommit || args.configRestore ? { commit: "saved" } : ({ status: "awaiting-verification", key: options.key })),
  stub("modules.disable", () => ({ status: "paused" })),
  stub("modules.register", () => ({ requested: true })),
  stub("modules.enable", () => ({ status: "active" })),
  stub("modules.remove", args => args.deleteData ? { status: "pending_approval", approvalId: "remove-1" } : { status: "done" }),
  stub("modules.health", args => {
    if (diagnosticsFailure) throw new Error("Fixture diagnostics unavailable");
    if (args.moduleId === "nonexistent") throw new Error("Application not found");
    return { items: [{ moduleId: args.moduleId, incidents: [] }], nextCursor: null };
  }),
  stub("notify.activity", args => {
    if (activityFailure) throw new Error("Fixture activity unavailable");
    const before = "2026-10-27T04:42:00.000Z";
    return { items: args.before === before ? [] : [{ id: "x", at: before, kind: "module_activate", module: "web", text: "web 已切换到版本 5caef53c" }],
      before: args.before === before ? null : before };
  }),
  stub("modules.tools", args => {
    if (args.query === "install" || args.query === "store.install") return { items: [
      { label: "store.install", target: { moduleId: "store-id", tool: "install" } },
    ] };
    if (JSON.stringify(args.target) === JSON.stringify({ moduleId: "m-files", tool: "settings" })) {
      return { admission: { visibility: settingsVisibility }, inputSchema: { properties: { action: { type: "string" } } }, source: { hash: "h" } };
    }
    const tools = [
      ...[{ target: "files.list", visibility: ["owner"], description: "List", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: [] }, idempotent: true },
        { target: "files.file-transfer", visibility: ["modules"], agentCallable: false, description: "File transfer", inputSchema: { type: "object", properties: { action: { type: "string" }, ref: { type: "string" } }, required: ["action", "ref"] }, idempotent: false },
        { target: "files.read-image", visibility: ["owner"], description: "Read image", inputSchema: { type: "object", properties: { ref: { type: "string" } }, required: ["ref"] }, idempotent: true },
        { target: "files.delete", visibility: ["owner"], description: "Delete", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] }, idempotent: false }]
        .map(tool => ({ ...tool, moduleId: "m-files", hash: "h", inputSchema: { ...tool.inputSchema, description: filesDescription } })),
      { target: "chat.list", visibility: ["owner"], moduleId: "m-chat", hash: "h", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: [] }, idempotent: true },
      { target: { moduleId: "m-p", tool: "get" }, label: "planning.get", visibility: ["owner"], moduleId: "m-p", hash: "h", inputSchema: { type: "object", properties: {}, required: [] }, idempotent: true },
      { target: "modules.list", inputSchema: { type: "object", properties: {} } },
      ...["notify.list", "notify.counts", "notify.settings", "notify.activity", "pi.settings"].map(target => ({ target, moduleId: target.split(".")[0] })),
      ...(args.audience === "user" ? [] : [{ target: "agent.run", moduleId: "agent" }]),
    ];
    // Search may return a related contract; forwarding must still require the exact target.
    if (args.query === "planning.missing") return { items: tools.filter(tool => "label" in tool && tool.label === "planning.get"), nextCursor: null };
    return { items: tools.filter(tool => !args.query || (typeof tool.target === "string" ? tool.target : `${tool.label} ${tool.target.tool}`).includes(String(args.query))), nextCursor: null };
  }),
  stub("modules.list", () => {
    if (inventoryFailure) throw new Error("Fixture module inventory unavailable");
    return { items: inventory, nextCursor: null };
  }),
  stub("planning.get", args => {
    if (planningChanged) throw new Error("Tool owner changed after discovery");
    return { plan: 1, ...(Object.keys(args).length ? { args } : {}) };
  }),
  stub("chat.list", () => {
    if (chatReadFailure) throw new Error("Fixture conversation journal unavailable");
    return { json: JSON.stringify({ items: [
      { id: "oldest", title: "Oldest", updatedAt: "2026-01-01" },
      { id: "archived", title: "Archived", updatedAt: "2026-01-07", archived: true },
      { id: "recent", title: "Recent", updatedAt: "2026-01-06", runState: "waiting" },
      ...[2, 4, 3, 5].map(day => ({ id: `chat-${day}`, title: `Chat ${day}`, updatedAt: `2026-01-0${day}` })),
    ] }) };
  }),

  stub("activity.usage", () => ({ items: [], nextCursor: null })), stub("settings.get", () => ({ timezone: "UTC", runTimeoutMinutes: null, moduleModel: null, wake: { minIntervalMs: 60000 } })), stub("notify.settings", () => ({ settings: {} })),
  stub("secrets.list", () => {
    if (credentialsUnavailable) throw new Error("Fixture credential inventory unavailable");
    return { items: credentialMetadata, nextCursor: null };
  }),
  stub("secrets.set", args => ({ name: args.name, configured: true })),
  stub("secrets.remove", args => ({ name: args.name, configured: false })),
  stub("secrets.authorize", args => {
    if (args.account === "missing") throw new Error("Fixture OAuth account unavailable");
    return authorizationLink;
  }),
  stub("pi.settings", () => ({ config: null, ready: false })),
  stub("notify.feedback", args => ({ feedback: args.feedback })),
  stub("files.settings", args => {
    if (settingsResponse !== undefined) return settingsResponse;
    return ["validate", "item-action"].includes(String(args.action)) ? { ok: true, message: "Accepted" } : settingsView;
  }),
  stub("files.read-image", args => {
    if (args.ref === "files/missing.png") return null;
    if (args.ref === "files/bad.png") return { base64: "<script>", mime: "image/png" };
    if (args.ref === "files/pretend.png") return { base64: Buffer.from("not an image").toString("base64"), mime: "image/png" };
    if (args.ref === "files/large.png") return { base64: "A".repeat(12 * 1024 * 1024), mime: "image/png" };
    return { base64: png.toString("base64"), mime: args.ref === "files/no.svg" ? "image/svg+xml" : "image/png", size: png.length, sha256: "fixture" };
  }),
]) });
async function get(path: string, init: RequestInit = {}) {
  for (let attempt = 0; ; attempt++) {
    try { return await module.fetch(path, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers)), authorization: "Bearer web-test-key" } }); }
    catch (error) { if (attempt > 50) throw error; await new Promise(resolve => setTimeout(resolve, 100)); }
  }
}
const post = async (path: string, body: unknown) => get(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

try {
  await checkSystemPages();
  for (const path of ["/", "/today", "/apps/a1?path=README.md", "/chat"]) {
    const page = await get(path);
    assert.equal(page.headers.get("content-type"), "text/html; charset=utf-8");
    const html = await page.text();
    assert.match(html, /<script src="\/runtime\/main.js" type="module">/);
    assert.match(html, /<script type="importmap">/);
    assert.match(html, /"@chrona\/web-ui":"\/runtime\/web-ui\.js"/);
    assert.match(page.headers.get("content-security-policy")!, /default-src 'self'/);
  }
  const script = await get("/runtime/main.js");
  assert.equal(script.headers.get("content-type"), "text/javascript; charset=utf-8");
  const source = await script.text();
  assert.match(source, /\/api\/web/);
  await checkHealthRendering();
  assert.equal((await get("/style.css")).headers.get("content-type"), "text/css; charset=utf-8");
  for (const [path, mime] of [["/today", "text/html"], ["/style.css", "text/css"], ["/runtime/main.js", "text/javascript"]]) {
    const head = await get(path!, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get("content-type"), `${mime}; charset=utf-8`);
    assert.match(head.headers.get("content-security-policy")!, /default-src 'self'/);
    assert.equal(await head.text(), "");
  }
  assert.equal((await get("/runtime/chunk-NotARealChunk123.js")).status, 404);
  // Pages apps register are drawn by pages.js, built from src/pages.tsx.
  const pagesScript = await get("/runtime/web-ui.js");
  assert.equal(pagesScript.headers.get("content-type"), "text/javascript; charset=utf-8");
  assert.match(await pagesScript.text(), /defineChronaPage/);
  // Static pages make no calls.
  assert.equal(calls.length, 0);

  const authPath = "/api/web/auth/status", bootstrapPath = "/api/web/bootstrap";
  const anonymousStatus = await (await module.fetch(authPath)).json();
  assert.deepEqual(anonymousStatus, { passwordSet: false, authenticated: false, canSetup: false });
  const anonymous = await module.fetch(bootstrapPath);
  assert.equal(anonymous.headers.get("cache-control"), "no-store");
  assert.deepEqual(await anonymous.json(), { authenticated: false, authStatus: anonymousStatus });
  assert.equal((await get(bootstrapPath, { headers: { origin: "https://unrelated.example" } })).status, 403);
  assert.equal(calls.length, 0);
  const setup = await post("/api/web/auth/setup", { password: "synthetic-bootstrap-password" });
  assert.equal(setup.status, 200, await setup.text());
  const cookie = setup.headers.get("set-cookie")!.split(";", 1)[0]!;
  const browser = (path: string) => module.fetch(path, { headers: { cookie } });
  async function checkFileAuthorization(requests: { path: string; method: string; body?: string }[]) {
    const before = module.calls.length;
    for (const { path, method, body } of requests) {
      assert.equal((await module.fetch(path, { method, body })).status, 401, `${method} ${path}`);
      assert.equal((await module.fetch(path, { method, body, headers: { cookie, origin: "https://unrelated.example" } })).status, 403, `${method} ${path}`);
    }
    assert.equal(module.calls.length, before);
  }
  const authenticated = await (await browser(bootstrapPath)).json();
  assert.deepEqual(authenticated.authStatus, { authenticated: true, canSetup: false, passwordSet: true });
  assert.equal(authenticated.authenticated, true);
  assert.deepEqual(authenticated.modules, inventory);
  assert.deepEqual(authenticated.pages, []);
  assert.deepEqual(authenticated.today.approvals, []);
  assert.deepEqual(authenticated.runs, []);
  assert.equal(authenticated.runtime.provider.available, false);
  assert.deepEqual(authenticated.recentChat, []);
  const delayed = Promise.withResolvers<void>();
  runtimeGate = delayed.promise;
  try {
    const partial = await (await browser(bootstrapPath)).json();
    assert.equal(partial.authenticated, true);
    assert.equal(Object.hasOwn(partial, "runtime"), false);
    assert.deepEqual(partial.today.approvals, []);
  } finally { runtimeGate = undefined; delayed.resolve(); }
  const signInStatus = await (await module.fetch(authPath)).json();
  assert.deepEqual(signInStatus, { authenticated: false, canSetup: false, passwordSet: true });
  assert.deepEqual(await (await module.fetch(bootstrapPath)).json(), { authenticated: false, authStatus: signInStatus });
  for (const source of ["runs", "runtime"] as const) {
    bootstrapSourceFailure = source;
    const response = await browser(bootstrapPath);
    assert.equal(response.status, 200);
    const partial = await response.json();
    assert.equal(partial.authenticated, true);
    assert.equal(Object.hasOwn(partial, source), false);
    assert.deepEqual(partial.today.approvals, []);
    const failed = await browser(`/api/web/${source}`);
    assert.equal(failed.ok, false);
    assert.match(await failed.text(), new RegExp(`Fixture ${source} unavailable`));
    bootstrapSourceFailure = undefined;
    assert.equal((await browser(`/api/web/${source}`)).status, 200);
  }
  approvalReadFailure = true;
  const withoutToday = await (await browser(bootstrapPath)).json();
  assert.equal(Object.hasOwn(withoutToday, "today"), false);
  assert.equal(withoutToday.runtime.provider.available, false);
  approvalReadFailure = false;
  assert.equal((await browser("/api/web/today")).status, 200);

  // The data API answers from routed calls.
  assert.deepEqual((await (await get("/api/web/today")).json()).approvals, []);
  const beforeContent = calls.length;
  const content = await (await get("/api/web/today-content")).json();
  assert.deepEqual(content.approvals, []); assert.equal(content.health, undefined);
  assert.equal(calls.slice(beforeContent).some(([target]) => target === "activity.runtime" || target === "notify.counts"), false);
  assert.equal((await (await get("/api/web/runtime")).json()).provider.available, false);
  assert.deepEqual(await (await post("/api/web/modules/a1/register", { hash: "v1" })).json(), { requested: true });
  assert.deepEqual(calls.at(-1), ["modules.register", { moduleId: "a1", hash: "v1" }]);
  assert.deepEqual(await (await get("/api/web/modules/a1/diagnostics")).json(), [{ moduleId: "a1", incidents: [] }]);
  assert.deepEqual(calls.at(-1), ["modules.health", { moduleId: "a1", detail: true }]);
  assert.deepEqual(await (await get("/api/web/modules")).json(), inventory);
  assert.deepEqual(calls.at(-1), ["modules.list", { detail: true }]);
  assert.deepEqual(await (await get("/api/web/runs")).json(), []);
  assert.deepEqual(calls.at(-1), ["activity.runs", {}]);
  const activity = await (await get("/api/web/activity?module=web&before=2026-10-27T05:00:00.000Z")).json();
  assert.equal(activity.items[0].text, "web 已切换到版本 5caef53c");
  assert.deepEqual(calls.at(-1), ["notify.activity", { module: "web", before: "2026-10-27T05:00:00.000Z" }]);
  assert.deepEqual(await (await get(`/api/web/activity?module=web&before=${encodeURIComponent(activity.before)}`)).json(), { items: [], before: null });
  assert.deepEqual(calls.at(-1), ["notify.activity", { module: "web", before: activity.before }]);
  const unknownDiagnostics = await get("/api/web/modules/nonexistent/diagnostics");
  assert.equal(unknownDiagnostics.ok, false);
  assert.match(await unknownDiagnostics.text(), /Application not found/);
  assert.deepEqual(calls.at(-1), ["modules.health", { moduleId: "nonexistent", detail: true }]);
  inventoryFailure = diagnosticsFailure = activityFailure = true;
  for (const [path, reason] of [["/modules", "module inventory"], ["/modules/a1/diagnostics", "diagnostics"], ["/activity", "activity"]]) {
    const failure = await get(`/api/web${path}`);
    assert.equal(failure.ok, false);
    assert.match(await failure.text(), new RegExp(`Fixture ${reason} unavailable`));
  }
  inventoryFailure = diagnosticsFailure = activityFailure = false;
  assert.equal((await (await get("/api/web/system-apps?module=modules")).json()).name, "modules");
  assert.deepEqual(calls.at(-1), ["modules.tools", { detail: true }]);
  const overview = await (await get("/api/web/modules/m-files/overview")).json();
  assert.equal(overview.kind, "app"); assert.equal(overview.app.name, "files"); assert.ok(overview.tools.some((tool: Args) => tool.target === "files.list"));
  assert.equal((await get("/api/web/modules/missing/overview")).status, 404);
  const lifecycleCalls: unknown[] = [];
  const lifecycle = systemCall({ web: async (...args) => { lifecycleCalls.push(args); return {}; }, tool: async () => ({}), login: async () => {} });
  for (const operation of ["disable", "enable", "remove"]) {
    const body = operation === "remove" ? { deleteData: false } : {};
    const result = await post(`/api/web/modules/example/${operation}`, { ...body, reason: "untrusted replacement" });
    assert.equal(result.status, 200);
    assert.deepEqual(calls.at(-1), [`modules.${operation}`, { moduleId: "example", ...(operation === "remove" ? { deleteData: false, reason: "用户在网页卸载应用并保留数据" } : { reason: "用户在网页操作" }) }]);
    await lifecycle(`$web.module-${operation}`, { id: "app/name", ...body });
    assert.deepEqual(lifecycleCalls.at(-1), [`/modules/app%2Fname/${operation}`, { method: "POST", body }]);
    assert.equal((await get(`/api/web/modules/example/${operation}`)).status, 404);
  }
  await lifecycle("$web.module-remove", { id: "example", deleteData: true });
  assert.deepEqual(lifecycleCalls.at(-1), ["/modules/example/remove", { method: "POST", body: { deleteData: true } }]);
  for (const body of [{ deleteData: true }, {}]) {
    const removal = await post("/api/web/modules/example/remove", body);
    assert.deepEqual(await removal.json(), { status: "pending_approval", approvalId: "remove-1" });
    assert.deepEqual(calls.at(-1), ["modules.remove", { moduleId: "example", deleteData: true, reason: "用户在网页申请删除应用及数据" }]);
  }
  assert.equal((await post("/api/web/modules/example/remove", { deleteData: "true" })).status, 400);
  // WEB-076: owner routes carry the reviewed source and use the explicit request identity.
  const generation = { sources: { "chrona.config.ts": "export const systemConfig = {modules:{}}" } };
  assert.equal((await get("/api/web/generations/current")).status, 200);
  assert.deepEqual(calls.at(-1), ["modules.compatibility", { currentGeneration: true }]);
  const reviewed = await (await post("/api/web/generations/preview", generation)).json() as { generation: { planId: string } };
  assert.deepEqual(calls.at(-1), ["modules.compatibility", { generation }]);
  const key = crypto.randomUUID(), planId = reviewed.generation.planId;
  assert.equal((await post("/api/web/generations/switch", { generation, key })).status, 400);
  assert.deepEqual(await (await post("/api/web/generations/switch", { generation, key, planId })).json(), { status: "awaiting-verification", key });
  assert.deepEqual(calls.at(-1), ["modules.switch", { generation, planId }]);
  for (const commit of [undefined, "old"]) {
    const path = "/api/web/config/history" + (commit ? "?commit=" + commit : "");
    assert.deepEqual(await (await get(path)).json(), { config: { revision: "worktree" } });
    assert.deepEqual(calls.at(-1), ["modules.compatibility", { configHistory: true, ...(commit && { commit }) }]);
  }
  for (const [op, field, input] of [["commit", "configCommit", { message: "", revision: "worktree" }],
    ["restore", "configRestore", { commit: "old", revision: "reviewed" }]] as const) {
    const path = "/api/web/config/" + op;
    assert.deepEqual(await (await post(path, input)).json(), { commit: "saved" });
    assert.deepEqual(calls.at(-1), ["modules.switch", { [field]: input }]);
    const writes = calls.length;
    assert.equal((await post(path, { ...input, revision: undefined })).status, 400);
    assert.equal((await post(path, { ...input, generation })).status, 400);
    assert.equal(calls.length, writes);
  }
  const settingsPath = "/api/web/modules/m-files/settings";
  const expectedSettings = { supported: true, credentials: settingsCredentials, view: settingsView };
  assert.deepEqual(await (await get(settingsPath)).json(), expectedSettings);
  const settingsActions = [
    { action: "write", values: { label: "Changed" } },
    { action: "upsert-item", collection: "items", item: { id: "a" } },
    { action: "delete-item", collection: "items", itemKey: "a" },
    { action: "validate", input: { action: "write", values: { label: "Changed" } } },
    { action: "item-action", collection: "items", itemKey: "a", actionId: "check" },
  ];
  for (const action of settingsActions) {
    const response = await post(settingsPath, action);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), ["validate", "item-action"].includes(action.action) ? { ok: true, message: "Accepted" } : expectedSettings);
    assert.deepEqual(calls.at(-1), ["files.settings", action]);
  }
  const settingsCalls = () => module.calls.filter((call: { method: string; params: Args }) => call.method === "call" && targetName(call.params.target) === "files.settings");
  assert.deepEqual(settingsCalls().map((call: { params: Args }) => call.params.expectedTarget), Array(6).fill({ moduleId: "m-files", hash: "h" }));
  settingsResponse = { version: 2 };
  assert.equal((await get(settingsPath)).status, 503);
  assert.equal((await post(settingsPath, settingsActions[3])).status, 503);
  settingsResponse = undefined;
  const beforeDeniedSettings = settingsCalls().length;
  settingsVisibility = ["owner", "user"];
  assert.deepEqual(await (await get(settingsPath)).json(), { supported: false, credentials: settingsCredentials });
  assert.equal((await post(settingsPath, settingsActions[0])).status, 404);
  assert.equal((await post(settingsPath, { action: "item-action", collection: "items" })).status, 400);
  assert.equal(settingsCalls().length, beforeDeniedSettings);
  // WEB-021: a static declaration needs no running settings handler.
  const sourceBase = { baseline: "b".repeat(64), revision: "c".repeat(64) };
  declaredSettings = { base: sourceBase, managed: true, hash: "h", values: { label: "A", command: "" }, schema: {
    label: { type: "string", description: "Label", apply: "next-task" }, command: { type: "string", description: "Command", apply: "restart" },
  } };
  const declared = await (await get(settingsPath)).json();
  assert.deepEqual(declared.base, sourceBase);
  assert.equal(declared.view.sections[0].fields[1].immutableOnEdit, true);
  const changed = { action: "write", values: { label: "B", command: "" }, base: sourceBase };
  assert.equal((await post(settingsPath, { ...changed, base: { ...sourceBase, revision: "old" } })).status, 409);
  assert.equal((await post(settingsPath, changed)).status, 200);
  assert.deepEqual(calls.at(-1), ["modules.switch", { generation: { ...sourceBase, change: { name: "files", settings: { label: "B" } } }, planId }]);
  assert.equal(settingsCalls().length, beforeDeniedSettings);
  // WEB-083: derived values and their sources are read-only.
  declaredSettings.origins = { label: { kind: "expression", expression: "shared", path: "modules/files.ts" } };
  const protectedView = await (await get(settingsPath)).json();
  assert.equal(protectedView.view.sections[0].fields[0].immutableOnEdit, true);
  assert.equal((await post(settingsPath, changed)).status, 403);
  assert.deepEqual(protectedView.view.origins, declaredSettings.origins);
  for (const expression of ["other", null]) {
    assert.equal((await post(settingsPath, { action: "expression", field: "label", expression, base: sourceBase })).status, 400);
    assert.equal((await post("/api/web/settings", { action: "expression", field: "timezone", expression, base: sourceBase })).status, 400);
  }
  declaredSettings = { base: sourceBase, managed: true, hash: "h", values: { rules: [] }, schema: {
    rules: { type: "collection", description: "Rules", apply: "reload", itemKey: "id", fields: {
      id: { type: "string" }, amount: { type: "number", min: 0 }, mode: { type: "string", choices: ["low", "high"] }, active: { type: "boolean" },
    } },
  } };
  const generated = await (await get(settingsPath)).json();
  assert.deepEqual(generated.view.sections[0].fields[0].fields.map((field: Args) => field.kind), ["string", "number", "select", "boolean"]);
  const rule = { id: "one", amount: 0, mode: "low", active: false };
  const addRule = { action: "upsert-item", base: sourceBase, collection: "rules", item: rule };
  assert.equal((await post(settingsPath, addRule)).status, 200);
  assert.deepEqual(calls.at(-1), ["modules.switch", { generation: { ...sourceBase, change: { name: "files", settings: { rules: [rule] } } }, planId }]);
  declaredSettings.values = { rules: [rule] };
  declaredSettings.origins = { rules: { kind: "literal", path: "modules/files.ts", rows: { one: { amount: { kind: "expression", path: "modules/files.ts" } } } } };
  assert.deepEqual((await (await get(settingsPath)).json()).view.origins, declaredSettings.origins);
  assert.equal((await post(settingsPath, { ...addRule, item: { ...rule, amount: 2 } })).status, 403);
  assert.equal((await post(settingsPath, { action: "delete-item", base: sourceBase, collection: "rules", itemKey: "one" })).status, 403);
  const updated = { ...rule, active: true };
  assert.equal((await post(settingsPath, { ...addRule, item: updated })).status, 200);
  assert.deepEqual(calls.at(-1), ["modules.switch", { generation: { ...sourceBase, change: { name: "files", settings: { rules: [updated] } } }, planId }]);
  declaredSettings.settingsTool = true;
  assert.equal((await post(settingsPath, addRule)).status, 403);
  declaredSettings.settingsTool = false;
  declaredSettings.origins = { rules: { kind: "inherited", path: "modules/files.ts" } };
  assert.equal((await post(settingsPath, addRule)).status, 403);
  // WEB-084: a list is a single setting, including when explicitly cleared.
  declaredSettings = { base: sourceBase, managed: true, hash: "h", values: { channelTools: ["files.read"] }, schema: {
    channelTools: { type: "strings", description: "Tools", apply: "next-task" },
  } };
  const toolsWrite = { action: "write", base: sourceBase, values: { channelTools: [] } };
  assert.equal((await post(settingsPath, { ...toolsWrite, values: { channelTools: "files.read" } })).status, 400);
  assert.equal((await post(settingsPath, toolsWrite)).status, 200);
  assert.deepEqual(calls.at(-1), ["modules.switch", { generation: { ...sourceBase, change: { name: "files", settings: { channelTools: [] } } }, planId }]);
  // CONFIG-001: only static rows returned by the application reach the managed edit.
  settingsVisibility = ["owner"];
  declaredSettings = { base: sourceBase, managed: true, hash: "h", values: { items: [] }, schema: {
    items: { type: "collection", description: "Items", apply: "reload", itemKey: "id", fields: { id: { type: "string" }, keywords: { type: "strings" } } },
  } };
  const add = { action: "upsert-item", collection: "items", item: { id: "a", keywords: ["hello, world"] } };
  assert.equal((await post(settingsPath, { action: "validate", base: sourceBase, input: { ...add, item: { id: "a", keywords: [1] } } })).status, 400);
  assert.equal((await post(settingsPath, add)).status, 409);
  assert.equal((await post(settingsPath, { action: "write", values: { items: [] }, base: sourceBase })).status, 400);
  settingsResponse = { ok: true, message: "ready", settings: { items: [add.item], ignored: true } };
  assert.equal((await post(settingsPath, { ...add, base: sourceBase })).status, 200);
  assert.deepEqual(calls.findLast(([target]) => target === "files.settings"), ["files.settings", { action: "validate", input: add }]);
  assert.deepEqual(calls.at(-1), ["modules.switch", { generation: { ...sourceBase, change: { name: "files", settings: { items: [add.item] } } }, planId }]);
  declaredSettings = null;
  settingsResponse = undefined;
  assert.equal((await post("/api/web/modules/okx/settings", { values: { "max-loss": 50 } })).status, 400);
  assert.equal((await get("/api/web/modules/okx/settings")).status, 404);
  assert.equal((await get("/api/web/modules/a1/permissions")).status, 404);
  assert.equal((await post("/api/web/modules/a1/refresh-health", {})).status, 404);
  approvals = [{ id: "a1", action: "activate_module", status: "open" }];
  assert.deepEqual(await (await get("/api/web/approvals")).json(), approvals);
  approvalReadFailure = true;
  const failedApprovals = await get("/api/web/approvals");
  assert.equal(failedApprovals.ok, false);
  assert.match(await failedApprovals.text(), /Fixture approvals unavailable/);
  approvalReadFailure = false;
  const expected = { state: "ready", attempts: 1, keys: { "web.page-set": ["main"] } };
  Object.assign(inventory[0]!.health, { registration: expected });
  const checkRegistration = async () => (await (await get("/api/web/modules")).json())[0].health.registration;
  assert.deepEqual(await checkRegistration(), { ...expected, state: "failed", reason: "missing", missing: ["main"] });
  const stream = (await get("/api/web/events", { signal: AbortSignal.timeout(4_000) })).body!.getReader();
  try {
    const decode = new TextDecoder();
    assert.match(decode.decode((await stream.read()).value), /: connected/);
    assert.deepEqual(await (await post("/api/web/approvals/a1/resolve", { decision: "approve" })).json(), { id: "a1" });
    assert.deepEqual(calls.at(-1), ["approvals.resolve", { approval: "a1", decision: "approve" }]);
    assert.match(decode.decode((await stream.read()).value), /data: {"type":"system.invalidate","scopes":\["today","approvals","runs","modules"\]}/);
    const repaired = () => calls.filter(([target, args]) => target === "modules.register" && args.moduleId === "m-files");
    for (let i = 0; i < 100 && !repaired().length; i++) await Bun.sleep(20);
    assert.deepEqual(repaired(), [["modules.register", { moduleId: "m-files", hash: "h" }]]);
  } finally { await stream.cancel(); }
  Reflect.deleteProperty(inventory[0]!.health, "registration");
  const decisions = () => calls.filter(([target]) => target === "approvals.resolve");
  const beforeScope = decisions().length;
  for (const body of [{ decision: "later" }, { decision: "approve", scope: "once" }, { decision: "approve", scope: "always" }]) {
    assert.equal((await post("/api/web/approvals/a1/resolve", body)).status, 400);
  }
  assert.equal(decisions().length, beforeScope);
  assert.deepEqual(await (await post("/api/web/approvals/a1/resolve", { decision: "deny" })).json(), { id: "a1" });
  assert.deepEqual(decisions().at(-1), ["approvals.resolve", { approval: "a1", decision: "deny" }]);
  approvalDecisionFailure = true;
  const failedDecision = await post("/api/web/approvals/a1/resolve", { decision: "approve" });
  assert.equal(failedDecision.ok, false);
  assert.match(await failedDecision.text(), /Fixture decision rejected/);
  approvalDecisionFailure = false;
  const feedback = { id: "notice-a", feedback: "useful" };
  assert.deepEqual(await (await get("/api/web/tools?query=notify.feedback")).json(), []);
  assert.deepEqual(await (await post("/api/web/call", { target: "notify.feedback", args: feedback })).json(), { feedback: "useful" });
  assert.deepEqual(calls.at(-1), ["notify.feedback", feedback]);
  assert.deepEqual(await (await post("/api/web/call", { target: "planning.get", args: {} })).json(), { plan: 1 });
  assert.deepEqual(calls.at(-2), ["modules.tools", { query: "planning.get", audience: "user", detail: true }]);
  assert.deepEqual(module.calls.findLast((call: { method: string; params: Args }) => call.method === "call" && targetName(call.params.target) === "planning.get")?.params.expectedTarget, { moduleId: "m-p" });
  const precise = { moduleId: "m-p", tool: "get" };
  const nested = { project: { choices: [true, null, { option: 2 }] } };
  assert.deepEqual(await (await post("/api/web/call", { target: precise, args: nested })).json(), { plan: 1, args: nested });
  assert.deepEqual(calls.at(-2), ["modules.tools", { query: "get", audience: "user", detail: true }]);
  assert.deepEqual(module.calls.findLast((call: { method: string; params: Args }) => call.method === "call" && targetName(call.params.target) === "planning.get")?.params.expectedTarget, { moduleId: precise.moduleId });
  const wrongId = await post("/api/web/call", { target: { ...precise, moduleId: "wrong-planning" }, args: nested });
  assert.equal(wrongId.status, 404);
  assert.equal(calls.at(-1)?.[0], "modules.tools");
  planningChanged = true;
  const changedTool = await post("/api/web/call", { target: precise, args: nested });
  assert.equal(changedTool.ok, false);
  assert.match(await changedTool.text(), /Tool owner changed after discovery/);
  planningChanged = false;
  for (const target of ["store.install", { moduleId: "store-id", tool: "install" }]) {
    assert.equal((await post("/api/web/call", { target, args: {} })).status, 404);
    assert.equal(calls.at(-1)?.[0], "modules.tools");
  }
  assert.equal((await post("/api/web/call", { target: "approvals.resolve", args: {} })).status, 404);
  assert.equal((await post("/api/web/call", { target: "$web.resolve", args: {} })).status, 404);
  const missingApi = await get("/api/web/nope");
  assert.equal(missingApi.status, 404);
  assert.match(missingApi.headers.get("content-type")!, /^application\/json/);
  const beforeRetired = calls.length;
  assert.equal((await post("/api/web/chat", { text: "hi" })).status, 404);
  for (const path of ["/sessions/b1/stop-build", "/sessions/b1/revise-build", "/schedules/s1", "/install", "/build"]) {
    assert.equal((await post(`/api/web${path}`, {})).status, 404);
  }
  for (const path of ["/catalog", "/schedules", "/sessions", "/history", "/sessions/build-1/messages", "/sessions/build-1/transcript"]) assert.equal((await get(`/api/web${path}`)).status, 404);
  assert.equal(calls.length, beforeRetired);
  await get("/api/web/tools?query=planning");
  assert.deepEqual(calls.at(-1), ["modules.tools", { query: "planning", audience: "user", detail: true }]);
  const userTools = await (await get("/api/web/tools?audience=caller")).json() as { target: string }[];
  assert.ok(userTools.some(tool => tool.target === "pi.settings"));
  assert.ok(!userTools.some(tool => tool.target === "agent.run"));
  assert.deepEqual(calls.at(-1), ["modules.tools", { audience: "user", detail: true }]);
  for (const target of ["agent.run", "planning.missing", "planning.private", "runtime-callback.agent-admit"]) {
    const before = module.calls.length;
    assert.equal((await post("/api/web/call", { target, args: {} })).status, 404);
    assert.equal(module.calls.slice(before).some((call: { method: string; params: Args }) => call.method === "call" && targetName(call.params.target) === target), false);
  }
  // Global Settings governs kernel budgets only; applications save through their own pages.
  assert.deepEqual(await (await get("/api/web/settings")).json(), { settings: { timezone: "UTC", runTimeoutMinutes: null, moduleModel: null, modelUsage: [], wake: { minIntervalMs: 60000 } } });
  const wake = { minIntervalMs: 90_500 };
  const base = { baseline: "b".repeat(64), revision: "c".repeat(64) };
  assert.equal((await post("/api/web/settings", { ...base, settings: { wake } })).status, 200);
  assert.deepEqual(calls.findLast(([target]) => target === "modules.switch"), ["modules.switch", { generation: { ...base, kernel: { wake } }, planId }]);
  const beforeOwnSettings = calls.length;
  for (const body of [{ agent: { clear: true } }, { notifications: { dailyCap: 3 } }]) {
    assert.equal((await post("/api/web/settings", body)).status, 400);
  }
  assert.equal(calls.slice(beforeOwnSettings).some(([target]) => ["modules.switch", "notify.settings", "pi.settings"].includes(target)), false);
  assert.equal((await module.fetch("/api/web/credentials")).status, 401);
  assert.deepEqual(await (await get("/api/web/credentials")).json(), credentialMetadata);
  assert.deepEqual(await (await post("/api/web/secrets/okx_demo", { value: { apiKey: "k" } })).json(), { name: "okx_demo", configured: true });
  assert.deepEqual(calls.at(-1), ["secrets.set", { name: "okx_demo", value: { apiKey: "k" }, merge: true }]);
  assert.deepEqual(await (await post("/api/web/secrets/okx_demo/remove", {})).json(), { name: "okx_demo", configured: false });
  assert.deepEqual(calls.at(-1), ["secrets.remove", { name: "okx_demo" }]);
  assert.deepEqual(await (await post("/api/web/secrets/okx_demo/remove", { field: "apiKey" })).json(), { name: "okx_demo", configured: false });
  assert.deepEqual(calls.at(-1), ["secrets.remove", { name: "okx_demo", field: "apiKey" }]);
  const oauthPath = "/api/web/secrets/okx_demo/authorize";
  const oauthRequest = { provider: "google", scopes: "s1 s2", account: "work" };
  assert.deepEqual(await (await post(oauthPath, oauthRequest)).json(), authorizationLink);
  assert.deepEqual(calls.at(-1), ["secrets.authorize", { name: "okx_demo", provider: "google", scopes: ["s1", "s2"], account: "work" }]);
  const refusedAuthorization = await post(oauthPath, { ...oauthRequest, account: "missing" });
  assert.equal(refusedAuthorization.status, 502);
  assert.deepEqual(await refusedAuthorization.json(), { code: "failed", message: "Fixture OAuth account unavailable" });
  credentialsUnavailable = true;
  const failedCredentials = await get("/api/web/credentials");
  assert.equal(failedCredentials.status, 502);
  assert.deepEqual(await failedCredentials.json(), { code: "failed", message: "Fixture credential inventory unavailable" });
  credentialsUnavailable = false;
  const beforeGenericSecrets = calls.filter(([target]) => target.startsWith("secrets.")).length;
  for (const target of ["secrets.get", "secrets.list", "secrets.set", "secrets.remove", "secrets.authorize"]) {
    assert.equal((await post("/api/web/call", { target, args: {} })).status, 404);
  }
  assert.equal(calls.filter(([target]) => target.startsWith("secrets.")).length, beforeGenericSecrets);
  assert.equal((await post("/api/web/settings", { builds: { dailyLimit: 20 } })).status, 400);
  for (const invalid of [null, [], { sessions: {} }, { notifications: null }, { builds: [] }]) assert.equal((await post("/api/web/settings", invalid)).status, 400);
  const beforeGrant = calls.length;
  assert.equal((await post("/api/web/grants/g1/revoke", {})).status, 404);
  assert.equal(calls.length, beforeGrant);
  assert.ok(!calls.some(([target]) => target === "approvals.grants" || target === "approvals.revoke-grant"));
  assert.equal((await get("/api/web/sessions/qq-agent:foreign/messages")).status, 404);
  assert.ok(!calls.some(([target]) => target.startsWith("history.")));
  const beforeForeignAnswer = calls.length;
  assert.equal((await post("/api/web/interactions/i1/answer", { decision: "submit", value: true })).status, 404);
  assert.equal(calls.slice(beforeForeignAnswer).some(([target]) => target === "chat.answer" || target === "agent.write"), false);
  assert.equal((await post("/api/web/call", { target: "settings.update", args: {} })).status, 404);

  // Version selection belongs to the complete generation.
  assert.equal((await post("/api/web/call", { target: "modules.build", args: {} })).status, 404);
  assert.equal((await post("/api/web/modules/example/rollback", { hash: "a".repeat(64) })).status, 404);

  // Apps register pages (module-dependency-direction §4): owned by the recorded caller, checked against the catalog and the app's own tools.
  const tool = (id: string, args: Args, caller?: unknown) => module.send({ trigger: { kind: "tool", id, firedAt: new Date().toISOString(), args, caller }, now: new Date().toISOString(), params: {} });
  const files = { kind: "module", module: "files", moduleId: "m-files", hash: "h" }, planning = { kind: "module", module: "planning", moduleId: "m-p", hash: "h" };
  const javascript = "export default function mount() { return () => {}; }";
  const publication = { topic: "files.changed", payload: { path: "README.md" }, invalidate: ["today", "pages", "unknown-domain"] };
  assert.equal((await module.fetch("/api/web/events")).status, 401);
  const subscription = await get("/api/web/events", { signal: AbortSignal.timeout(8000) });
  assert.equal(subscription.headers.get("content-type"), "text/event-stream");
  assert.equal(subscription.headers.get("x-chrona-reconnect"), "update");
  const events = subscription.body!.pipeThrough(new TextDecoderStream()).getReader();
  try {
    assert.match((await events.read()).value ?? "", /: connected/);
    assert.match((await tool("publish", publication, { kind: "owner" })).error ?? "", /Module identity required/);
    for (const topic of ["", "x".repeat(121)]) assert.ok((await tool("publish", { ...publication, topic }, files)).error);
    assert.deepEqual((await tool("publish", publication, files)).result?.result, { subscribers: 1 });
    let frames = "";
    while (!frames.includes(": ping\n\n")) {
      const next = await events.read();
      assert.equal(next.done, false);
      frames += next.value;
    }
    const data = [...frames.matchAll(/^data: (.+)$/gm)].map(([, json]) => JSON.parse(json!));
    assert.equal(data.length, 2);
    const [published, invalidated] = data;
    assert.deepEqual(published, { type: "module.event", moduleId: files.moduleId, module: files.module, topic: publication.topic,
      payload: publication.payload, at: published.at });
    assert.equal(new Date(published.at).toISOString(), published.at);
    assert.deepEqual(invalidated, { type: "system.invalidate", scopes: ["today", "pages"] });
  } finally { await events.cancel(); }
  let subscribers: number | undefined;
  for (let attempt = 0; attempt < 30; attempt++) {
    const reply = await tool("publish", publication, files);
    assert.equal(reply.error, undefined);
    subscribers = reply.result?.result?.subscribers;
    if (subscribers === 0) break;
    await Bun.sleep(20);
  }
  assert.equal(subscribers, 0, "Disconnected SSE client remained subscribed");
  // [WEB-074] A report is scoped to the reporting version and cannot supply arbitrary error text.
  const report = { topic: "app.health", payload: { state: "degraded", capability: "sync", reason: "disconnected" } };
  assert.ok((await tool("publish", { ...report, payload: { ...report.payload, reason: "free text" } }, files)).error);
  const statusRows = async () => (await get("/api/web/modules")).json();
  await tool("publish", report, { ...files, hash: "old" });
  assert.deepEqual(await statusRows(), inventory);
  await tool("publish", report, files);
  const reported = await statusRows();
  assert.equal(reported[0].report.capability, "sync");
  assert.equal(reported[1].report, undefined);
  await tool("publish", { topic: "app.health", payload: { state: "clear" } }, files);
  assert.deepEqual(await statusRows(), inventory);
  const reconnect = (await get("/api/web/events", { headers: { "last-event-id": "previous-stream:1" }, signal: AbortSignal.timeout(2000) })).body!.getReader();
  try {
    assert.equal(new TextDecoder().decode((await reconnect.read()).value), ": connected\n\n");
    assert.deepEqual((await (await get("/api/web/today")).json()).approvals, approvals);
  } finally { await reconnect.cancel(); }
  assert.match(JSON.stringify(await tool("page-set", { id: "main", title: "文档", javascript, tools: ["list", "delete"] }, files)), /revision/);
  Object.assign(inventory[0]!.health, { registration: expected });
  assert.deepEqual(await checkRegistration(), expected);
  Reflect.deleteProperty(inventory[0]!.health, "registration");
  assert.match(JSON.stringify(await tool("page-set", { id: "main", title: "x", javascript }, undefined)), /no caller/);
  assert.match(JSON.stringify(await tool("page-set", { id: "main", title: "x", javascript }, { kind: "owner" })), /只有身份和版本完整/);
  // Another app's page with the same id is its own; the page lists only active apps' pages.
  await tool("page-set", { id: "main", title: "计划", javascript }, planning);
  const chatCallsBeforeRegistration = calls.filter(([target]) => target === "chat.list").length;
  assert.deepEqual(await (await get("/api/web/recent-chat")).json(), []);
  assert.equal(calls.filter(([target]) => target === "chat.list").length, chatCallsBeforeRegistration);
  await tool("page-set", { id: "main", title: "Chat", javascript, tools: ["list"] }, { kind: "module", module: "chat", moduleId: "m-chat", hash: "h" });
  const recent = await (await get("/api/web/recent-chat")).json();
  assert.deepEqual(recent.map((item: Args) => item.id), ["recent", "chat-5", "chat-4", "chat-3", "chat-2"]);
  const todayCallStart = calls.length;
  const today = await (await get("/api/web/today")).json();
  assert.deepEqual(today.sessions, recent);
  assert.deepEqual(today.approvals, approvals);
  assert.deepEqual(today.upcoming, [{ label: todayReminder.text, at: todayReminder.nextAt }]);
  assert.deepEqual(today.updates, [{ id: todayNotice.id, title: todayNotice.title, status: todayNotice.status }, { id: "old", title: "Delivery", status: "uncertain" }]);
  assert.deepEqual(today.problems, []);
  assert.equal(today.health.provider.available, false);
  assert.deepEqual([today.notificationsAvailable, today.scheduleAvailable], [true, true]);
  inventory[0]!.health = { ...inventory[0]!.health, open: true, contractFailureCount: 2 };
  const toolToday = (await tool("today", {}, { kind: "owner", via: null })).result?.result;
  const { generatedAt: _generatedAt, problems: _problems, ...facts } = today;
  assert.deepEqual(toolToday, { ...facts, sessions: recent.map((row: Args) => ({ ...row, status: row.runState ?? "idle", lastActivityAt: row.updatedAt })), generatedAt: today.generatedAt, problems: [
    { module: "files", moduleId: "m-files", incidentStatus: null, contractFailures: 2, nextAction: null, since: null },
  ] });
  inventory[0]!.health = { ...inventory[0]!.health, open: false, contractFailureCount: 0 };
  for (const source of ["notify", "remind", "empty"]) {
    todaySourceFailure = source;
    const response = await get("/api/web/today");
    assert.equal(response.status, 200);
    const value = await response.json();
    assert.deepEqual([value.notificationsAvailable, value.scheduleAvailable], [source !== "notify", source !== "remind"]);
    assert.equal(value.updates.length, source === "remind" ? 2 : 0);
    assert.equal(value.upcoming.length, source === "notify" ? 1 : 0);
    assert.deepEqual(value.approvals, approvals);
  }
  todaySourceFailure = undefined;
  approvalReadFailure = true;
  const todayFailure = await get("/api/web/today");
  assert.equal(todayFailure.ok, false);
  assert.match(await todayFailure.text(), /Fixture approvals unavailable/);
  assert.match((await tool("today", {}, { kind: "owner", via: null })).error ?? "", /Fixture approvals unavailable/);
  approvalReadFailure = false;
  assert.equal((await module.fetch("/api/web/today")).status, 401);
  assert.ok(calls.slice(todayCallStart).every(([target]) => !target.startsWith("schedules.")));
  chatReadFailure = true;
  const withoutRecent = await (await browser(bootstrapPath)).json();
  assert.equal(Object.hasOwn(withoutRecent, "recentChat"), false);
  assert.deepEqual(withoutRecent.today.sessions, []);
  for (const path of ["/api/web/recent-chat", "/api/web/today"]) {
    const failed = await get(path);
    assert.equal(failed.ok, false, path);
    assert.notDeepEqual(await failed.json(), [], path);
  }
  chatReadFailure = false;
  assert.deepEqual(await (await browser("/api/web/recent-chat")).json(), recent);
  inventory[2]!.status = "paused";
  assert.deepEqual(await (await get("/api/web/recent-chat")).json(), []);
  assert.deepEqual((await (await get("/api/web/today")).json()).sessions, []);
  inventory[1]!.status = "paused";
  assert.deepEqual((await (await get("/api/web/pages")).json()).map(({ module, moduleId, id, title }: Args) => ({ module, moduleId, id, title })), [{ module: "files", moduleId: "m-files", id: "main", title: "文档" }]);
  assert.equal((await get("/api/web/pages/planning/main")).status, 409);
  inventory[1]!.status = "active";
  assert.equal((await get("/api/web/pages/planning/main")).status, 200);
  inventory[1]!.status = "paused";
  const page = await (await get("/api/web/pages/files/main")).json();
  const pageCall = { target: "files.list", args: { path: "" }, page: { module: "files", id: "main", revision: page.revision } };
  assert.equal((await post("/api/web/call", pageCall)).status, 200);
  assert.deepEqual(module.calls.findLast((call: { method: string; params: Args }) => call.method === "call" && targetName(call.params.target) === "files.list")?.params.expectedTarget, { moduleId: "m-files", hash: "h" });
  assert.equal((await post("/api/web/call", { ...pageCall, page: { ...pageCall.page, revision: "stale" } })).status, 409);
  assert.equal((await post("/api/web/call", { ...pageCall, target: "planning.get" })).status, 409);
  assert.deepEqual(page.tools, ["list", "delete"]); assert.deepEqual(page.keyed, []);
  const assetSource = 'export default () => import("./vendor-0.js");';
  const sharedSource = /^export default \(\) => import\("(\/api\/web\/page-vendors\/[a-f\d]{64}\/vendor-0\.js)"\);$/;
  const assetCss = '.report { color: red; }';
  const assetVendor = 'export const report = "offline";';
  const assets = { id: "assets", title: "Assets", javascript: assetSource, css: assetCss, vendorJavascript: { "vendor-0.js": assetVendor } };
  const firstAssets = (await tool("page-set", assets, files)).result?.result;
  assert.deepEqual((await tool("page-set", assets, files)).result?.result, firstAssets);
  // [WEB-024] The supervisor needs a typed rejection on the wire, even after repeated bad registrations.
  for (let attempt = 0; attempt < 3; attempt++) {
    const missingExport = await tool("page-set", { ...assets, javascript: 'import { MissingPageComponent } from "@chrona/web-ui"; export default MissingPageComponent;' }, files);
    assert.match(String(missingExport.error), /@chrona\/web-ui does not export MissingPageComponent/);
    assert.equal(missingExport.errorCode, "invalid");
  }
  const assetPath = "/api/web/pages/files/assets";
  for (const [path, body, mime] of [
    [`${assetPath}/source?revision=${firstAssets.revision}`, assetSource, "text/javascript"],
    [`${assetPath}/${firstAssets.revision}/source`, assetSource, "text/javascript"],
    [`${assetPath}/${firstAssets.revision}/vendor-0.js`, assetVendor, "text/javascript"],
    [`${assetPath}/style?revision=${firstAssets.revision}`, `@layer module-custom { @scope ([data-chrona-app="files"][data-chrona-revision="${firstAssets.revision}"]) {\n${assetCss}\n} }`, "text/css"],
  ]) {
    const response = await browser(path!);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), `${mime}; charset=utf-8`);
    assert.equal(response.headers.get("cache-control"), "private, max-age=31536000, immutable");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    const contents = await response.text();
    if (body === assetSource) {
      const shared = sharedSource.exec(contents);
      assert.ok(shared);
      assert.equal(await (await browser(shared[1]!)).text(), assetVendor);
    } else assert.equal(contents, body);
    assert.equal((await module.fetch(path!)).status, 401);
  }
  assert.equal((await browser(`${assetPath}/${firstAssets.revision}/vendor-1.js`)).status, 404);
  assert.equal((await browser(`/api/web/pages/files/nonexistent/source?revision=${firstAssets.revision}`)).status, 404);
  const duplicate = (await tool("page-set", { ...assets, id: "shared-assets" }, files)).result?.result;
  const sourceText = (id: string, revision: string) => browser(`/api/web/pages/files/${id}/${revision}/source`).then(response => response.text());
  assert.equal(await sourceText(assets.id, firstAssets.revision), await sourceText("shared-assets", duplicate.revision));
  await tool("page-remove", { id: "shared-assets" }, files);
  const revised = (await tool("page-set", { ...assets, title: "New assets" }, files)).result?.result;
  assert.notEqual(firstAssets.revision, revised.revision);
  for (const path of [`${assetPath}/${firstAssets.revision}/source`, `${assetPath}/${firstAssets.revision}/vendor-0.js`,
    `${assetPath}/style?revision=${firstAssets.revision}`]) assert.equal((await browser(path)).status, 409);
  assert.equal((await browser(`${assetPath}/${revised.revision}/source`)).status, 200);
  assert.equal((await browser(`/api/web/pages/files/main/source?revision=${page.revision}`)).status, 200);
  await tool("page-remove", { id: assets.id }, files);
  assert.equal((await browser(`${assetPath}/${revised.revision}/source`)).status, 404);
  await tool("page-set", { id: "images", title: "图片", javascript, content: { tool: "read-image" } }, files);
  const imagePage = await (await get("/api/web/pages/files/images")).json();
  const imageUrl = `/api/web/pages/files/images/content?revision=${imagePage.revision}&ref=`;
  const before = calls.filter(([target]) => target === "files.read-image").length;
  assert.equal((await get(`/api/web/pages/files/main/content?revision=${page.revision}&ref=files%2Fpicture.png`)).status, 403);
  for (const ref of ["planning/private.png", "files-other/a.png", "files/../planning/private.png", "files/\\private.png", ""])  assert.equal((await get(imageUrl + encodeURIComponent(ref))).status, 403);
  assert.equal(calls.filter(([target]) => target === "files.read-image").length, before); // Rejected before the owner's tool.
  await checkRasterContent(path => get(path.replace("?ref=", `?revision=${imagePage.revision}&ref=`)), png);
  assert.deepEqual(calls.at(-1), ["files.read-image", { ref: "files/picture.png" }]);
  assert.deepEqual(module.calls.findLast((call: { method: string; params: Args }) => call.method === "call" && targetName(call.params.target) === "files.read-image")?.params.expectedTarget, { moduleId: "m-files", hash: "h" });
  inventory[0]!.status = "paused";
  assert.equal((await get(imageUrl + "files%2Fpicture.png")).status, 409);
  assert.equal((await get("/api/web/pages/files/main")).status, 409);
  inventory[0]!.status = "active";
  filesDescription = "Updated files tool description";
  assert.equal((await get("/api/web/pages/files/main")).status, 200);
  assert.equal((await post("/api/web/call", pageCall)).status, 200);
  assert.equal((await get(imageUrl + "files%2Fpicture.png")).status, 200);
  const transfer = await tool("page-set", { id: "transfer", title: "File transfer", javascript, transfer: { tool: "file-transfer" } }, files);
  assert.equal(transfer.error, undefined);
  const transferPath = "/api/web/pages/files/transfer/file";
  const transferRevision = transfer.result?.result.revision;
  const transferUrl = `${transferPath}?revision=${transferRevision}`;
  const beforeTransfer = module.calls.length;
  assert.equal((await browser(`${transferUrl}&ref=mail%2Fattachments%2Ffile.pdf`)).status, 400);
  assert.equal((await browser(`${transferPath}?revision=stale&ref=files%2Ffile.txt`)).status, 409);
  assert.equal(module.calls.slice(beforeTransfer).some((call: { method: string; params: Args }) =>
    call.method === "call" && targetName(call.params.target) === "files.file-transfer"), false);
  await checkFileAuthorization([`${transferUrl}&ref=files%2Ffile.txt`, "/api/web/pages/chat/main/file?ref=chat%2Fconversation%2Ffile",
    "/api/web/pages/mail/main/file?ref=mail%2Fattachments%2Ffile.pdf"].flatMap(path => [
    { path, method: "GET" }, { path, method: "POST", body: "fixture" },
  ]));
  await tool("page-remove", { id: "transfer" }, files);
  inventoryFailure = true;
  const withoutInventory = await (await browser(bootstrapPath)).json();
  for (const property of ["modules", "pages", "recentChat", "today"]) assert.equal(Object.hasOwn(withoutInventory, property), false);
  assert.equal(withoutInventory.runtime.provider.available, false);
  for (const path of ["/api/web/modules", "/api/web/pages"]) assert.equal((await browser(path)).status, 502);
  inventoryFailure = false;
  for (const path of ["/api/web/modules", "/api/web/pages"]) assert.equal((await browser(path)).status, 200);
  assert.equal((await get("/api/web/pages/files/main")).status, 200);
  Object.assign(inventory[1]!, { id: "planning-reinstalled", status: "active" });
  assert.equal((await get("/api/web/pages/planning/main")).status, 404);
  assert.ok(!(await (await get("/api/web/pages")).json()).some((item: { module: string }) => item.module === "planning"));
  await tool("page-remove", { id: "images" }, files);
  const ownPages = await tool("pages", {}, files);
  assert.deepEqual(ownPages.result?.result, { items: [{ id: "main", title: "文档", updatedAt: page.updatedAt }] });
  for (const invalidCaller of [{ ...files, hash: "old" }, { ...files, moduleId: "obsolete-files-id" }]) {
    const rejected = await tool("page-remove", { id: "main" }, invalidCaller);
    assert.ok(rejected.error, JSON.stringify(rejected));
    assert.equal((await get("/api/web/pages/files/main")).status, 200);
  }
  assert.deepEqual((await tool("page-remove", { id: "main" }, files)).result?.result, { removed: true });
  assert.deepEqual((await tool("page-remove", { id: "main" }, files)).result?.result, { removed: false });
  assert.equal((await get("/api/web/pages/files/main")).status, 404);
  const selectedFile = { providerId: "fixture-provider", path: "report.txt", baseDir: "/project", action: "stat" };
  const openPreview = (input: Args = selectedFile) => post("/api/web/file-preview", input);
  const inspections = () => calls.filter(([target]) => target === "agent.inspect");
  assert.equal((await openPreview()).status, 503);
  assert.equal(inspections().length, 0);
  const viewer = { kind: "module", module: "file-viewer", moduleId: "m-viewer", hash: "h" };
  inventory.push({ id: viewer.moduleId, name: viewer.module, status: "active", activeHash: viewer.hash,
    health: { module: viewer.module, moduleId: viewer.moduleId, open: false, incident: null, contractFailureCount: 0, nextAction: null, truncated: false } });
  const genericModal = await tool("page-set", { id: "preview", title: "Generic preview", surface: "modal", javascript }, viewer);
  assert.equal(genericModal.error, undefined);
  assert.equal((await openPreview()).status, 503);
  const match = { slot: "chat.file-preview" };
  const registration = await tool("page-set", { id: "file-preview", title: "Preview", surface: "modal", match, javascript }, viewer);
  assert.equal(registration.error, undefined);
  const modals = await (await get("/api/web/pages?surface=modal")).json();
  assert.deepEqual(modals.map(({ id, match }: Args) => ({ id, match })), [{ id: "preview", match: undefined }, { id: "file-preview", match }]);
  for (const patch of [{ providerId: "" }, { path: "" }, { action: "content" }, { extra: true }]) {
    assert.equal((await openPreview({ ...selectedFile, ...patch })).status, 400);
  }
  assert.equal(inspections().length, 0);
  previewSupported = false;
  const unsupported = await openPreview();
  assert.equal(unsupported.status, 503);
  assert.deepEqual(await unsupported.json(), { code: "provider_upgrade_required" });
  previewSupported = true;
  const directory = { kind: "directory", path: "/project", name: "project" };
  const file = { kind: "text", path: "/project/report.txt", name: "report.txt", size: 5, revision: "r1", mime: "text/plain" };
  const binary = { ...file, kind: "binary", mime: "application/octet-stream" };
  for (const [data, action] of [[directory, "stat"], [binary, "stat"], [{ items: [file] }, "list"]] as const) {
    previewReply = () => Response.json(data);
    const response = await openPreview({ ...selectedFile, action });
    assert.equal(response.status, 200);
    const body=await response.json();
    if(data===binary){
      const {url,expires,...metadata}=body;
      assert.match(url,/^\/api\/web\/file-preview\/[0-9a-f-]{36}$/);
      assert.ok(expires>Date.now());
      assert.deepEqual(metadata,data);
    }else assert.deepEqual(body,data);
    assert.deepEqual(inspections().at(-1)?.[1], { providerId: selectedFile.providerId, query: "preview", version: 1,
      args: { path: selectedFile.path, baseDir: selectedFile.baseDir, action } });
  }
  for (const [code, status] of [["permission_denied", 403], ["provider_offline", 503]] as const) {
    previewReply = () => Response.json({ code, message: "Internal transport details" }, { status });
    const response = await openPreview();
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { code });
  }
  previewReply = () => Response.json(file);
  const first = await openPreview();
  assert.equal(first.status, 200);
  const { url: previewUrl, expires, ...details } = await first.json();
  assert.ok(expires>Date.now());
  assert.deepEqual(details, file);
  assert.match(previewUrl, /^\/api\/web\/file-preview\/[0-9a-f-]{36}$/);
  await checkFileAuthorization([
    { path: "/api/web/file-preview", method: "POST", body: JSON.stringify(selectedFile) },
    { path: previewUrl, method: "GET" },
  ]);
  const beforeUnavailable = inspections().length;
  const conflicting = await tool("page-set", { id: "other-preview", title: "Other", surface: "modal", match, javascript }, files);
  assert.equal(conflicting.error, undefined);
  assert.equal((await openPreview()).status, 503);
  assert.equal((await get(previewUrl)).status, 503);
  await tool("page-remove", { id: "other-preview" }, files);
  const viewerState = inventory.find(app => app.id === viewer.moduleId)!;
  viewerState.activeHash = "unregistered-version";
  assert.equal((await openPreview()).status, 503);
  assert.equal((await get(previewUrl)).status, 503);
  viewerState.activeHash = viewer.hash;
  assert.equal(inspections().length, beforeUnavailable);
  // Both the binary download and text preview already occupy one slot each.
  for (let index = 2; index < 256; index++) assert.equal((await openPreview()).status, 200);
  const overflow = await openPreview();
  assert.equal(overflow.status, 429);
  assert.deepEqual(await overflow.json(), { code: "capacity" });
  assert.equal((await browser(previewUrl)).status, 404);
  const range = "bytes=1-3";
  previewReply = () => new Response("ell", { status: 206, headers: { "content-type": "text/plain; charset=utf-8",
    "content-range": "bytes 1-3/5", "accept-ranges": "bytes", "content-length": "3" } });
  const part = await get(previewUrl, { headers: { range } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 1-3/5");
  assert.equal(part.headers.get("cache-control"), "private, no-store");
  assert.equal(part.headers.get("x-content-type-options"), "nosniff");
  assert.equal(await part.text(), "ell");
  assert.deepEqual(inspections().at(-1)?.[1], { providerId: selectedFile.providerId, query: "preview", version: 1,
    args: { path: file.path, action: "content", revision: file.revision, range } });
  for (const [code, status] of [["conflict", 409], ["provider_offline", 503]] as const) {
    previewReply = () => Response.json({ code }, { status });
    const response = await get(previewUrl);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { code });
  }
  previewReply = () => new Response(null, { status: 416, headers: { "content-range": "bytes */5" } });
  const outside = await get(previewUrl, { headers: { range: "bytes=6-8" } });
  assert.equal(outside.status, 416);
  assert.equal(outside.headers.get("content-range"), "bytes */5");
  previewReply = () => new Response("<html>", { headers: { "content-type": "text/html" } });
  assert.equal((await get(previewUrl)).status, 502);
  const catalog = (await tool("catalog", {}, files)).result?.result;
  assert.match(JSON.stringify(catalog), /"Button"/);
  assert.equal(Object.hasOwn(catalog, "sdk"), false);
  const catalogWithSdk = await tool("catalog", { sdk: true }, files) as { result?: { result?: { sdk?: { buildPageJs?: string; buildPageDts?: string; webUiDts?: string; runtimeImports?: Record<string, string> } } } };
  assert.match(catalogWithSdk.result?.result?.sdk?.buildPageJs ?? "", /buildChronaPage/);
  assert.match(catalogWithSdk.result?.result?.sdk?.buildPageDts ?? "", /buildChronaPage/);
  assert.match(catalogWithSdk.result?.result?.sdk?.webUiDts ?? "", /defineChronaPage/);
  assert.equal(catalogWithSdk.result?.result?.sdk?.runtimeImports?.["@chrona/web-ui"], "/runtime/web-ui.js");
  const logs = (await readFile(logFile, "utf8")).trim().split("\n").map(line => JSON.parse(line));
  for (const [key, reason] of [["modules", /Fixture module inventory unavailable/], ["pages", /Fixture module inventory unavailable/], ["today", /Fixture approvals unavailable/],
    ["runs", /Fixture runs unavailable/], ["runtime", /Fixture runtime unavailable/], ["recentChat", /Fixture conversation journal unavailable/]] as const) {
    assert.ok(logs.some(event => event.component === "web" && event.event === "bootstrap_prefetch_failed" && event.key === key && reason.test(event.error)), `Missing ${key} prefetch diagnostic`);
  }
  for (const reason of ["页面版本已变化", "页面资源不存在"]) {
    assert.ok(logs.some(event => event.component === "web" && event.event === "api_failed" && String(event.error).includes(reason)), `Missing ${reason} resource diagnostic`);
  }
} finally {
  previewServer.stop(true);
  await module.stop();
}

function targetName(raw: unknown): string {
  if (typeof raw === "string") return raw;
  const target = raw as { moduleId: string; tool: string };
  const names: Record<string, string> = {"m-p":"planning","m-files":"files","m-chat":"chat","agent":"agent"};
  return `${names[target.moduleId] ?? target.moduleId.replace(/-id$/, "")}.${target.tool}`;
}
