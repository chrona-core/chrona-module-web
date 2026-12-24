import { afterEach, expect, test } from "bun:test";
import { webAssets } from "./web-assets";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { buildChronaPage } from "./sdk/build-page";
import { createPages, pageErrors, type ModuleState, type PageTool } from "./pages";
import { systemCall } from "./src/system/adapter";
import { toolArguments } from "./src/system/forms";
import { toolsForModule, selectedTab } from "./src/system/detail";
const dirs: string[] = [];
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }); });
const input = { id: "main", title: "页面", javascript: "export default function mount() { return () => {}; }", tools: ["read"] };
async function fixture() {
  const dataDir = await mkdtemp("/tmp/chrona-pages-"); dirs.push(dataDir);
  const modules: ModuleState[] = [{ id: "alpha-id", name: "alpha", status: "active", activeHash: "a" }];
  const tools = new Map<string, PageTool>([["read", { visibility: ["owner"], moduleId: "alpha-id", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } }]]);
  const deps = { dataDir, modules: async () => modules, tools: async () => tools };
  return { modules, tools, deps, pages: createPages(deps), caller: { kind: "module", module: "alpha", moduleId: "alpha-id", hash: "a" } };
}
test("[WEB-079] only intact previous immutable chunks survive replacement", async () => {
  const root = await mkdtemp("/tmp/chrona-assets-"); dirs.push(root);
  const hash = "a".repeat(64), path = "runtime/chunk-old.js", contents = "export const old = true;";
  const digest = new Bun.CryptoHasher("sha256").update(contents).digest("hex");
  await Bun.write(join(root, hash, path), contents);
  const serve = webAssets(join(root, "active"), { hash, digests: { [path]: digest, "runtime/main.js": digest } });
  const request = (name = path, method = "GET") => serve(new Request("http://localhost/" + name, { method }));
  expect(await (await request()).text()).toBe(contents);
  expect((await request(path, "HEAD")).headers.get("cache-control")).toContain("immutable");
  await Bun.write(join(root, hash, "runtime/main.js"), contents);
  expect((await request("runtime/main.js")).status).toBe(404);
  await Bun.write(join(root, hash, path), "changed");
  expect((await request()).status).toBe(404);
  await Bun.write(join(root, "active", path), "current");
  expect(await (await request()).text()).toBe("current");
});

test("[WEB-023] direct page registration validates active caller, source and declared own tools", async () => {
  const f = await fixture();
  await expect(f.pages.tool("page-set", input, undefined)).rejects.toMatchObject({ code: "forbidden" });
  await expect(f.pages.tool("page-set", input, { ...f.caller, hash: "wrong" })).rejects.toMatchObject({ code: "conflict" });
  await expect(f.pages.tool("page-set", { ...input, tools: ["other.read"] }, f.caller)).rejects.toMatchObject({ code: "invalid" });
  await expect(f.pages.tool("page-set", { ...input, tools: ["missing"] }, f.caller)).rejects.toMatchObject({ code: "conflict" });
  expect(pageErrors({ ...input, javascript: "import React from 'react'; export default () => null;" })).toEqual([]);
  for (const source of ["import x from '/pages.js'; export default () => null", "export default () => import(location.href)", "export default () => import('./extra.js')"])
    expect(pageErrors({ ...input, javascript: source }).join()).toContain("共享运行时");
  expect(pageErrors({ ...input, javascript: "export const page = {};" })).not.toEqual([]);
  expect(pageErrors({ ...input, spec: {} }).join()).toContain("Unrecognized");
  await expect(f.pages.tool("page-set", { ...input, javascript: "export const page = {};" }, f.caller)).rejects.toMatchObject({ code: "invalid" });
  const receipt = await f.pages.tool("page-set", input, f.caller);
  expect(receipt).toEqual({ id: "main", revision: expect.any(String) });
  expect(await f.pages.get("alpha", "main")).toMatchObject({ ...receipt, moduleId: "alpha-id", hash: "a", layout: "document", tools: ["read"] });
});
test("[WEB-023] twenty pages fit one version and a registration can be replaced at capacity", async () => {
  const f = await fixture();
  const page = { ...input, id: "page-0", layout: "workspace", description: "Project work", icon: "folder" };
  const first = await f.pages.tool("page-set", page, f.caller);
  for (let index = 1; index < 20; index++) await f.pages.tool("page-set", { ...page, id: `page-${index}` }, f.caller);
  const before = await f.pages.list(true);
  expect(before).toHaveLength(20);
  await expect(f.pages.tool("page-set", { ...page, id: "page-20" }, f.caller)).rejects.toThrow("每个应用版本最多 20 个页面");
  expect(await f.pages.list(true)).toEqual(before);
  const replaced = await f.pages.tool("page-set", { ...page, title: "Updated" }, f.caller);
  expect(replaced).not.toEqual(first);
  expect(await f.pages.get("alpha", page.id)).toMatchObject({ ...replaced, title: "Updated", layout: "workspace", description: page.description, icon: page.icon });
  f.modules[0]!.activeHash = "b";
  await f.pages.tool("page-set", page, { ...f.caller, hash: "b" });
  expect(await f.pages.list(true)).toHaveLength(1);
});
test("[WEB-028] catalog defaults to contracts and reports missing SDK material when requested", async () => {
  const f = await fixture();
  const pages = createPages({ ...f.deps, moduleDir: f.deps.dataDir });
  const catalog = await pages.tool("catalog", {}, f.caller);
  expect(catalog).toMatchObject({ runtime: "react", components: expect.arrayContaining(["PageShell", "Button"]), rules: expect.arrayContaining([expect.stringContaining("Register page-set")]) });
  expect(catalog).not.toHaveProperty("sdk");
  await expect(pages.tool("catalog", { sdk: true }, f.caller)).rejects.toMatchObject({ code: "ENOENT" });
  expect(await pages.tool("catalog", {}, f.caller)).toEqual(catalog);
});
test("[WEB-024] registration persists exact byte limits and refuses a private React runtime", async () => {
  const f = await fixture();
  const css = '@layer module-custom { @scope ([data-chrona-app="alpha"]) { .banner { color: var(--accent); } } }'.padEnd(64 * 1024);
  const javascript = (input.javascript + "\n").padEnd(256 * 1024);
  const page = { ...input, javascript, description: "  Project status  ", icon: "folder", css };
  const { revision } = await f.pages.tool("page-set", page, f.caller) as { revision: string };
  const original = await createPages(f.deps).get("alpha", "main");
  expect(original).toMatchObject({ revision, description: "Project status", icon: "folder", css, javascript });
  const privateRuntime = 'export default () => "__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE";';
  for (const [patch, message] of [
    [{ css: `${css} ` }, "64 KiB"],
    [{ javascript: `${javascript} ` }, "256 KiB"],
    [{ javascript: privateRuntime }, "不得内联 React"],
    [{ javascript: 'export default () => import("./vendor-0.js")', vendorJavascript: { "vendor-0.js": privateRuntime } }, "不得内联 React"],
  ] as const) {
    await expect(f.pages.tool("page-set", { ...page, ...patch }, f.caller)).rejects.toThrow(message);
    expect(await f.pages.get("alpha", "main")).toEqual(original);
  }
});
test("[WEB-024] the published SDK checks actual runtime exports for Chat and Files before registration", async () => {
  const root = await mkdtemp("/tmp/chrona-page-sdk-"); dirs.push(root);
  const entry = join(root, "page.js");
  const sdk = await import(join(import.meta.dir, "sdk/build-page.js"));
  for (const module of ["chat", "files"]) {
    await Bun.write(entry, 'import { MissingPageComponent as Icon } from "@chrona/web-ui"; export default Icon;');
    await expect(sdk.buildChronaPage({ entry, module })).rejects.toThrow("@chrona/web-ui does not export MissingPageComponent");
    await Bun.write(entry, 'import { PageShell } from "@chrona/web-ui"; export default PageShell;');
    expect((await sdk.buildChronaPage({ entry, module })).javascript).toContain("PageShell");
  }
});
test("[WEB-024] the page builder counts dynamically imported local code and emits npm dependencies separately", async () => {
  const root = await mkdtemp("/tmp/chrona-page-build-"); dirs.push(root);
  const entry = join(root, "page.js");
  const payload = `export const payload = "${"x".repeat(256 * 1024)}";`;
  const vendor = { "fixture-dependency": ["payload"] };
  await Bun.write(join(root, "package.json"), JSON.stringify({ dependencies: { "fixture-dependency": "1.0.0" }, chronaPageVendorJavascript: vendor }));
  await Bun.write(join(root, "bun.lock"), "{}");
  await Bun.write(join(root, "node_modules/fixture-dependency/package.json"), '{"name":"fixture-dependency","main":"index.js"}');
  await Bun.write(join(root, "node_modules/fixture-dependency/index.js"), payload);
  await Bun.write(entry, 'export default () => import("fixture-dependency");');
  const bundled = await buildChronaPage({ entry, module: "alpha", vendorRoot: root });
  expect(Buffer.byteLength(bundled.javascript)).toBeLessThan(256 * 1024);
  expect(Buffer.byteLength(bundled.vendorJavascript!["vendor-0.js"]!)).toBeGreaterThan(256 * 1024);
  expect(pageErrors({ ...input, ...bundled })).toEqual([]);

  await Bun.write(join(root, "local.js"), payload);
  await Bun.write(entry, 'export default () => import("./local.js");');
  await expect(buildChronaPage({ entry, module: "alpha", vendorRoot: root })).rejects.toThrow("Page JavaScript exceeds 256 KiB");
});
test("registered dependency files and styles have a separate byte count from the page entry", async () => {
  const f = await fixture();
  const javascript = 'export default () => import("./vendor-0.js");';
  const vendorJavascript = { "vendor-0.js": 'export const payload = "' + 'x'.repeat(256 * 1024) + '";' };
  const vendorCss = '.vendor { color: #fff; }'.repeat(350);
  await f.pages.tool("page-set", { ...input, javascript, vendorJavascript, vendorCss }, f.caller);
  expect(await f.pages.get("alpha", "main")).toMatchObject({ javascript, vendorJavascript, vendorCss });
  const [metadata] = await f.pages.list(true);
  expect(metadata).toMatchObject({ hasStyle: true, hasVendorJavascript: true });
  expect(metadata).not.toHaveProperty("vendorJavascript");
  for (const patch of [
    { vendorJavascript: {} },
    { vendorJavascript: { "vendor-0.js": 'export const load = () => import("../another-page/vendor-0.js");' } },
    { javascript: `/*${'x'.repeat(256 * 1024)}*/${javascript}` },
  ]) await expect(f.pages.tool("page-set", { ...input, javascript, vendorJavascript, ...patch }, f.caller)).rejects.toMatchObject({ code: "invalid" });
});
test("pause, resume, restart, owner replacement and rollback retain exact version ownership", async () => {
  const f = await fixture(); await f.pages.tool("page-set", input, f.caller);
  const first = await f.pages.get("alpha", "main");
  f.modules[0]!.status = "paused"; expect(await f.pages.list()).toEqual([]);
  await expect(f.pages.get("alpha", "main")).rejects.toMatchObject({ code: "conflict" });
  f.modules[0]!.status = "active"; expect((await f.pages.get("alpha", "main"))?.revision).toBe(first!.revision);
  f.modules[0]!.activeHash = "b";
  await f.pages.tool("page-set", { ...input, title: "B" }, { ...f.caller, hash: "b" });
  expect((await createPages(f.deps).get("alpha", "main"))?.title).toBe("B");
  f.modules[0]!.activeHash = "a";
  expect((await createPages(f.deps).get("alpha", "main"))?.revision).toBe(first!.revision);
  f.modules[0]!.id = "replacement"; expect(await f.pages.list()).toEqual([]); expect(await f.pages.get("alpha", "main")).toBeNull();
});
test("tool contract changes invalidate callbacks; editorial descriptions preserve them", async () => {
  const f = await fixture(); await f.pages.tool("page-set", input, f.caller);
  f.tools.get("read")!.inputSchema.description = "updated";
  expect(await f.pages.list()).toHaveLength(1);
  f.tools.get("read")!.inputSchema.required = [];
  expect(await f.pages.list()).toEqual([]);
  await expect(f.pages.get("alpha", "main")).rejects.toMatchObject({ code: "conflict" });
  f.tools.get("read")!.inputSchema.properties!["request-key"] = { type: "string" };
  await f.pages.tool("page-set", input, f.caller);
  expect((await f.pages.get("alpha", "main"))?.keyed).toEqual(["read"]);
});
test("contract fingerprints preserve property names and literal values that resemble schema annotations", async () => {
  const f = await fixture();
  for (const properties of [{ title: { type: "string" } }, { payload: { const: { description: "old" } } }]) {
    f.tools.get("read")!.inputSchema = { type: "object", properties };
    await f.pages.tool("page-set", input, f.caller);
    f.tools.get("read")!.inputSchema = { type: "object", properties: "title" in properties ? { title: { type: "number" } } : { payload: { const: { description: "new" } } } };
    await expect(f.pages.get("alpha", "main")).rejects.toMatchObject({ code: "conflict" });
  }
});
test("content registration requires a ref input and rejects other required parameters", async () => {
  const f = await fixture(), page = { ...input, content: { tool: "read" } };
  await expect(f.pages.tool("page-set", page, f.caller)).rejects.toMatchObject({ code: "conflict" });
  f.tools.get("read")!.inputSchema = { type: "object", properties: { ref: { type: "string", pattern: "^alpha/" } }, required: ["ref"] };
  await f.pages.tool("page-set", page, f.caller);
  expect((await f.pages.get("alpha", "main"))?.content).toEqual({ tool: "read" });
  f.tools.get("read")!.inputSchema.required = ["ref", "path"];
  await expect(f.pages.tool("page-set", page, f.caller)).rejects.toMatchObject({ code: "conflict" });
});
test("nested tool inputs remain JSON objects, and exact prefixes determine ownership", () => {
  expect(toolArguments('{"files":[{"path":"module.json","content":"{}"}]}')).toEqual({ files: [{ path: "module.json", content: "{}" }] });
  for (const value of ["[]", "null", '"text"', "1"]) expect(() => toolArguments(value)).toThrow("JSON 对象");
  expect(selectedTab("settings")).toBe("settings"); expect(selectedTab("settings", true)).toBe("overview");
  expect(toolsForModule([{ target: "pi.configure" }, { target: "pi-extra.read" }, { target: "other.pi" }] as Parameters<typeof toolsForModule>[0], "pi").map(tool => tool.target)).toEqual(["pi.configure"]);
});
test("lifecycle adapter preserves application ID, arguments and failures", async () => {
  const mapped: unknown[] = [], call = systemCall({ web: async (...args) => { mapped.push(args); return {}; }, tool: async () => ({}) });
  await call("$web.tools", { query: "a/b 中", audience: "user" });
  await call("$web.module-register", { id: "original/id", hash: "a".repeat(64) });
  expect(mapped).toEqual([["/tools?query=a%2Fb%20%E4%B8%AD&audience=user"], ["/modules/original%2Fid/register", { method: "POST", body: { hash: "a".repeat(64) } }]]);
  const failing = systemCall({ web: async () => { throw new Error("需先处置活动会话"); }, tool: async () => ({}) });
  await expect(failing("$web.module-remove", { id: "web" })).rejects.toThrow("活动会话");
  await expect(call("$web.install", {})).rejects.toThrow("未知系统操作");
});
