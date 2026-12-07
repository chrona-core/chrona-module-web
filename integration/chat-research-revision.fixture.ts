import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import type { Page } from "@playwright/test";
import { createServerApp } from "../../Chrona/apps/server/src/app";
import { createStewardRuntime } from "../../Chrona/apps/server/src/steward-runtime";
import { moduleManifestSchema, runtimeStartSchema, type ModuleManifest, type RuntimeStart } from "../../Chrona/packages/contracts/src/steward";
import { installTestModuleVersion, testReleasePackages } from "../../Chrona/packages/kernel/src/__testing__/module-release-test-fixture";
import { testModuleProcess } from "../../Chrona/packages/kernel/src/__testing__/module-test-process";
import { testProviderManifest } from "../../Chrona/packages/kernel/src/__testing__/test-provider-process";
import { testDb } from "../../Chrona/packages/kernel/src/__testing__/test-db";
import { snapshotModuleMaterial, storeVersionMaterial } from "../../Chrona/packages/kernel/src/modules/module-artifacts";
import { callSync, kernelOrigin } from "../../Chrona/packages/kernel/src/modules/module-calls";
import { moduleSupervisor } from "../../Chrona/packages/kernel/src/modules/module-supervisor";
import type { StewardPorts } from "../../Chrona/packages/kernel/src/ports";
import type { Conversation } from "../../chrona-module-chat/view-types";
import { createDirectoryBrowser } from "../../chrona-provider-kit/src/transport/directories";
import { describePreviewPath, streamPreviewFile } from "../../chrona-provider-kit/src/transport/files";
import { createPreviewBridge, previewRequest } from "../../chrona-provider-kit/src/transport/preview-bridge";
import { expect } from "../browser-test.fixture";

type Peer = ReturnType<typeof testModuleProcess>;
type Invoke = <T = unknown>(tool: string, args: Record<string, unknown>, key?: string) => Promise<T>;
type Reply = (request: RuntimeStart, invoke: Invoke) => string | Promise<string>;
type Sandbox = NonNullable<StewardPorts["sandbox"]>;
type Options = {
  releases?: string[];
  notifyCallback?: string;
  peers?: { manifest: ModuleManifest; peer: Peer }[];
  now?: () => Date;
  startModule?: (native: NonNullable<Sandbox["startModule"]>, input: Parameters<NonNullable<Sandbox["startModule"]>>[0]) => ReturnType<NonNullable<Sandbox["startModule"]>>;
  reply: Reply;
  dropToolReplyKey?: string;
};

export const providerId = "journey-provider";
const setupKey = "synthetic-journey-bootstrap";
const password = "synthetic-journey-owner-password";
const model = { id: "journey/model", label: "Journey fixture" };
const webRoot = resolve(import.meta.dir, "..");
const moduleRoot = (name: string) => resolve(webRoot, `../chrona-module-${name}`);
export const sha256 = (value: Uint8Array | string) => createHash("sha256").update(value).digest("hex");

async function releaseFiles(directory: string) {
  if (basename(directory) !== "chrona-module-file-viewer" || await Bun.file(join(directory, "chrona-material.json")).exists()) {
    // Parallel browser work can change checkout directory metadata during an otherwise valid read.
    for (let attempt = 0; ; attempt++) {
      try { return await snapshotModuleMaterial(dirname(directory), basename(directory)); }
      catch (error) {
        if (attempt === 2 || !(error instanceof Error) || error.message !== "Module material changed during snapshot") throw error;
        await Bun.sleep(100 * (attempt + 1));
      }
    }
  }
  // Some checkouts contain a local File Viewer build without its release record.
  const source = ["module.json", "index.ts"];
  const artifacts = ["page.js", "page.css", "page.vendor.css", "vendor-0.js"].map(name => `dist/${name}`);
  const files = await Promise.all([...source, ...artifacts].map(async path => ({ path, bytes: await readFile(join(directory, path)) })));
  const record = { schema: 1, source, artifacts: files.slice(source.length).map(({ path, bytes }) => ({ path, sha256: sha256(bytes) })),
    build: { commands: ["bun run build"], toolchain: "Bun", target: "browser" } };
  return [...files, { path: "chrona-material.json", bytes: Buffer.from(JSON.stringify(record)) }];
}

async function fixtureProvider(root: string, { reply, dropToolReplyKey }: Options) {
  const directories = await createDirectoryBrowser(root, [root]);
  const bridge = createPreviewBridge();
  const starts: RuntimeStart[] = [];
  type Outcome = { outcome: "finished" | "failed"; sessionId: string; error: string | null };
  const operations = new Map<string, Outcome | null>();
  const transcripts = new Map<string, { kind: "text"; id: string; at: string; text: string }[]>();
  const callbackErrors: string[] = [];
  const peer = testModuleProcess(async ({ trigger }, call) => {
    async function invoke(target: string, args: Record<string, unknown>): Promise<unknown> {
      const response = await call("call", { target, args, mode: "sync", reply: true, key: randomUUID() }) as {
        result?: { output: unknown }; error?: { code: string; message: string };
      };
      if (response.error) throw Object.assign(new Error(response.error.message), { code: response.error.code });
      return response.result?.output;
    }
    if (trigger.kind === "activated") {
      await invoke("agent.register", { id: providerId, name: model.label, protocolVersion: 1,
        capabilities: { conversation: true, completion: false, native: false, images: false, interactions: false, resume: true, liveTranscript: true },
        endpoints: { health: "health", start: "start", status: "status", inject: "inject", abort: "abort", release: "release", transcript: "transcript", inspect: "inspect" },
        inspections: ["environment", "models", "preview"].map(query => ({ query, scope: "provider", version: 1 })),
      });
      return {};
    }
    assert.equal(trigger.kind, "tool");
    const { id, args } = trigger;
    const operationId = String(args.operationId);
    switch (id) {
      case "health": return { result: { name: model.label, available: true, complete: false, supportsRunModel: true, sandboxed: false, error: null } };
      case "inspect": {
        const { query, version } = args;
        let data: unknown;
        if (query === "environment") data = { locality: "local", hostId: "local", hostName: model.label, driver: "fixture", driverLabel: model.label,
          defaultCwd: directories.defaultCwd, homeDir: directories.homeDir, directoryPolicy: directories.policy, platform: process.platform };
        else if (query === "models") data = { defaultModel: model.id, nextCursor: null, models: [{ ...model, effort: null }] };
        else {
          assert.equal(query, "preview");
          const path = previewRequest.parse(args.args);
          data = bridge.offer(async signal => path.action === "content"
            ? streamPreviewFile(directories, path, path.revision!, signal, path.range)
            : Response.json(await describePreviewPath(directories, path)));
        }
        return { result: { query, version, data } };
      }
      case "start": {
        if (operations.has(operationId)) return { result: { operationId } };
        const request = runtimeStartSchema.parse(args);
        const { callbacks, sessionDir } = request;
        assert(callbacks);
        starts.push(request);
        operations.set(operationId, null);
        const execute = async () => {
          let outcome: Outcome;
          try {
            const text = await reply(request, async <T>(tool: string, input: Record<string, unknown>, key = tool) => {
              const binding = request.tools?.find(item => item.name === tool);
              assert(binding, `Run has no delegated ${tool} tool`);
              const output = await invoke("tool-delegation.invoke", { reference: binding.reference, args: input, key, timeoutSeconds: 25 });
              if (key === dropToolReplyKey) throw Object.assign(new Error("Tool reply dropped after dispatch"), { code: "unknown" });
              return output as T;
            });
            const transcript = transcripts.get(sessionDir) ?? [];
            transcript.push({ kind: "text", id: operationId, at: new Date().toISOString(), text });
            transcripts.set(sessionDir, transcript);
            outcome = { outcome: "finished", sessionId: sessionDir, error: null };
          } catch (error) {
            outcome = { outcome: "failed", sessionId: sessionDir, error: String(error) };
          }
          operations.set(operationId, outcome);
          await invoke("runtime-callback.event", { callbackId: callbacks, event: { kind: "settled", operationId, outcome } });
        };
        void execute().catch(error => { callbackErrors.push(String(error)); });
        return { result: { operationId } };
      }
      case "transcript": return { result: (transcripts.get(String(args.sessionDir)) ?? []).slice(-Number(args.limit)) };
      case "status": return { result: { operationId, outcome: operations.get(operationId) ?? null, failure: false } };
      case "abort": return { result: { requested: true } };
      case "release": return { result: { released: true } };
      default: throw new Error(`Unexpected fixture Provider tool ${id}`);
    }
  });
  return { peer, starts, callbackErrors, close: () => bridge.stop() };
}

const providerManifest = moduleManifestSchema.parse({ ...testProviderManifest, activated: true,
  uses: [...testProviderManifest.uses, "tool-delegation.invoke"],
  tools: [...testProviderManifest.tools.filter(tool => tool.name !== "complete").map(tool => tool.name === "transcript"
    ? { ...tool, parameters: { ...tool.parameters, properties: { ...tool.parameters.properties, runId: { type: "string" } } } } : tool),
  { name: "inspect", description: "Inspect the isolated Provider", visibility: ["kernel"],
    parameters: { type: "object", properties: { query: { type: "string" }, version: { type: "number" },
      args: { type: "object", properties: {}, additionalProperties: true }, providerId: { type: "string" },
      operationId: { type: "string" }, configurationRevision: { type: "string" } } }, output: {} }],
});

export async function createJourneyInstance(options: Options) {
  await using cleanup = new AsyncDisposableStack();
  const dataDir = await mkdtemp(join(tmpdir(), "chrona-browser-journey-"));
  cleanup.defer(() => rm(dataDir, { recursive: true, force: true }));
  const db = testDb({ injectedAgent: false });
  let databaseDir: string | undefined;
  cleanup.defer(async () => {
    try { await db.$disconnect(); }
    finally { if (databaseDir) await rm(databaseDir, { recursive: true, force: true }); }
  });
  const databases = await db.$queryRawUnsafe<{ name: string; file: string }[]>("PRAGMA database_list");
  databaseDir = dirname(databases.find(row => row.name === "main")!.file);
  const workspaceId = (await db.workspace.create({ data: { name: "Isolated browser journey" } })).id;
  const provider = await fixtureProvider(dataDir, options);
  cleanup.defer(provider.close);
  const peers = [{ manifest: providerManifest, peer: provider.peer }, ...(options.peers ?? [])];
  const directories = { web: webRoot, chat: moduleRoot("chat"), ...Object.fromEntries((options.releases ?? []).map(name => [name, moduleRoot(name)])) };
  const platform = join(dataDir, "platform");
  const modules = new Map<string, { id: string; hash: string }>();
  for (const [name, directory] of Object.entries(directories)) {
    const files = await releaseFiles(directory);
    const manifestFile = files.find(file => file.path === "module.json")!;
    const manifest = moduleManifestSchema.parse(JSON.parse(new TextDecoder().decode(manifestFile.bytes)));
    if (name === "notify" && options.notifyCallback) {
      manifest.uses.push(options.notifyCallback);
      manifestFile.bytes = Buffer.from(JSON.stringify(manifest));
    }
    const hash = await storeVersionMaterial(platform, files);
    const { id } = await db.module.create({ data: { workspaceId, name, status: "active", activeHash: hash } });
    await db.moduleVersion.create({ data: { moduleId: id, hash, manifest, source: "user", status: "approved", intent: {}, report: {} } });
    modules.set(name, { id, hash });
  }
  for (const { manifest } of peers) {
    const module = await db.module.create({ data: { workspaceId, name: manifest.name, status: "active" } });
    const hash = await installTestModuleVersion({ db, dataDir }, module, manifest);
    modules.set(manifest.name, { id: module.id, hash });
  }
  const webData = join(platform, "data", modules.get("web")!.id);
  await mkdir(webData, { recursive: true });
  await writeFile(join(webData, "web-host.json"), JSON.stringify({ apiKey: setupKey }), { mode: 0o600 });

  let runtime: ReturnType<typeof createStewardRuntime>;
  let server: ReturnType<typeof Bun.serve> | undefined;
  let port = 0;
  const stop = async () => {
    if (!server) return;
    server.stop(true);
    server = undefined;
    await runtime.stop();
  };
  cleanup.defer(stop);
  const start = async () => {
    runtime = createStewardRuntime(db, { dataDir, now: options.now, tickSeconds: 0.25, timers: globalThis });
    const { ports } = runtime;
    ports.packages = testReleasePackages(dataDir, directories);
    const sandbox = ports.sandbox!;
    ports.sandbox = { ...sandbox, startModule(input) {
      const synthetic = peers.find(({ manifest }) => manifest.name === input.identity.name);
      if (synthetic) return synthetic.peer.startModule(input);
      return options.startModule ? options.startModule(sandbox.startModule!, input) : sandbox.startModule!(input);
    } };
    const app = await createServerApp({ steward: runtime });
    server = Bun.serve({ hostname: "127.0.0.1", port, fetch: app.fetch, idleTimeout: 0 });
    port = server.port!;
    await moduleSupervisor(ports).reconcile();
    runtime.start();
    await runtime.tickOnce();
    await expect.poll(() => db.agentProvider.count({ where: { workspaceId, id: providerId } })).toBe(1);
  };
  await start();
  const origin = server!.url.origin;
  const owner = { ...kernelOrigin(workspaceId), caller: { kind: "owner" as const, via: null } };
  const resources = cleanup.move();
  return { db, dataDir, origin, provider, modules, workspaceId, start, stop,
    content: (name: string) => join(platform, "content", modules.get(name)!.id),
    data: (name: string) => join(platform, "data", modules.get(name)!.id),
    call: async <T = unknown>(target: string, args: Record<string, unknown>, key?: string) => (await callSync(runtime.ports, owner, target, args, { key })).output as T,
    kernelCall: async <T = unknown>(target: string, args: Record<string, unknown>, key?: string) => (await callSync(runtime.ports, kernelOrigin(workspaceId), target, args, { key })).output as T,
    tick: () => runtime.tickOnce(),
    settle: async () => {
      await runtime.tickOnce();
      await runtime.service.tick.settled();
    },
    [Symbol.asyncDispose]: () => resources.disposeAsync(),
  };
}

export async function openJourneyChat(page: Page, origin: string) {
  await page.addInitScript(() => localStorage.setItem("chrona.web.language", "en"));
  const api = `${origin}/api/web`;
  const setup = await page.request.post(`${api}/auth/setup`, { headers: { authorization: `Bearer ${setupKey}` }, data: { password } });
  expect(setup.ok(), await setup.text()).toBe(true);
  await page.goto(`${origin}/p/chat/main?new=1`);
  await expect(page.locator(".chat-composer textarea")).toBeVisible();
}

export const thread = (page: Page) => page.locator(".chat-thread");
export async function sendPrompt(page: Page, prompt: string) {
  await page.locator(".chat-composer textarea").fill(prompt);
  await page.getByRole("button", { name: "Send", exact: true }).click();
}

export function conversationId(page: Page) {
  const id = new URL(page.url()).searchParams.get("conversation");
  assert(id, `No conversation ID in ${page.url()}`);
  return id;
}

export async function readConversation(page: Page): Promise<Conversation> {
  const api = new URL("/api/web/", page.url());
  const registration = await page.request.get(new URL("pages/chat/main", api).href);
  expect(registration.ok(), await registration.text()).toBe(true);
  const { revision } = await registration.json();
  const response = await page.request.post(new URL("call", api).href, { data: {
    target: "chat.read", args: { id: conversationId(page) }, page: { module: "chat", id: "main", revision },
  } });
  expect(response.ok(), await response.text()).toBe(true);
  return JSON.parse((await response.json()).json);
}
