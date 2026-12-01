import { checkSystemPages, checkHealthRendering } from "./test-system-pages";
import { strict as assert } from "node:assert";
import { systemCall } from "./src/system/adapter";
import { checkRasterContent } from "./test-content";
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 255]);
// @ts-expect-error Chrona supplies the test kernel at run time.
import { startModule, paths } from "chrona/testing";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
await writeFile(join(paths.data, "web-host.json"), JSON.stringify({ apiKey: "web-test-key" }));

type Args = Record<string, unknown>;
const calls: [string, Args][] = [];
const stub = (target: string, answer: (args: Args, options: { key?: string }) => unknown) => [target, (args: Args, options: { key?: string }) => { calls.push([target, args]); return answer(args, options); }] as const;
let inventoryFailure = false;
const inventory = [{ id: "m-files", name: "files", status: "active", activeHash: "h" }, { id: "m-p", name: "planning", status: "active", activeHash: "h" }, { id: "m-chat", name: "chat", status: "active", activeHash: "h" }].map(app => ({ ...app, health: { module: app.name, moduleId: app.id, open: false, incident: null, contractFailureCount: 0, nextAction: null, truncated: false } }));
let filesDescription = "Files tool description";
const module = await startModule("web-entry.ts", { stubs: Object.fromEntries([
  stub("activity.runtime", () => ({ at: "2026-10-27T04:00:00Z", provider: { name: "fixture", available: false, sandboxed: false, lastError: null }, moduleSandbox: false, queuedRuns: 0, runningRuns: 0, failedRunsToday: 0, dueSchedules: 0, lastTickAt: null })),
  stub("approvals.list", () => ({ items: [], nextCursor: null })), stub("modules.health", () => ({ items: [], nextCursor: null })), stub("notify.list", () => ({ items: [] })), stub("notify.counts", () => ({ queued: 0, failed: 0 })),
  stub("approvals.resolve", args => ({ id: args.approval })),
  stub("modules.disable", () => ({ status: "paused" })),
  stub("modules.enable", () => ({ status: "active" })),
  stub("modules.remove", () => ({ status: "pending_approval", approvalId: "remove-1" })),
  stub("modules.health", args => ({ items: [{ moduleId: args.moduleId, incidents: [] }], nextCursor: null })),
  stub("notify.activity", args => ({ items: [{ id: "x", at: "2026-10-27T04:42:00.000Z", kind: "module_activate", module: "web", text: "web 已切换到版本 5caef53c" }], before: null, args })),
  stub("modules.tools", args => {
    const tools = [
      ...[{ target: "files.list", description: "List", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: [] }, idempotent: true },
        { target: "files.read-image", description: "Read image", inputSchema: { type: "object", properties: { ref: { type: "string" } }, required: ["ref"] }, idempotent: true },
        { target: "files.delete", description: "Delete", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] }, idempotent: false }]
        .map(tool => ({ ...tool, moduleId: "m-files", hash: "h", inputSchema: { ...tool.inputSchema, description: filesDescription } })),
      { target: "chat.list", moduleId: "m-chat", hash: "h", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: [] }, idempotent: true },
      { target: "planning.get", moduleId: "m-p", hash: "h", inputSchema: { type: "object", properties: {}, required: [] }, idempotent: true },
      { target: "modules.list", inputSchema: { type: "object", properties: {} } },
      ...["notify.list", "notify.counts", "notify.settings", "notify.activity", "pi.settings"].map(target => ({ target, moduleId: target.split(".")[0] })),
      ...(args.audience === "user" ? [] : [{ target: "agent.run", moduleId: "agent" }]),
    ];
    // Search may return a related contract; forwarding must still require the exact target.
    if (args.query === "planning.missing") return { items: tools.filter(tool => tool.target === "planning.get"), nextCursor: null };
    return { items: tools.filter(tool => !args.query || tool.target.includes(String(args.query))), nextCursor: null };
  }),
  stub("modules.list", () => ({ items: inventoryFailure ? null : inventory, nextCursor: null })),
  stub("modules.rollback", () => ({ status: "pending_approval", approvalId: "rollback-1" })),
  stub("planning.get", () => ({ plan: 1 })),
  stub("chat.list", () => ({ json: JSON.stringify({ items: [
    { id: "older", title: "Older", updatedAt: "2026-01-01" },
    { id: "archived", title: "Archived", updatedAt: "2026-01-03", archived: true },
    { id: "recent", title: "Recent", updatedAt: "2026-01-02" },
  ] }) })),

  stub("activity.usage", () => ({ items: [], nextCursor: null })), stub("settings.get", () => ({ timezone: "UTC", runTimeoutMinutes: null, moduleModel: null, wake: { minIntervalMs: 60000 } })), stub("notify.settings", () => ({ settings: {} })),
  stub("secrets.list", () => ({ items: [{ name: "okx_demo", configured: false, updatedAt: null, modules: ["okx-ai-trader"] }], nextCursor: null })), stub("secrets.set", args => ({ name: args.name, configured: true })), stub("secrets.remove", args => ({ name: args.name, configured: false })), stub("secrets.authorize", () => ({ url: "https://accounts.example/auth", redirectUri: "https://chrona.example/oauth/callback", expiresAt: "2026-11-02T04:00:00Z" })),
  stub("settings.update", args => args), stub("pi.settings", () => ({ config: null, ready: false })),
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
    assert.match(await page.text(), /<script src="\/runtime\/main.js" type="module">/);
    assert.match(page.headers.get("content-security-policy")!, /default-src 'self'/);
  }
  const script = await get("/runtime/main.js");
  assert.equal(script.headers.get("content-type"), "text/javascript; charset=utf-8");
  const source = await script.text();
  assert.match(source, /\/api\/web/);
  await checkHealthRendering();
  assert.equal((await get("/style.css")).headers.get("content-type"), "text/css; charset=utf-8");
  // Pages apps register are drawn by pages.js, built from src/pages.tsx.
  const pagesScript = await get("/runtime/web-ui.js");
  assert.equal(pagesScript.headers.get("content-type"), "text/javascript; charset=utf-8");
  assert.match(await pagesScript.text(), /defineChronaPage/);
  // Static pages make no calls.
  assert.equal(calls.length, 0);

  // The data API answers from routed calls.
  assert.deepEqual((await (await get("/api/web/today")).json()).approvals, []);
  const beforeContent = calls.length;
  const content = await (await get("/api/web/today-content")).json();
  assert.deepEqual(content.approvals, []); assert.equal(content.health, undefined);
  assert.equal(calls.slice(beforeContent).some(([target]) => target === "activity.runtime" || target === "notify.counts"), false);
  assert.equal((await (await get("/api/web/runtime")).json()).provider.available, false);
  assert.deepEqual(await (await get("/api/web/modules/a1/diagnostics")).json(), [{ moduleId: "a1", incidents: [] }]);
  assert.deepEqual(calls.at(-1), ["modules.health", { moduleId: "a1", detail: true }]);
  assert.equal((await (await get("/api/web/activity?module=web&before=2026-10-27T05:00:00.000Z")).json()).items[0].text, "web 已切换到版本 5caef53c");
  assert.deepEqual(calls.at(-1), ["notify.activity", { module: "web", before: "2026-10-27T05:00:00.000Z" }]);
  assert.equal((await (await get("/api/web/system-apps?module=modules")).json()).name, "modules");
  assert.deepEqual(calls.at(-1), ["modules.tools", { detail: true }]);
  const overview = await (await get("/api/web/modules/m-files/overview")).json();
  assert.equal(overview.kind, "app"); assert.equal(overview.app.name, "files"); assert.ok(overview.tools.some((tool: Args) => tool.target === "files.list"));
  assert.equal((await get("/api/web/modules/missing/overview")).status, 404);
  const lifecycleCalls: unknown[] = [];
  const lifecycle = systemCall({ web: async (...args) => { lifecycleCalls.push(args); return {}; }, tool: async () => ({}), login: async () => {} });
  for (const operation of ["disable", "enable", "remove"]) {
    const result = await post(`/api/web/modules/example/${operation}`, { reason: "untrusted replacement" });
    assert.equal(result.status, 200);
    assert.deepEqual(calls.at(-1), [`modules.${operation}`, { moduleId: "example", reason: operation === "remove" ? "用户在网页申请删除应用" : "用户在网页操作" }]);
    await lifecycle(`$web.module-${operation}`, { id: "app/name" });
    assert.deepEqual(lifecycleCalls.at(-1), [`/modules/app%2Fname/${operation}`, { method: "POST", body: {} }]);
    assert.equal((await get(`/api/web/modules/example/${operation}`)).status, 404);
  }
  assert.equal((await post("/api/web/modules/okx/settings", { values: { "max-loss": 50 } })).status, 400);
  assert.equal((await get("/api/web/modules/okx/settings")).status, 404);
  assert.equal((await get("/api/web/modules/a1/permissions")).status, 404);
  assert.equal((await post("/api/web/modules/a1/refresh-health", {})).status, 404);
  await post("/api/web/approvals/a1/resolve", { decision: "approve" });
  assert.deepEqual(calls.at(-1), ["approvals.resolve", { approval: "a1", decision: "approve" }]);
  const beforeScope = calls.length;
  for (const scope of ["once", "always"]) assert.equal((await post("/api/web/approvals/a1/resolve", { decision: "approve", scope })).status, 400);
  assert.equal(calls.length, beforeScope);
  await post("/api/web/approvals/a1/resolve", { decision: "deny" });
  assert.deepEqual(calls.at(-1), ["approvals.resolve", { approval: "a1", decision: "deny" }]);
  assert.deepEqual(await (await post("/api/web/call", { target: "planning.get", args: {} })).json(), { plan: 1 });
  assert.deepEqual(calls.at(-2), ["modules.tools", { query: "planning.get", audience: "user", detail: true }]);
  assert.deepEqual(module.calls.findLast((call: { method: string; params: Args }) => call.method === "call" && targetName(call.params.target) === "planning.get")?.params.expectedTarget, { moduleId: "m-p" });
  assert.equal((await post("/api/web/call", { target: "approvals.resolve", args: {} })).status, 404);
  assert.equal((await post("/api/web/call", { target: "$web.resolve", args: {} })).status, 404);
  assert.equal((await get("/api/web/nope")).status, 404);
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
  assert.equal((await post("/api/web/settings", { wake })).status, 200);
  assert(calls.some(([target, args]) => target === "settings.update" && (args.wake as typeof wake)?.minIntervalMs === wake.minIntervalMs));
  const beforeOwnSettings = calls.length;
  for (const body of [{ agent: { clear: true } }, { notifications: { dailyCap: 3 } }]) {
    assert.equal((await post("/api/web/settings", body)).status, 400);
  }
  assert.equal(calls.slice(beforeOwnSettings).some(([target]) => ["settings.update", "notify.settings", "pi.settings"].includes(target)), false);
  // Credentials (v2-16): written through, never echoed; not reachable through the generic call route.
  assert.deepEqual(await (await post("/api/web/secrets/okx_demo", { value: { apiKey: "k" } })).json(), { name: "okx_demo", configured: true });
  // The page merges: fields it leaves out keep their saved values.
  assert.deepEqual(calls.at(-1), ["secrets.set", { name: "okx_demo", value: { apiKey: "k" }, merge: true }]);
  await post("/api/web/secrets/okx_demo/remove", {});
  assert.deepEqual(calls.at(-1), ["secrets.remove", { name: "okx_demo" }]);
  await post("/api/web/secrets/okx_demo/remove", { field: "apiKey" });
  assert.deepEqual(calls.at(-1), ["secrets.remove", { name: "okx_demo", field: "apiKey" }]);
  await post("/api/web/secrets/okx_demo/authorize", { provider: "google", scopes: "s1 s2", account: "work" });
  assert.deepEqual(calls.at(-1), ["secrets.authorize", { name: "okx_demo", provider: "google", scopes: ["s1", "s2"], account: "work" }]);
  assert.equal((await post("/api/web/call", { target: "secrets.set", args: {} })).status, 404);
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

  // Lifecycle rollback retains its protected route.
  assert.equal((await post("/api/web/call", { target: "modules.build", args: {} })).status, 404);
  assert.equal((await post("/api/web/modules/example/rollback", { hash: "a".repeat(64) })).status, 200);
  assert.deepEqual(calls.at(-1), ["modules.rollback", { moduleId: "example", hash: "a".repeat(64), reason: "用户在网页回滚应用" }]);

  // Apps register pages (module-dependency-direction §4): owned by the recorded caller, checked against the catalog and the app's own tools.
  const tool = (id: string, args: Args, caller?: unknown) => module.send({ trigger: { kind: "tool", id, firedAt: new Date().toISOString(), args, caller }, now: new Date().toISOString(), params: {} });
  const files = { kind: "module", module: "files", moduleId: "m-files", hash: "h" }, planning = { kind: "module", module: "planning", moduleId: "m-p", hash: "h" };
  const javascript = "export default function mount() { return () => {}; }";
  assert.match(JSON.stringify(await tool("page-set", { id: "main", title: "文档", javascript, tools: ["list", "delete"] }, files)), /revision/);
  assert.match(JSON.stringify(await tool("page-set", { id: "main", title: "x", javascript }, undefined)), /no caller/);
  assert.match(JSON.stringify(await tool("page-set", { id: "main", title: "x", javascript }, { kind: "owner" })), /只有身份和版本完整/);
  // Another app's page with the same id is its own; the page lists only active apps' pages.
  await tool("page-set", { id: "main", title: "计划", javascript }, planning);
  await tool("page-set", { id: "main", title: "Chat", javascript, tools: ["list"] }, { kind: "module", module: "chat", moduleId: "m-chat", hash: "h" });
  const recent = await (await get("/api/web/recent-chat")).json();
  assert.deepEqual(recent.map((item: Args) => item.id), ["recent", "older"]);
  assert.deepEqual((await (await get("/api/web/today")).json()).sessions, recent);
  inventory[2]!.status = "paused";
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
  assert.deepEqual(module.calls.findLast((call: { method: string; params: Args }) => call.method === "call" && targetName(call.params.target) === "files.list")?.params.expectedTarget, { moduleId: "m-files" });
  assert.equal((await post("/api/web/call", { ...pageCall, page: { ...pageCall.page, revision: "stale" } })).status, 409);
  assert.equal((await post("/api/web/call", { ...pageCall, target: "planning.get" })).status, 409);
  assert.deepEqual(page.tools, ["list", "delete"]); assert.deepEqual(page.keyed, []);
  await tool("page-set", { id: "images", title: "图片", javascript, content: { tool: "read-image" } }, files);
  const imagePage = await (await get("/api/web/pages/files/images")).json();
  const imageUrl = `/api/web/pages/files/images/content?revision=${imagePage.revision}&ref=`;
  const before = calls.filter(([target]) => target === "files.read-image").length;
  assert.equal((await get(`/api/web/pages/files/main/content?revision=${page.revision}&ref=files%2Fpicture.png`)).status, 403);
  for (const ref of ["planning/private.png", "files-other/a.png", "files/../planning/private.png", "files/\\private.png", ""])  assert.equal((await get(imageUrl + encodeURIComponent(ref))).status, 403);
  assert.equal(calls.filter(([target]) => target === "files.read-image").length, before); // Rejected before the owner's tool.
  await checkRasterContent(path => get(path.replace("?ref=", `?revision=${imagePage.revision}&ref=`)), png);
  assert.deepEqual(calls.at(-1), ["files.read-image", { ref: "files/picture.png" }]);
  assert.deepEqual(module.calls.findLast((call: { method: string; params: Args }) => call.method === "call" && targetName(call.params.target) === "files.read-image")?.params.expectedTarget, { moduleId: "m-files" });
  inventory[0]!.status = "paused";
  assert.equal((await get(imageUrl + "files%2Fpicture.png")).status, 409);
  assert.equal((await get("/api/web/pages/files/main")).status, 409);
  inventory[0]!.status = "active";
  filesDescription = "Updated files tool description";
  assert.equal((await get("/api/web/pages/files/main")).status, 200);
  assert.equal((await post("/api/web/call", pageCall)).status, 200);
  assert.equal((await get(imageUrl + "files%2Fpicture.png")).status, 200);
  inventoryFailure = true;
  assert.equal((await get("/api/web/pages")).status, 502);
  inventoryFailure = false;
  assert.equal((await get("/api/web/pages/files/main")).status, 200);
  Object.assign(inventory[1]!, { id: "planning-reinstalled", status: "active" });
  assert.equal((await get("/api/web/pages/planning/main")).status, 404);
  assert.ok(!(await (await get("/api/web/pages")).json()).some((item: { module: string }) => item.module === "planning"));
  await tool("page-remove", { id: "images" }, files);
  assert.match(JSON.stringify(await tool("pages", {}, files)), /"id":"main"/);
  assert.match(JSON.stringify(await tool("page-remove", { id: "main" }, files)), /"removed":true/);
  assert.equal((await get("/api/web/pages/files/main")).status, 404);
  assert.match(JSON.stringify(await tool("catalog", {}, files)), /"Button"/);
  const catalogWithSdk = await tool("catalog", { sdk: true }, files) as { result?: { result?: { sdk?: { buildPageJs?: string; webUiDts?: string; runtimeImports?: Record<string, string> } } } };
  assert.match(catalogWithSdk.result?.result?.sdk?.buildPageJs ?? "", /buildChronaPage/);
  assert.match(catalogWithSdk.result?.result?.sdk?.webUiDts ?? "", /defineChronaPage/);
  assert.equal(catalogWithSdk.result?.result?.sdk?.runtimeImports?.["@chrona/web-ui"], "/runtime/web-ui.js");
} finally { await module.stop(); }

function targetName(raw: unknown): string {
  if (typeof raw === "string") return raw;
  const target = raw as { moduleId: string; tool: string };
  const names: Record<string, string> = {"m-p":"planning","m-files":"files","m-chat":"chat","agent":"agent"};
  return `${names[target.moduleId] ?? target.moduleId.replace(/-id$/, "")}.${target.tool}`;
}
