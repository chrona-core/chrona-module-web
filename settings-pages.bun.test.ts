import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createPages, pageErrors, type ModuleState } from "./pages";
const dirs: string[] = [];
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }); });
const javascript = "export default function mount() { return () => {}; }";
async function fixture() {
  const dataDir = await mkdtemp("/tmp/chrona-settings-pages-"); dirs.push(dataDir);
  const modules: ModuleState[] = [{ id: "owner-id", name: "fixture", status: "active", activeHash: "active" }];
  const tools = new Map([["read", { visibility: ["owner"], inputSchema: {}, moduleId: "owner-id" }]]);
  const deps = { dataDir, modules: async () => modules, tools: async () => tools };
  return { deps, modules, tools, caller: { kind: "module", module: "fixture", moduleId: "owner-id", hash: "active" }, input: { id: "preferences", title: "偏好设置", tools: ["read"], javascript } };
}
test("[WEB-075] simultaneous and restarted registration keeps the revision until assets or contracts change", async () => {
  const { deps, caller, input, tools, modules } = await fixture(), pages = createPages(deps);
  const [first, second] = await Promise.all([pages.tool("page-set", input, caller), pages.tool("page-set", input, caller)]);
  expect(second).toEqual(first);
  expect(await createPages(deps).tool("page-set", input, caller)).toEqual(first);
  const updated = { ...input, css: ".notes { display: block }" };
  const asset = await pages.tool("page-set", updated, caller);
  expect(asset).not.toEqual(first);
  tools.get("read")!.inputSchema = { type: "object", properties: { id: { type: "string" } } };
  expect(await pages.tool("page-set", updated, caller)).not.toEqual(asset);
  modules[0]!.activeHash = "next";
  await expect(pages.tool("page-set", updated, caller)).rejects.toMatchObject({ code: "conflict" });
});
test("legacy settings registrations are ignored while existing work pages load after restart", async () => {
  const { deps, caller, input } = await fixture();
  const pages = createPages(deps);
  await pages.tool("page-set", input, caller);
  const page = await pages.get("fixture", input.id);
  const saved = { pages: [{ ...page, id: "legacy", purpose: "settings" }, page] };
  await rm(`${deps.dataDir}/pages-v5.json`);
  await writeFile(`${deps.dataDir}/pages-v4.json`, JSON.stringify(saved));
  const restarted = createPages(deps);
  expect(await restarted.get("fixture", "legacy")).toBeNull();
  expect((await restarted.list()).map(page => page.id)).toEqual([input.id]);
});
test.each(["settings", null, "general", "Settings", {}, false])("invalid purpose %j is rejected without changing the registry", async purpose => {
  const { deps, caller, input } = await fixture(), pages = createPages(deps);
  expect(pageErrors({ ...input, purpose }).join()).toContain("purpose");
  await expect(pages.tool("page-set", { ...input, purpose }, caller)).rejects.toMatchObject({ code: "invalid" });
  expect(await pages.list()).toEqual([]);
});
test.each([
  { label: "description upgrade", moduleId: "owner-id", visible: true },
  { label: "owner replacement", moduleId: "replacement-id", visible: false },
])("settings navigation handles $label while retaining valid pages", async ({ moduleId, visible }) => {
  const { deps, caller, input, tools } = await fixture();
  const registry = createPages(deps);
  tools.set("stable", { ...tools.get("read")! });
  await registry.tool("page-set", input, caller);
  await registry.tool("page-set", { ...input, id: "stable", title: "有效页面", tools: ["stable"] }, caller);
  tools.set("read", { moduleId, visibility: ["owner"], inputSchema: { description: "Updated read description" } });
  const pages = createPages(deps);
  const settings = { module: "fixture", moduleId: "owner-id", id: input.id, title: input.title };
  const stable = { module: "fixture", moduleId: "owner-id", id: "stable", title: "有效页面" };
  expect(await pages.list()).toEqual(visible ? [settings, stable] : [stable]);
  if (visible) expect(await pages.get("fixture", input.id)).toMatchObject({ moduleId: "owner-id" });
  else await expect(pages.get("fixture", input.id)).rejects.toMatchObject({ code: "conflict" });
  expect(await pages.get("fixture", "stable")).toMatchObject({ tools: ["stable"] });
  // Listing preserves registrations so restoring the original tool identity restores navigation.
  tools.set("read", { moduleId: "owner-id", visibility: ["owner"], inputSchema: {} });
  expect(await pages.list()).toEqual([settings, stable]);
  expect(await pages.get("fixture", input.id)).toMatchObject({ moduleId: "owner-id" });
});
test("settings preserve active-owner and tool identity checks across pause, description upgrades and owner recreation", async () => {
  const { deps, caller, input, modules, tools } = await fixture(), pages = createPages(deps);
  await pages.tool("page-set", input, caller);
  modules[0]!.status = "paused";
  expect(await pages.list()).toEqual([]);
  await expect(pages.get("fixture", input.id)).rejects.toMatchObject({ code: "conflict" });
  await expect(pages.tool("page-set", input, caller)).rejects.toMatchObject({ code: "conflict" });
  modules[0]!.status = "active";
  tools.set("read", { ...tools.get("read")!, inputSchema: { description: "Updated read description" } });
  expect(await pages.get("fixture", input.id)).toMatchObject({ moduleId: "owner-id" });
  modules[0]!.id = "new-owner";
  expect(await pages.list()).toEqual([]);
  expect(await pages.get("fixture", input.id)).toBeNull();
  await expect(pages.tool("page-set", input, caller)).rejects.toMatchObject({ code: "conflict" });
});

test("one inventory reuses each app discovery, and subsequent reads revalidate tool identity", async () => {
  const { deps, caller, input, tools } = await fixture();
  let reads = 0;
  const pages = createPages({ ...deps, tools: async () => { reads++; return tools; } });
  await pages.tool("page-set", input, caller);
  await pages.tool("page-set", { ...input, id: "main" }, caller);
  reads = 0;
  expect(await pages.list()).toHaveLength(2);
  expect(reads).toBe(1);
  tools.set("read", { ...tools.get("read")!, moduleId: "replacement-id" });
  expect(await pages.list()).toEqual([]);
  expect(reads).toBe(2);
  await expect(pages.get("fixture", "main")).rejects.toMatchObject({ code: "conflict" });
  expect(reads).toBe(3);
});
