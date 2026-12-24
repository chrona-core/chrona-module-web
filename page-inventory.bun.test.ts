import { afterEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { createPages, type Deps, type ModuleState, type PageTool } from "./pages";

const dirs: string[] = [];
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }); });
const javascript = "export default function mount() { return () => {}; }";
const input = { id: "main", title: "Page", tools: ["read"], javascript };
async function fixture(register = true) {
  const dataDir = await mkdtemp("/tmp/chrona-page-inventory-"); dirs.push(dataDir);
  const modules: ModuleState[] = ["alpha", "beta"].map(name => ({ id: `${name}-id`, name, status: "active", activeHash: "approved" }));
  const tools = (module: string) => new Map<string, PageTool>([["read", { visibility: ["owner"], inputSchema: {}, moduleId: `${module}-id` }]]);
  const state = { discoveries: 0, moduleReads: 0, filteredReads: 0, fail: false, filteredFailure: false, moduleFailure: false,
    inventory: modules.map(module => ({ ...tools(module.name).get("read")!, target: `${module.name}.read` })) };
  const deps: Deps = { dataDir,
    modules: async () => { state.moduleReads++; if (state.moduleFailure) throw new Error("directory unavailable"); return modules; },
    tools: async module => { state.filteredReads++; if (state.filteredFailure) throw new Error("discovery unavailable"); return tools(module); },
    toolInventory: async () => { state.discoveries++; if (state.fail) throw new Error("discovery unavailable"); return state.inventory; },
  };
  const pages = createPages(deps);
  if (register) for (const module of ["alpha", "beta"]) {
    const caller = { kind: "module", module, moduleId: `${module}-id`, hash: "approved" };
    await pages.tool("page-set", input, caller);
    await pages.tool("page-set", { ...input, id: "second" }, caller);
  }
  state.filteredReads = 0; state.moduleReads = 0;
  return { dataDir, modules, state, deps, pages };
}

test('[FILES-103] selectable handlers share a suffix and disappear on deactivation', async () => {
  const {pages,modules}=await fixture(false);
  const match={slot:'files.open',extensions:['.csv'],modes:['preview','edit']};
  for (const {name:module,id:moduleId} of modules) {
    const caller={kind:'module',module,moduleId,hash:'approved'};
    await pages.tool('page-set',{...input,surface:'inline',match},caller);
    await expect(pages.tool('page-set',{...input,surface:'inline',match:{...match,extensions:['*']}},caller)).rejects.toThrow();
  }
  expect(await pages.list(true,'inline','files.open')).toHaveLength(2);
  modules[0]!.status='paused';
  expect(await pages.list(true,'inline','files.open')).toMatchObject([{module:'beta',match}]);
});

test("[WEB-026] inline registration requires a slot match and follows the active version", async () => {
  const f = await fixture(false);
  const caller = { kind: "module", module: "alpha", moduleId: "alpha-id", hash: "approved" };
  const match = { slot: "chat.markdown-code", language: "mermaid" };
  await expect(f.pages.tool("page-set", { ...input, surface: "inline" }, caller)).rejects.toThrow("匹配条件");
  await expect(f.pages.tool("page-set", { ...input, match }, caller)).rejects.toThrow("匹配条件");
  await expect(f.pages.tool("page-set", { ...input, surface: "inline", match }, { ...caller, hash: "stale" })).rejects.toThrow();
  const registered = await f.pages.tool("page-set", { ...input, surface: "inline", match }, caller);
  expect(await f.pages.list(true)).toEqual([]);
  expect(await f.pages.list(true, "modal")).toEqual([]);
  expect(await f.pages.list(true, "inline")).toMatchObject([{ ...registered, match, tools: ["read"] }]);
  expect(await f.pages.get("alpha", "main")).toMatchObject({ match, javascript });
  f.modules[0]!.status = "paused";
  expect(await f.pages.list(true, "inline")).toEqual([]);
});

test("[WEB-062] preserves legacy registrations and validates localized launcher metadata", async () => {
  const f = await fixture();
  const previous = `${f.dataDir}/pages-v3.json`, current = `${f.dataDir}/pages-v5.json`;
  const { pages: saved } = JSON.parse(await readFile(current, "utf8"));
  await writeFile(previous, JSON.stringify({ pages: saved.map(({ resources, ...page }: Record<string, unknown>) => ({ ...page, javascript })) }));
  await rm(current);
  const original = await readFile(previous, "utf8"), pages = createPages(f.deps);
  expect(await pages.list()).toHaveLength(4);
  const caller = { kind: "module", module: "alpha", moduleId: "alpha-id", hash: "approved" };
  for (const localizations of [{ fr: { title: "Page" } }, { en: { title: " " } }, { "zh-CN": { description: "字".repeat(161) } }]) {
    await expect(pages.tool("page-set", { ...input, localizations }, caller)).rejects.toThrow();
  }
  const localizations = { "zh-CN": { title: "示例页面" }, en: { description: "English description" } };
  await pages.tool("page-set", { ...input, description: "Default description", localizations }, caller);
  const restarted = createPages(f.deps);
  expect(await restarted.get("alpha", "main")).toMatchObject({ title: "Page", description: "Default description", localizations });
  expect(await restarted.list()).toContainEqual({ module: "alpha", moduleId: "alpha-id", id: "main", title: "Page", description: "Default description", localizations });
  expect(await readFile(previous, "utf8")).toBe(original);
});

test("[WEB-070] Workspace and Chat slot registrations require their matching surface and permit multiple inline contributors", async () => {
  const f = await fixture(false);
  const caller = { kind: "module", module: "alpha", moduleId: "alpha-id", hash: "approved" };
  const match = { slot: "chat.file-preview" };
  await expect(f.pages.tool("page-set", { ...input, surface: "inline", match }, caller)).rejects.toThrow("匹配条件");
  await expect(f.pages.tool("page-set", { ...input, surface: "modal", match: { slot: "chat.markdown-table" } }, caller)).rejects.toThrow("匹配条件");
  await expect(f.pages.tool("page-set", { ...input, surface: "modal", match: { ...match, tool: "read" } }, caller)).rejects.toThrow();
  const modal = await f.pages.tool("page-set", { ...input, surface: "modal", match }, caller);
  expect(await f.pages.list(true, "modal", "chat.file-preview")).toMatchObject([{ ...modal, match }]);
  const slots = ["workspace.sidebar", "chat.markdown-table", "chat.composer-footer", "chat.turn-footer", "chat.model-output-footer", "chat.floating-actions"];
  for (const slot of slots) {
    await f.pages.tool("page-set", { ...input, id: slot.split(".")[1], surface: "inline", match: { slot } }, caller);
  }
  await f.pages.tool("page-set", { ...input, surface: "inline", match: { slot: "chat.composer-footer" } },
    { ...caller, module: "beta", moduleId: "beta-id" });
  expect(await f.pages.list(true, "inline")).toHaveLength(7);
  expect(await f.pages.list(true, "inline", "workspace.sidebar")).toMatchObject([{ module: "alpha", id: "sidebar" }]);
  f.modules[0]!.activeHash = "next";
  expect(await f.pages.list(true, "modal", "chat.file-preview")).toEqual([]);
  expect(await f.pages.list(true, "inline")).toMatchObject([{ module: "beta", match: { slot: "chat.composer-footer" } }]);
});

test('[CHAT-077] chat actions require a modal and a valid command name', async () => {
  const f = await fixture(false);
  const caller = { kind: 'module', module: 'alpha', moduleId: 'alpha-id', hash: 'approved' };
  const match = { slot: 'chat.commands', command: 'weekly', conversationAction: true };
  for (const surface of ['inline', 'page']) {
    await expect(f.pages.tool('page-set', { ...input, surface, match }, caller)).rejects.toThrow();
  }
  for (const command of ['', '/weekly', 'two words', 'bad/path']) {
    await expect(f.pages.tool('page-set', { ...input, surface: 'modal', match: { ...match, command } }, caller)).rejects.toThrow();
  }
  await f.pages.tool('page-set', { ...input, surface: 'modal', match }, caller);
  await f.pages.tool('page-set', { ...input, id: 'notes', surface: 'modal', match: { slot: 'chat.conversation-actions' } }, caller);
  expect(await f.pages.list(true, 'modal')).toHaveLength(2);
  f.modules[0]!.activeHash = 'next';
  expect(await f.pages.list(true, 'modal')).toEqual([]);
});

test("[WEB-064] apps tab registration is strict and the default inventory checks current activity and tools", async () => {
  const f = await fixture(false);
  const caller = { kind: "module", module: "alpha", moduleId: "alpha-id", hash: "approved" };
  const match = { slot: "apps.tab" };
  const localizations = { en: { title: "Browse reports", description: "Read reports." }, "zh-CN": { title: "浏览报告", description: "读取报告。" } };
  const contribution = { ...input, match, localizations, icon: "folder-open", description: "Default description" };
  for (const surface of ["modal", "inline"]) {
    await expect(f.pages.tool("page-set", { ...contribution, surface }, caller)).rejects.toMatchObject({ code: "invalid" });
  }
  await expect(f.pages.tool("page-set", { ...contribution, match: { ...match, language: "en" } }, caller)).rejects.toMatchObject({ code: "invalid" });
  const implicit = await f.pages.tool("page-set", contribution, caller);
  const explicit = await f.pages.tool("page-set", { ...contribution, id: "explicit", surface: "page" }, caller);
  const metadata = { module: "alpha", moduleId: "alpha-id", title: "Page", match, localizations, icon: "folder-open", description: "Default description" };
  expect(await f.pages.list()).toEqual([{ ...metadata, ...implicit }, { ...metadata, ...explicit }]);
  const restarted = createPages(f.deps);
  expect(await restarted.list(true)).toMatchObject([{ ...metadata, ...implicit }, { ...metadata, ...explicit, surface: "page" }]);
  expect(await restarted.list(true, "modal")).toEqual([]);
  expect(await restarted.list(true, "inline")).toEqual([]);
  expect(await restarted.get("alpha", "main")).toMatchObject({ ...implicit, match, javascript });

  f.modules[0]!.status = "paused";
  expect(await restarted.list(true)).toEqual([]);
  await expect(restarted.tool("page-set", contribution, caller)).rejects.toMatchObject({ code: "conflict" });
  f.modules[0]!.status = "active";
  f.modules[0]!.activeHash = "next";
  expect(await restarted.list(true)).toEqual([]);
  f.modules[0]!.activeHash = "approved";
  expect(await restarted.list()).toHaveLength(2);
  f.state.inventory[0]!.inputSchema = { properties: { text: { type: "string" } } };
  expect(await restarted.list(true)).toEqual([]);
});

test("navigation discovers all apps once per operation while individual page reads keep filtered discovery", async () => {
  const f = await fixture();
  expect((await f.pages.list()).map(page => `${page.module}/${page.id}`)).toEqual(["alpha/main", "alpha/second", "beta/main", "beta/second"]);
  expect(f.state).toMatchObject({ discoveries: 1, moduleReads: 1, filteredReads: 0 });
  await Promise.all([f.pages.list(), f.pages.list()]);
  expect(f.state).toMatchObject({ discoveries: 3, moduleReads: 3, filteredReads: 0 });
  expect(await f.pages.get("alpha", "main")).toMatchObject({ moduleId: "alpha-id", tools: ["read"] });
  expect(f.state).toMatchObject({ discoveries: 3, moduleReads: 4, filteredReads: 1 });
});

test("next navigation read rechecks visibility, exact prefixes and identities while permitting description upgrades", async () => {
  const f = await fixture();
  expect(await f.pages.list()).toHaveLength(4);
  const alpha = f.state.inventory[0]!;
  f.state.inventory = [f.state.inventory[1]!, { ...alpha, target: "alpha-extra.read" }, { ...alpha, target: "other.alpha" }];
  expect((await f.pages.list()).map(page => page.module)).toEqual(["beta", "beta"]);
  f.state.inventory.push({ ...alpha, moduleId: "replacement-id" });
  expect(await f.pages.list()).toHaveLength(2);
  f.state.inventory[f.state.inventory.length - 1] = { ...alpha, inputSchema: { description: "Updated read description" } };
  expect(await f.pages.list()).toHaveLength(4);
  f.state.inventory[f.state.inventory.length - 1] = alpha;
  expect(await f.pages.list()).toHaveLength(4);
  expect(f.state.discoveries).toBe(5);
  expect(JSON.parse(await readFile(`${f.dataDir}/pages-v5.json`, "utf8")).pages).toHaveLength(4);
});

test("complete module inventory alone controls pruning even when tool discovery omits an owner", async () => {
  const f = await fixture();
  f.state.inventory = [];
  expect(await f.pages.list()).toEqual([]);
  expect(JSON.parse(await readFile(`${f.dataDir}/pages-v5.json`, "utf8")).pages).toHaveLength(4);
  f.modules.splice(0, 1);
  expect(await f.pages.list()).toEqual([]);
  const saved = JSON.parse(await readFile(`${f.dataDir}/pages-v5.json`, "utf8"));
  expect(saved.pages).toHaveLength(4);
  f.state.inventory = [{ target: "beta.read", visibility: ["owner"], inputSchema: {}, moduleId: "beta-id" }];
  expect(await createPages(f.deps).list()).toHaveLength(2);
});

test("discovery and authoritative inventory failures fail closed and never erase registrations", async () => {
  const f = await fixture(), before = await readFile(`${f.dataDir}/pages-v5.json`, "utf8");
  f.state.fail = true; f.state.filteredFailure = true;
  await expect(f.pages.list()).rejects.toThrow("discovery unavailable");
  expect(f.state).toMatchObject({ discoveries: 1, filteredReads: 2 });
  expect(await readFile(`${f.dataDir}/pages-v5.json`, "utf8")).toBe(before);
  f.state.moduleFailure = true;
  await expect(f.pages.list()).rejects.toThrow("directory unavailable");
  expect(f.state.discoveries).toBe(1);
  expect(await readFile(`${f.dataDir}/pages-v5.json`, "utf8")).toBe(before);
  f.state.fail = false; f.state.filteredFailure = false; f.state.moduleFailure = false;
  expect(await f.pages.list()).toHaveLength(4);
  expect(f.state.discoveries).toBe(2);
});

test("empty or paused navigation never starts discovery", async () => {
  const empty = await fixture(false);
  expect(await empty.pages.list()).toEqual([]);
  expect(empty.state.discoveries).toBe(0);
  const paused = await fixture();
  paused.modules.forEach(module => { module.status = "paused"; });
  expect(await paused.pages.list()).toEqual([]);
  expect(paused.state.discoveries).toBe(0);
  paused.modules[0]!.status = "active";
  expect(await paused.pages.list()).toHaveLength(2);
  expect(paused.state.discoveries).toBe(1);
});

test("Web page wiring reads the callable tool directory through its existing SDK caller", async () => {
  const f = await fixture(false), requests: { target: string; args: Record<string, unknown> }[] = [];
  const sdk = { paths: { data: f.dataDir }, dependencies: {} as Record<string, string>,
    async call(target: string, args: Record<string, unknown>) {
      expect(this).toBe(sdk);
      requests.push({ target, args: { ...args } });
      if (target === "modules.list") return args.cursor ? { items: [f.modules[1]], nextCursor: null } : { items: [f.modules[0]], nextCursor: "modules-next" };
      if (target !== "modules.tools") throw new Error(`Unexpected ${target}`);
      expect(args.audience).toBeUndefined();
      const item = (module: string) => ({ target: { moduleId: `${module}-id`, tool: "read" }, label: `${module}.read`,
        moduleId: `${module}-id`, visibility: ["owner"], inputSchema: {} });
      if (args.query) return { items: [item(String(args.query))], nextCursor: null };
      return args.cursor ? { items: [item("beta")], nextCursor: null } : { items: [item("alpha")], nextCursor: "tools-next" };
    },
  };
  // Evaluate the real callbacks and shared SDK helpers without starting Web's server or timers.
  const entry = await Bun.file(new URL("./index.ts", import.meta.url)).text();
  const helpers = (await Bun.file(new URL("../Chrona/packages/app-sdk/helpers.ts", import.meta.url)).text())
    .replace(/^export /gm, "");
  const call = entry.slice(entry.indexOf("const call ="), entry.indexOf("\nconst STATUS"));
  const pages = entry.slice(entry.indexOf("const pages = createPages("), entry.indexOf('\non("tool"'));
  const script = new Bun.Transpiler({ loader: "ts" }).transformSync(`${helpers}\nconst applicationCall = createApplicationCall((target, args, options) => chrona.call(target, args, options), () => chrona.dependencies);\n${call}\n${pages}\nglobalThis.wiredPages = pages;`);
  const wired = runInNewContext(`${script}\nglobalThis.wiredPages;`, { chrona: sdk, workspace: f.dataDir, createPages, createMaterialAdmission: () => ({}) }) as ReturnType<typeof createPages>;
  for (const module of ["alpha", "beta"]) await wired.tool("page-set", input, { kind: "module", module, moduleId: `${module}-id`, hash: "approved" });
  requests.length = 0;
  expect((await wired.list()).map(page => page.module)).toEqual(["alpha", "beta"]);
  expect(requests.map(request => request.target)).toEqual(["modules.list", "modules.list", "modules.tools", "modules.tools"]);
  expect(requests[3]!.args).toEqual({ cursor: "tools-next", detail: true });
  expect(sdk.dependencies).toEqual({});
  requests.length = 0;
  expect(await wired.get("beta", "main")).toMatchObject({ moduleId: "beta-id" });
  expect(requests.at(-1)).toEqual({ target: "modules.tools", args: { query: "beta", detail: true } });
});

test("shared discovery preserves executable page version and revision pins", async () => {
  const f = await fixture(false), caller = { kind: "module", module: "alpha", moduleId: "alpha-id", hash: "approved" };
  await f.pages.tool("page-set", input, caller);
  const original = await f.pages.get("alpha", "main");
  f.modules[0]!.activeHash = "new-approved";
  expect(await f.pages.list()).toEqual([]);
  await f.pages.tool("page-set", { ...input, title: "New" }, { ...caller, hash: "new-approved" });
  expect((await f.pages.get("alpha", "main"))?.title).toBe("New");
  f.modules[0]!.activeHash = "approved";
  expect((await f.pages.get("alpha", "main"))?.revision).toBe(original!.revision);
  f.state.inventory[0]!.moduleId = "replacement-id";
  expect(await f.pages.list()).toEqual([]);
});

test("unrelated oversized inventory falls back to current filtered discovery once per page owner", async () => {
  const f = await fixture();
  f.deps.toolInventory = async () => { f.state.discoveries++; throw new Error("A list item exceeds the output bound"); };
  expect(await f.pages.list()).toHaveLength(4);
  expect(f.state).toMatchObject({ discoveries: 1, filteredReads: 2 });
  f.deps.tools = async module => new Map([["read", { visibility: ["owner"], inputSchema: { description: "Updated read description" }, moduleId: `${module}-id` }]]);
  expect(await f.pages.list()).toHaveLength(4);
  expect(f.state.discoveries).toBe(2);
  f.deps.tools = async () => new Map();
  expect(await f.pages.list()).toEqual([]);
  expect(f.state.discoveries).toBe(3);
});

 test("new registrations preserve the previous page format for rollback", async () => {
  const f = await fixture(false), previous = JSON.stringify({ pages: [{ id: "legacy", spec: { type: "text" } }] });
  await writeFile(`${f.dataDir}/pages.json`, previous);
  expect(await f.pages.list()).toEqual([]);
  await f.pages.tool("page-set", input, { kind: "module", module: "alpha", moduleId: "alpha-id", hash: "approved" });
  expect(await createPages(f.deps).get("alpha", "main")).toMatchObject({ javascript });
  expect(await readFile(`${f.dataDir}/pages.json`, "utf8")).toBe(previous);
});
