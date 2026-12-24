import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { readItems } from "chrona";
import { parse } from "es-module-lexer/js";
import { z } from "zod";
import { importedNames, inlineReact, pageCustomCssLimit, pageJavascriptLimit, runtimeImports } from "./runtime-map";
import { additiveInlineSlots, type PageMatch } from "./extension-slots";
import { isDeepStrictEqual } from "node:util";
import { createPageResources, pageResources, vendorBundle, vendorJavascriptFile } from "./page-resources";
export { vendorJavascriptFile } from "./page-resources";

export type Caller = { kind: string; module?: string; moduleId?: string; hash?: string };
export type ModuleState = { id: string; name: string; status: string; activeHash: string | null };
type Schema = { properties?: Record<string, unknown>; required?: string[]; [key: string]: unknown };
export type PageTool = { readOnly?: boolean; inputSchema: Schema; moduleId: string; visibility?: readonly string[]; agentCallable?: boolean };
type InventoryTool = PageTool & { target: string | { moduleId: string; tool: string }; label?: string };
export type Deps = { dataDir: string; moduleDir?: string; modules: () => Promise<ModuleState[]>; tools: (module: string) => Promise<Map<string, PageTool>>; toolInventory?: () => Promise<InventoryTool[]>; now?: () => Date };
const slug = z.string().regex(/^[a-z][a-z0-9-]{0,40}$/);
const pageMatch = z.discriminatedUnion("slot", [
  z.object({ slot: z.literal('files.open'), extensions: z.array(z.string().regex(/^\.[a-z0-9_+-]{1,64}$/)).min(1).max(128),
    modes: z.array(z.enum(['preview', 'edit'])).min(1).max(2) }).strict(),
  z.object({ slot: z.literal("chat.commands"), command: slug, conversationAction: z.boolean().optional() }).strict(),
  z.object({ slot: z.literal("chat.conversation-actions") }).strict(),
  z.object({ slot: z.literal("chat.markdown-code"), language: z.string().regex(/^[a-z0-9_+-]{1,64}$/) }).strict(),
  z.object({ slot: z.literal("chat.tool-result"), tool: z.string().regex(/^[a-zA-Z0-9_.:-]{1,200}$/) }).strict(),
  z.object({ slot: z.enum(["chat.markdown-table", ...additiveInlineSlots, "workspace.sidebar", "files.workspace", "chat.file-preview", "apps.tab", "apps.home"]) }).strict(),
]) satisfies z.ZodType<PageMatch>;
const pageTitle = z.string().trim().min(1).max(80);
const pageDescription = z.string().trim().min(1).max(160);
const pageTranslation = z.object({ title: pageTitle, description: pageDescription }).partial().strict();
export const pageDefinition = z.object({
  id: slug, title: pageTitle,
  layout: z.enum(["document", "workspace"]).default("document"),
  surface: z.enum(["page", "modal", "inline"]).optional(),
  match: pageMatch.optional(),
  description: z.string().trim().max(160).optional(), icon: slug.optional(),
  localizations: z.object({ en: pageTranslation.optional(), "zh-CN": pageTranslation.optional() }).strict().optional(),
  javascript: z.string().min(1), css: z.string().optional(), vendorCss: z.string().optional(),
  vendorJavascript: z.record(z.string().regex(vendorJavascriptFile), z.string().min(1)).optional(),
  props: z.record(z.string(), z.unknown()).default({}),
  tools: z.array(slug).refine(items => new Set(items).size === items.length, "Duplicate tools").default([]),
  content: z.object({ tool: slug }).strict().optional(),
  transfer: z.object({ tool: slug }).strict().optional(),
}).strict();
const storedPage = pageDefinition.extend({ module: slug, moduleId: z.string().min(1), hash: z.string().min(1), revision: z.string().min(1), contracts: z.record(z.string(), z.string()), keyed: z.array(z.string()), updatedAt: z.string() }).strict();
export type Page = z.infer<typeof storedPage>;
const pageRecord = storedPage.omit({ javascript: true, css: true, vendorCss: true, vendorJavascript: true }).extend({ resources: pageResources });
type PageRecord = z.infer<typeof pageRecord>;
type Definition = z.infer<typeof pageDefinition>;
type Args = Record<string, unknown>;
export class PageRejection extends Error {
  constructor(message: string, readonly code = "invalid") { super(message); }
}
const stale = () => new PageRejection("页面或工具已变化，请重新打开页面", "conflict");
function contractShape(value: unknown, schema = true, properties = false): unknown {
  if (Array.isArray(value)) return value.map(item => contractShape(item, schema));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !schema || !["description", "title", "examples", "$schema"].includes(key))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, child]) => [key, contractShape(child,
      properties || schema && ["items", "prefixItems", "allOf", "anyOf", "oneOf", "not", "if", "then", "else", "contains", "additionalProperties", "unevaluatedProperties", "propertyNames"].includes(key),
      schema && ["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"].includes(key))]));
}
const fingerprint = (schema: Schema) => createHash("sha256").update(JSON.stringify(contractShape(schema))).digest("hex");

type RuntimeExports = ReadonlyMap<string, ReadonlySet<string>>;
async function readRuntimeExports(root: string): Promise<RuntimeExports> {
  return new Map(await Promise.all(Object.entries(runtimeImports).map(async ([specifier, path]) => {
    const [, exports] = parse(await readFile(join(root, path), "utf8"));
    return [specifier, new Set(exports.map(item => item.n))] as const;
  })));
}

/** Validate executable source without evaluating app code in the server. */
export function pageErrors(input: unknown, runtime?: RuntimeExports): string[] {
  const result = parsePage(input, runtime);
  return Array.isArray(result) ? result : [];
}
function parsePage(input: unknown, runtime?: RuntimeExports): Definition | string[] {
  const parsed = pageDefinition.safeParse(input);
  if (!parsed.success) return parsed.error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`);
  const { surface, match, javascript, css, vendorCss, vendorJavascript = {} } = parsed.data;
  const matchSurface = match?.slot === "apps.tab" || match?.slot === "apps.home" ? "page" : match?.slot === "chat.file-preview" || match?.slot === "chat.commands" || match?.slot === "chat.conversation-actions" ? "modal" : "inline";
  if (match ? (surface ?? "page") !== matchSurface : surface === "inline") {
    return ["组件必须声明与呈现类型对应的匹配条件"];
  }
  if (Buffer.byteLength(javascript) > pageJavascriptLimit) return ["页面 JavaScript 不得超过 256 KiB"];
  if (Buffer.byteLength(css ?? "") > pageCustomCssLimit) return ["模块自写 CSS 不得超过 64 KiB"];
  if (vendorCss && /@(?:import|scope)\b/i.test(vendorCss)) return ["第三方 CSS 须在 Web 限定作用域前完成打包"];
  const allowed = new Set([...Object.keys(runtimeImports), ...Object.keys(vendorJavascript).map(name => `./${name}`)]);
  try {
    const transpiler = new Bun.Transpiler({ loader: "js" });
    for (const text of [javascript, ...Object.values(vendorJavascript)]) {
      if (inlineReact.test(text)) return ["页面不得内联 React 或 ReactDOM"];
      const source = transpiler.scan(text);
      const [imports] = parse(text);
      if ((text === javascript && !source.exports.includes("default")) || source.imports.some(item => !allowed.has(item.path)) || imports.some(item => item.d !== -2 && (!item.n || !allowed.has(item.n)))) return ["页面须默认导出 React 组件，且只可导入已登记依赖与 Chrona 共享运行时"];
      for (const item of imports) {
        const exports = item.d === -1 && item.n && runtime?.get(item.n);
        if (!exports) continue;
        const names = importedNames(text.slice(item.ss, item.s - 1));
        const missing = names.filter(name => !exports.has(name));
        if (missing.length) return [`${item.n} does not export ${missing.join(", ")}`];
      }
    }
  } catch (error) {
    console.error(JSON.stringify({ component: "web", event: "invalid_page_source", error: String(error) }));
    return ["页面 JavaScript 无效"];
  }
  return parsed.data;
}
export function pageToolNames(page: Pick<Page, "tools" | "content" | "transfer">) {
  return [...new Set([...page.tools, ...(page.content ? [page.content.tool] : []), ...(page.transfer ? [page.transfer.tool] : [])])];
}
function owner(caller: Caller | undefined, modules: ModuleState[]) {
  if (caller?.kind !== "module" || !caller.module || !caller.moduleId || !caller.hash) throw new PageRejection("只有身份和版本完整的应用可以登记页面", "forbidden");
  if (!modules.some(item => item.id === caller.moduleId && item.name === caller.module && item.status === "active" && item.activeHash === caller.hash)) throw stale();
  return { module: caller.module, moduleId: caller.moduleId, hash: caller.hash };
}
function toolContracts(page: Pick<PageRecord, "moduleId" | "tools" | "content" | "transfer">, tools: Map<string, PageTool>) {
  return Object.fromEntries(pageToolNames(page).map(name => {
    const tool = tools.get(name);
    if (!tool || tool.moduleId !== page.moduleId) throw new PageRejection(`应用没有可供 Web 调用的工具 ${name}`, "conflict");
    const transfer = page.transfer?.tool === name;
    if (transfer ? tool.visibility?.length !== 1 || tool.visibility[0] !== "modules" || tool.agentCallable !== false
      : !tool.visibility?.includes("owner")) throw new PageRejection(`应用没有可供 Web 调用的工具 ${name}`, "conflict");
    const ref = tool.inputSchema.properties?.ref;
    if (page.content?.tool === name && (!ref || typeof ref !== "object" || !("type" in ref) || ref.type !== "string" || tool.inputSchema.required?.some(key => key !== "ref"))) throw new PageRejection(`内容工具 ${name} 必须接受 {ref}，不能要求其他参数`, "conflict");
    if (transfer && (!ref || typeof ref !== "object" || !("type" in ref) || ref.type !== "string" || !tool.inputSchema.properties?.action ||
      tool.inputSchema.required?.some(key => key !== "ref" && key !== "action") || page.tools.includes(name) || page.content?.tool === name)) {
      throw new PageRejection(`File transfer tool ${name} must accept {action, ref} and be separate from browser-callable tools`, "conflict");
    }
    return [name, fingerprint(tool.inputSchema)];
  }));
}
function indexTools(items: InventoryTool[]) {
  const directory = new Map<string, Map<string, PageTool>>();
  for (const item of items) {
    const label = item.label ?? (typeof item.target === "string" ? item.target : "");
    const dot = label.indexOf(".");
    if (dot < 1) continue;
    const module = label.slice(0, dot);
    if (!directory.has(module)) directory.set(module, new Map());
    directory.get(module)!.set(label.slice(dot + 1), item);
  }
  return directory;
}
export function pageDirectory(call: (target: string, args: Args) => Promise<unknown>) {
  return {
    modules: () => readItems<ModuleState>(call, "modules.list"),
    toolInventory: () => readItems<InventoryTool>(call, "modules.tools", { detail: true }),
    async tools(module: string) {
      const items = await readItems<InventoryTool>(call, "modules.tools", { query: module, detail: true });
      return indexTools(items).get(module) ?? new Map<string, PageTool>();
    },
  };
}
/** One inventory per navigation, including when multiple pages belong to the same app. */
function listTools(deps: Deps): Deps["tools"] {
  const cache = new Map<string, ReturnType<Deps["tools"]>>();
  let inventory: Promise<ReturnType<typeof indexTools> | undefined> | undefined;
  async function lookup(module: string) {
    if (!deps.toolInventory) return deps.tools(module);
    const directory = await (inventory ??= deps.toolInventory().then(indexTools, error => {
      console.error(JSON.stringify({ component: "web", event: "page_inventory_failed", error: String(error) }));
      return undefined;
    }));
    return directory ? directory.get(module) ?? new Map<string, PageTool>() : deps.tools(module);
  }
  return module => {
    if (!cache.has(module)) cache.set(module, lookup(module));
    return cache.get(module)!;
  };
}
export function createPages(deps: Deps) {
  const file = join(deps.dataDir, "pages-v5.json");
  const resources = createPageResources(deps.dataDir);
  let loaded: Promise<PageRecord[]> | undefined, pending: Promise<unknown> = Promise.resolve(), readers: Promise<unknown> = Promise.resolve();
  let runtime: Promise<RuntimeExports> | undefined;
  async function loadFromDisk() {
    for (const version of [5, 4, 3]) {
      let contents: string;
      try { contents = await readFile(join(deps.dataDir, `pages-v${version}.json`), "utf8"); }
      catch (error) { if ((error as { code?: string }).code === "ENOENT") continue; throw error; }
      const saved = z.strictObject({ pages: z.unknown().array() }).parse(JSON.parse(contents));
      if (version === 5) return saved.pages.map(page => pageRecord.parse(page));
      const pages = await Promise.all(saved.pages.filter(page => !page || typeof page !== "object" || !("purpose" in page) || page.purpose !== "settings").map(async page => {
        const { javascript, css, vendorCss, vendorJavascript, ...metadata } = storedPage.parse(page);
        return { ...metadata, resources: await resources.store({ javascript, css, vendorCss, vendorJavascript }) };
      }));
      await save(pages);
      return pages;
    }
    return [];
  }
  function load() {
    return loaded ??= loadFromDisk().catch(error => { loaded = undefined; throw error; });
  }
  async function save(pages: PageRecord[]) {
    await mkdir(deps.dataDir, { recursive: true });
    await writeFile(`${file}.tmp`, JSON.stringify({ pages }), { mode: 0o600 });
    await rename(`${file}.tmp`, file);
    loaded = Promise.resolve(pages);
  }
  function read<T>(work: () => Promise<T>) {
    const result = pending.then(work);
    readers = Promise.allSettled([readers, result]).then(() => undefined); return result;
  }
  function exclusive<T>(work: () => Promise<T>) {
    const result = Promise.allSettled([pending, readers]).then(work);
    pending = result.then(() => undefined, error => { console.error(JSON.stringify({ component: "web", event: "page_mutation_failed", error: String(error) })); });
    readers = Promise.resolve(); return result;
  }
  async function modules() {
    return z.array(z.object({ id: z.string(), name: z.string(), status: z.string(), activeHash: z.string().nullable() })).parse(await deps.modules());
  }
  async function validate(page: PageRecord, states: ModuleState[], tools = deps.tools) {
    if (!states.some(item => item.id === page.moduleId && item.name === page.module && item.status === "active" && item.activeHash === page.hash)) throw stale();
    const current = await tools(page.module);
    if (JSON.stringify(toolContracts(page, current)) !== JSON.stringify(page.contracts)) throw stale();
    return current;
  }
  async function register(args: Args, caller: Caller | undefined) {
    const identity = owner(caller, await modules());
    const exports = deps.moduleDir ? await (runtime ??= readRuntimeExports(deps.moduleDir).catch(error => { runtime = undefined; throw error; })) : undefined;
    const definition = parsePage(args, exports);
    if (Array.isArray(definition)) throw new PageRejection(definition.join("；"));
    const current = await deps.tools(identity.module);
    const contracts = toolContracts({ ...definition, ...identity }, current);
    const all = await load(), others = all.filter(page => !(page.moduleId === identity.moduleId && page.hash === identity.hash && page.id === definition.id));
    const sameVersion = others.filter(page => page.moduleId === identity.moduleId && page.hash === identity.hash);
    if (sameVersion.length >= 20) throw new PageRejection("每个应用版本最多 20 个页面");
    const { javascript, css, vendorCss, vendorJavascript, ...metadata } = definition;
    const existing = all.find(page => page.moduleId === identity.moduleId && page.hash === identity.hash && page.id === definition.id);
    const next = { ...metadata, ...identity, contracts,
      resources: await resources.store({ javascript, css, vendorCss, vendorJavascript }),
      keyed: pageToolNames(definition).filter(name => Object.hasOwn(current.get(name)!.inputSchema.properties ?? {}, "request-key")),
    };
    owner(caller, await modules());
    if (existing && isDeepStrictEqual(existing, { ...next, revision: existing.revision, updatedAt: existing.updatedAt })) {
      return { id: existing.id, revision: existing.revision };
    }
    const page: PageRecord = { ...next, revision: crypto.randomUUID(), updatedAt: (deps.now?.() ?? new Date()).toISOString() };
    await save([...others, page]);
    return { id: page.id, revision: page.revision };
  }
  async function activePage(module: string, id: string) {
    const states = await modules(), registered = await load();
    const active = states.find(item => item.name === module && item.status === "active");
    const page = registered.find(page => page.module === module && page.moduleId === active?.id && page.hash === active.activeHash && page.id === id);
    if (!page) {
      if (registered.some(page => page.module === module && page.moduleId === states.find(item => item.name === module)?.id && page.id === id)) throw stale();
      return null;
    }
    await validate(page, states);
    return page;
  }
  return {
    tool(name: string, args: Args, caller: Caller | undefined) { return exclusive(async () => {
      if (name === "catalog") return describeCatalog({ sdk: args.sdk === true, moduleDir: deps.moduleDir });
      if (name === "page-set") return register(args, caller);
      const identity = owner(caller, await modules());
      const own = (page: PageRecord) => page.moduleId === identity.moduleId && page.hash === identity.hash;
      if (name === "page-remove") {
        const all = await load(), next = all.filter(page => !(own(page) && page.id === args.id));
        if (next.length !== all.length) await save(next);
        return { removed: next.length !== all.length };
      }
      if (name === "pages") return { items: (await load()).filter(own).map(({ id, title, description, icon, updatedAt }) => ({ id, title, description, icon, updatedAt })) };
      throw new PageRejection(`Unknown tool ${name}`, "not_found");
    }); },
    missing(app: ModuleState, ids: string[]) { return read(async () => {
      const registered = await load();
      return ids.filter(id => !registered.some(page => page.id === id && page.moduleId === app.id && page.hash === app.activeHash));
    }); },
    list(withRevision = false, surface: "page" | "modal" | "inline" = "page", slot?: PageMatch["slot"]) { return read(async () => {
      const states = await modules(), tools = listTools(deps);
      const candidates = (await load()).filter(page => (page.surface ?? "page") === surface && (!slot || page.match?.slot === slot));
      const results = await Promise.allSettled(candidates.map(async page => {
        let current;
        try { current = await validate(page, states, tools); }
        catch (error) { if ((error as { code?: string }).code === "conflict") return null; throw error; }
        const { resources: { css, vendorCss, vendorJavascript }, contracts, ...metadata } = page;
        if (withRevision) return { ...metadata, reads: page.tools.filter(name => current.get(name)?.readOnly && !page.keyed.includes(name)), hasStyle: Boolean(css || vendorCss), ...(vendorJavascript && Object.keys(vendorJavascript).length ? { hasVendorJavascript: true } : {}) };
        const { module, moduleId, id, title, description, localizations, icon, match, revision } = page;
        return { module, moduleId, id, title, ...(description ? { description } : {}), ...(localizations ? { localizations } : {}), ...(icon ? { icon } : {}),
          ...(match?.slot === "apps.tab" || match?.slot === "apps.home" ? { match, revision } : {}) };
      }));
      return results.flatMap(result => { if (result.status === "rejected") throw result.reason; return result.value ? [result.value] : []; });
    }); },
    get(module: string, id: string) { return read(async (): Promise<Page | null> => {
      const page = await activePage(module, id);
      if (!page) return null;
      const { resources: assets, ...metadata } = page;
      return { ...metadata, ...await resources.readAll(assets) };
    }); },
    getActive(module: string, id: string) { return read(() => activePage(module, id)); },
    binding(module: string, id: string, revision: string) { return read(async () => {
      const page = await activePage(module, id);
      return page?.revision === revision ? page : null;
    }); },
    vendor(bundle: string, name: string) { return read(async () => {
      const states = await modules(), tools = listTools(deps);
      for (const page of await load()) {
        const vendors = page.resources.vendorJavascript;
        if (!vendors || !Object.hasOwn(vendors, name) || vendorBundle(vendors) !== bundle) continue;
        try { await validate(page, states, tools); }
        catch (error) { if ((error as { code?: string }).code === "conflict") continue; throw error; }
        return { javascript: await resources.read(vendors[name]!), vendors };
      }
      return null;
    }); },
    readResource: resources.read,
  };
}
export async function describeCatalog(options: { sdk?: boolean; moduleDir?: string } = {}) {
  const base = { runtime: "react", components: ["PageShell", "PageHeader", "FilterBar", "PageGrid", "SectionPanel", "SectionCard", "StatusBanner", "ItemRow", "RowActionMenu", "BoundedList", "SettingsForm", "SettingRow", "StickyFormBar", "SplitWorkspace", "DecisionCard", "DataTable", "StatCard", "SettingsSection", "FieldGroup", "Button", "Input", "Textarea", "Select", "FilterablePicker", "Dialog", "AlertDialog", "Sheet", "Tabs", "Badge", "Markdown", "ScrollArea", "ScrollList", "useSelectionMotion", "FileTypeIcon", "CheckControl", "Disclosure", "Progress", "ContextMeter", "InputGroup", "InputGroupAddon", "InputGroupButton", "InputGroupTextarea", "Attachment", "AttachmentGroup", "Trace", "CodeBlock", "Questionnaire", "ConversationKit"], rules: [
    "Compose slot components first (PageHeader + FilterBar + SectionPanel + ItemRow / BoundedList / SettingsForm / SplitWorkspace) and add module-scoped layout CSS as needed. Custom CSS in buildChronaPage is capped at 64 KiB. Prefer semantic color tokens for themed elements. Shared overlays inherit the module container.",
    "Declare a page step in build.config.ts with the target SDK digest, inputs and outputs. Export a default React component wrapped with defineChronaPage. Import UI and hooks from \"@chrona/web-ui\".",
    "Use author.template with variant page, then chrona package prepare and chrona package build with the selected Web SDK.",
    "Keep list rows compact (ItemRow: max 1 inline primary button + RowActionMenu ⋯ for secondary/destructive actions), cap feeds with BoundedList, and collapse healthy/empty states to a single-line StatusBanner.",
    "Declare register: true and call web.page-set from on('register', ...). Repeat identical registrations safely. Keep initialization and business writes in separate handlers.",
    "Register page-set {id,title,description?,localizations?,icon?,layout,surface?,match?,javascript,css?,vendorCss?,vendorJavascript?,props?,tools?,content?,transfer?} from the active version. Set localizations.en and localizations.zh-CN with optional title and description overrides for launchers. Use the module settings tool for management settings, and verify both themes, both languages, and 1440×900, 1024×768 and 390×844 viewports.",
    "Register surface:inline with match.slot workspace.sidebar for an optional workspace panel. Read host.props.input for the selected context.",
    "Use match: { slot: 'apps.tab' } with the default or explicit page surface to contribute a tab at /apps?tab=<module>/<id>. The embedded page receives its registered props and host.props.embedded = true and remains available at /p/<module>/<id>. In apps.home or apps.tab, set props.showAppStatus to true to receive localized props.appStatuses entries {name,id,hash,label,problem} when available.",
    "To report one degraded capability for ten minutes, declare web.publish and send topic app.health with payload {state:'degraded', capability:'sync', reason:'disconnected'}. Use a lowercase slug and reason unconfigured, disconnected, unavailable or failed. Clear with {state:'clear'}. Reporting does not change kernel policy.",
    "Use useModuleRoute for standalone subroutes and useModuleTranslation for a module dictionary. Declare transfer: { tool } to upload and read module files via the authenticated page endpoint.",
    "Register Chat actions as surface:modal with match {slot:'chat.commands',command:'weekly',conversationAction:true} or {slot:'chat.conversation-actions'}. The action may offer plain text for user review with host.offerDraftText.",
    "Use surface:inline with match.slot files.open, extensions (lowercase dot suffixes) and modes (preview or edit) for selectable file handlers. Files registers files.workspace as an inline tree and file tab surface for Chat. chat.file-preview is a legacy modal. Use surface:inline for Chat Markdown code, tool results, Markdown tables, composer footer, turn footer, model output footer and floating actions. See docs/web-executable-components.md for exact slot IDs, payloads and fallback behavior.",
  ] };
  if (!options.sdk) return base;
  const root = options.moduleDir ?? import.meta.dirname;
  const [buildPageJs, buildPageDts, webUiDts] = await Promise.all([
    readFile(join(root, "sdk/build-page.js"), "utf8"),
    readFile(join(root, "sdk/build-page.d.ts"), "utf8"),
    readFile(join(root, "sdk/web-ui.d.ts"), "utf8"),
  ]);
  return { ...base, sdk: { buildPageJs, buildPageDts, webUiDts, runtimeImports: { ...runtimeImports } } };
}
