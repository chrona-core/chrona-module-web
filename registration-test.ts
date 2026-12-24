import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { Database } from "bun:sqlite";
import { compileModuleOutput, moduleManifestSchema, moduleRuntimeParams } from "../Chrona/packages/contracts/src/steward";
import { normalizedToolInputSchema, validateToolArgs } from "../Chrona/packages/kernel/src/modules/module-tool-contract";
import { createPages, PageRejection, type PageTool } from "./pages";
import webManifest from "../release/web/module.json";
import { readItems } from "../Chrona/packages/app-sdk/helpers";

type Call = { target: string; args: Record<string, unknown>; result?: unknown; error?: unknown };
type EventBase = { firedAt: string; now: string; params: Record<string, string | number | boolean> };
type Activated = (event: EventBase & { kind: "activated" | "register"; id: "activated" | "register" }) => unknown;
type ToolHandler = (event: EventBase & { kind: "tool"; id: string; args: Record<string, unknown>; caller: { kind: "owner" } }) => { result: unknown } | Promise<{ result: unknown }>;
class ModelError extends Error {
  constructor(public readonly code: string, message: string) { super(message); this.name = "ModelError"; }
}

/**
 * Run an app entry's real registration handler against real Web registration and manifest validators.
 * Only the SDK boundary is mocked. The app's tool handler runs with the production input and output validators.
 * Bundling a private SDK shim avoids Bun mock.module's process-wide import cache. Caller identity
 * and own-tool contracts come from the app manifest, never from registration arguments.
 * Build the portable .mjs in a Chrona checkout with:
 * bun registration-test-build.ts /absolute/support-directory
 * Copy that single file beside an ordinary app test and import createRegistrationTest from it.
 * Supported SDK surface: on('register') or legacy on('activated'), onDisconnect cleanup, chrona.paths, synchronous chrona.call to web.*, ModelError.
 * This is trusted in-process app code, not a sandbox or proof of kernel activation/browser behavior.
 */
export async function createRegistrationTest(entry: string, options: { manifest?: string; moduleId?: string; hash?: string } = {}) {
  entry = resolve(entry);
  const manifestPath = resolve(options.manifest ?? join(dirname(entry), "module.json"));
  const manifest = moduleManifestSchema.parse(JSON.parse(await readFile(manifestPath, "utf8")));
  const web = moduleManifestSchema.parse(webManifest);
  const root = await mkdtemp(join(tmpdir(), "chrona-web-registration-"));
  const key = `chrona-registration-test-${randomUUID()}`;
  const caller = { kind: "module", module: manifest.name, moduleId: options.moduleId ?? `${manifest.name}-id`, hash: options.hash ?? "approved-test-version" };
  // Web registers both owner tools and private module callbacks such as file transfers.
  const tools = new Map<string, PageTool>(manifest.tools.filter(tool => tool.visibility.includes("owner") || tool.visibility.includes("modules")).map(tool => [tool.name, { inputSchema: normalizedToolInputSchema(tool), moduleId: caller.moduleId, visibility: tool.visibility, agentCallable: tool.agentCallable !== false }]));
  const pages = createPages({ dataDir: join(root, "web"), modules: async () => [{ id: caller.moduleId, name: caller.module, activeHash: caller.hash, status: "active" }], tools: async module => module === caller.module ? tools : new Map() });
  const calls: Call[] = [];
  const kind = manifest.register ? "register" : "activated";
  let activated: Activated | undefined;
  let handleTool: ToolHandler | undefined;
  const disconnectHandlers: (() => void | Promise<void>)[] = [];
  const kvResources = new Map<string, Map<string, unknown>>();
  const sdk = {
    ModelError, readItems,
    storage: { resource(name: string, kind: string) {
      const resource = manifest.storage?.[name];
      if (kind === "kv" && resource?.kind === "kv") {
        if (!kvResources.has(name)) kvResources.set(name, new Map());
        return kvResources.get(name)!;
      }
      if (kind === "sqlite" && resource?.kind === "sqlite") return () => {
        const db = new Database(join(root, `${name}.sqlite`));
        disconnectHandlers.push(() => db.close());
        return db;
      };
      if (kind !== "tree" || resource?.kind !== "tree") throw new Error("Expected a declared file tree");
      return join(root, resource.area, name);
    } },
    onDisconnect(handler: () => void | Promise<void>) { disconnectHandlers.push(handler); },
    on(event: string, handler: Activated | ToolHandler) {
      if (event === kind) activated = handler as Activated;
      if (event === "tool") handleTool = handler as ToolHandler;
    },
    chrona: {
      self: Object.freeze({ moduleId: caller.moduleId, name: caller.module, hash: caller.hash }),
      dependencies: { web: "web" },
      paths: { module: dirname(manifestPath), data: join(root, "app"), content: join(root, "content") },
      async call(address: string | { moduleId: string; tool: string }, args: Record<string, unknown> = {}, options?: { mode?: string }) {
        const target = typeof address === "string" ? address : `${address.moduleId}.${address.tool}`;
        const call: Call = { target, args: structuredClone(args) }; calls.push(call);
        try {
          if (options?.mode && options.mode !== "sync") throw new Error("Registration tests support synchronous SDK calls only");
          const tool = target.startsWith("web.") ? web.tools.find(tool => target === `web.${tool.name}`) : undefined;
          if (!tool) throw new Error(`Unmocked registration SDK call: ${target}`);
          let validated: Record<string, unknown>;
          try { validated = validateToolArgs(tool, args); }
          catch (error) { throw new ModelError("invalid", (error as Error).message); }
          let parsed: unknown;
          try {
            const result = await pages.tool(tool.name, validated, caller);
            parsed = compileModuleOutput(tool.output).parse(result);
          } catch (error) {
            throw new ModelError(error instanceof PageRejection ? error.code : "failed",
              (error instanceof Error ? error.message : String(error)).slice(0, 2000));
          }
          call.result = structuredClone(parsed);
          return parsed;
        } catch (error) { call.error = error; throw error; }
      },
    },
  };
  async function close() {
    try { for (const handler of disconnectHandlers.splice(0)) await handler(); }
    finally { Reflect.deleteProperty(globalThis, key); await rm(root, { recursive: true, force: true }); }
  }
  try {
    Reflect.set(globalThis, key, sdk);
    // Bundled page loaders may resolve resources relative to import.meta.url.
    for (const asset of ["meta.json", "dist"]) await symlink(join(dirname(manifestPath), asset), join(root, asset));
    await mkdir(sdk.chrona.paths.data, { recursive: true });
    await mkdir(sdk.chrona.paths.content, { recursive: true });
    const build = await Bun.build({ entrypoints: [entry], target: "bun", format: "esm", packages: "bundle", plugins: [{ name: "registration-sdk", setup(build) {
      build.onResolve({ filter: /^chrona(?:\/storage)?$/ }, () => ({ path: "sdk", namespace: "registration-sdk" }));
      build.onLoad({ filter: /.*/, namespace: "registration-sdk" }, () => ({ loader: "js", contents: `
        const sdk = globalThis[${JSON.stringify(key)}];
        export const chrona = sdk.chrona, storage = sdk.storage, on = sdk.on, onDisconnect = sdk.onDisconnect, ModelError = sdk.ModelError, readItems = sdk.readItems;
      ` }));
    } }] });
    if (!build.success) throw new AggregateError(build.logs, "Cannot build registration test app");
    const bundled = join(root, "entry.mjs");
    await writeFile(bundled, await build.outputs[0]!.text());
    await import(pathToFileURL(bundled).href);
    if (!manifest[kind] || !activated) throw new Error(`App must declare and register a ${kind} handler`);
    return {
      pages, calls, caller, manifest,
      async activate() {
        const now = new Date().toISOString();
        await activated!({ kind, id: kind, firedAt: now, now, params: moduleRuntimeParams(manifest) });
      },
      async callTool(name: string, args: Record<string, unknown> = {}) {
        const tool = manifest.tools.find(tool => tool.name === name);
        if (!tool) throw new Error(`Undeclared application tool: ${name}`);
        if (!tool.visibility.includes("owner")) throw new Error(`Application tool is unavailable to the owner: ${name}`);
        if (!handleTool) throw new Error(`No handler registered for application tool: ${name}`);
        const now = new Date().toISOString();
        const reply = await handleTool({ kind: "tool", id: name, args: validateToolArgs(tool, args), caller: { kind: "owner" }, firedAt: now, now, params: moduleRuntimeParams(manifest) });
        return compileModuleOutput(tool.output).parse(reply.result);
      },
      close,
    };
  } catch (error) { await close(); throw error; }
}
