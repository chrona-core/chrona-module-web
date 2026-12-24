import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { createServerApp } from "../../Chrona/apps/server/src/app";
import { createStewardRuntime } from "../../Chrona/apps/server/src/steward-runtime";
import { moduleManifestSchema, runtimeOutcomeSchema, runtimeStartSchema, runtimeTranscriptSchema, type AgentProviderRegistration, type RuntimeEvent, type RuntimeStart } from "../../Chrona/packages/contracts/src/steward";
import { installTestModuleVersion } from "../../Chrona/packages/kernel/src/__testing__/module-release-test-fixture";
import { testModuleProcess } from "../../Chrona/packages/kernel/src/__testing__/module-test-process";
import { backupSqliteDatabase, restoreSqliteDatabase } from "../../Chrona/packages/db/src/sqlite-backup";
import { buildGeneration } from "../../Chrona/packages/kernel/src/modules/generation-store";
import { trialPages } from "../../Chrona/packages/kernel/src/modules/generation-trial";
import { installedGeneration, activateGeneration } from "../../Chrona/packages/kernel/src/modules/module-generation";
import { testDb } from "../../Chrona/packages/kernel/src/__testing__/test-db";
import { testProviderManifest } from "../../Chrona/packages/kernel/src/__testing__/test-provider-process";
import { snapshotModuleMaterial, storeVersionMaterial } from "../../Chrona/packages/kernel/src/modules/module-artifacts";
import { moduleSupervisor } from "../../Chrona/packages/kernel/src/modules/module-supervisor";
import { callSync, kernelOrigin } from "../../Chrona/packages/kernel/src/modules/module-calls";
import { createApprovals } from "../../Chrona/packages/kernel/src/approvals";
import { ensureVersionMaterial } from "../../Chrona/packages/kernel/src/modules/module-source";
import { moduleContext } from "../../Chrona/packages/kernel/src/modules/module-context";
import { recordModuleActivation } from "../../Chrona/packages/kernel/src/modules/module-evolution";
import { recordModuleOutputMismatch } from "../../Chrona/packages/kernel/src/modules/module-diagnostics";
import { createWorktreeTool, inspectWorkspace, requireChatWorktreeCaller, workspaceArgs, worktreeArgs } from '../../chrona-provider-kit/src/transport/workspace';
import { createDirectoryBrowser } from "../../chrona-provider-kit/src/transport/directories";
import { describePreviewPath, streamPreviewFile } from "../../chrona-provider-kit/src/transport/files";
import { createPreviewBridge } from "../../chrona-provider-kit/src/transport/preview-bridge";
import { createApplication as createAntigravity } from "../../chrona-module-antigravity/application";
import { registration as antigravityRegistration } from "../../chrona-module-antigravity/schema";

export const prompt = "Inspect the attached sample";
export const siblingPrompt = "Work in the second conversation";
export const liveText = "I inspected the sample.";
export const finalText = "The first conversation is complete.";
export const delayedPrompt = 'Wait before replying';
export const siblingText = "The second conversation is complete.";
export const question = "Keep the result?";
export const fileLabel = "Project report";
export const unindentedFileLabel = "Unindented report link";
export const fileName = "report.txt";
export const originalContents = "Synthetic project report\nOriginal second line\n";
export const changedContents = "Replacement project report\n";
export const picture = { name: "sample.png", mime: "image/png", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jvXkAAAAASUVORK5CYII=" };
export const password = "synthetic-e02-chat-password";
export const setupKey = "synthetic-e02-web-bootstrap";
export const model = { id: "fixture/chat", label: "Synthetic Chat" };

export const providerId = "browser-fixture";
export const alternateProviderId = "alternate-fixture";
const registration: AgentProviderRegistration = {
  id: providerId, name: "Browser fixture", protocolVersion: 1,
  capabilities: { conversation: true, completion: false, native: false, images: true, interactions: true, resume: true, liveTranscript: true },
  endpoints: { health: "health", start: "start", status: "status", inject: "inject", abort: "abort", release: "release", transcript: "transcript", inspect: "inspect" },
  inspections: [...["environment", "directories", "models", "preview", "workspace"].map(query => ({ query, scope: "provider" as const, version: 1 })),
    { query: 'preview', scope: 'provider', version: 3 }, { query: 'workspace', scope:'provider', version:2 },
    { query: 'commands', scope: 'run', version: 1 }, { query: 'commands', scope: 'provider', version: 2 }, { query: 'template', scope: 'run', version: 1 }],
};

export const liveTracePrompt = "Stream text around tool calls";
export const tracePrompt = "Show tool activity";
export const stopPrompt = "Pause before stopping";
export const failurePrompt = "Interrupt after partial output";
export const markdownPrompt = "Render a report in stages";
export const reportParts = [
  "**进度** 🙂\n\n```ts\nconst value = ",
  "42;\n```\n\n| Item | State |\n| --- | --- |\n| Alpha | Ready |",
  "\n| Beta | Done |\n\n" + "长行abc".repeat(500),
  "\n\nReport complete.",
];
export const streamPrompt = "Stream an offline reply";
export const streamText = (count: number) => Array.from({ length: count }, (_, index) => `word${index + 1}`).join(" ");
async function syntheticProvider(root: string, projectPath: string, stream = false, runPreview = false, remote = false, argumentsLive = false) {
  const initialOutput = Promise.withResolvers<void>();
  const appendOffline = Promise.withResolvers<void>();
  const appended = Promise.withResolvers<void>();
  void appended.promise.catch(() => {});
  const generateTool = Promise.withResolvers<void>();
  const startTool = Promise.withResolvers<void>();
  const updateTool = Promise.withResolvers<void>();
  const nextTool = Promise.withResolvers<void>();
  let secondToolStarted = false;
  const failTool = Promise.withResolvers<void>();
  const aborts: string[] = [];
  const lateOutput = Promise.withResolvers<void>();
  let lateDelivered = false;
  const finishStream = Promise.withResolvers<void>();
  let transcriptReads = 0;
  const directories = await createDirectoryBrowser(root, [root]);
  const createTree = createWorktreeTool(join(root, 'worktrees.sqlite'));
  const bridge = createPreviewBridge();
  const antigravity = runPreview ? await createAntigravity(join(root, "antigravity-preview"), async () => { throw new Error("Unexpected ACP call"); }, { command: "", home: root }) : undefined;
  const starts: RuntimeStart[] = [];
  const answers: unknown[] = [];
  const injections: { operationId: string; message: string }[] = [];
  const declaration: AgentProviderRegistration = runPreview ? { ...registration, inspections: [
    ...registration.inspections!.filter(item => item.query !== "preview"), ...antigravityRegistration.inspections!.filter(item => item.query === "preview"),
  ] } : stream ? { ...registration, capabilities: { ...registration.capabilities, incrementalOutput: true, ...(remote && { remote: true as const }) } } : registration;
  type Item = ReturnType<typeof runtimeTranscriptSchema.parse>[number];
  const toolItems: Item[] = [];
  const intermediateResults: Item[] = [];
  const toolResults: Item[] = [];
  type Outcome = ReturnType<typeof runtimeOutcomeSchema.parse>;
  const byOperation = new Map<string, { outcome: Outcome | null; interrupt?: () => Promise<unknown> }>();
  const bySession = new Map<string, Item[]>();
  const tasks: Promise<void>[] = [];
  const registered = Promise.withResolvers<void>();
  const peer = testModuleProcess(async ({ trigger }, call) => {
    async function invoke(target: string, args: AgentProviderRegistration | { callbackId: string; event: RuntimeEvent }) {
      const reply = await call("call", { target, args, mode: "sync", reply: true, key: randomUUID() }) as { result?: { output: unknown }; error?: { message: string } };
      if (reply.error) throw new Error(`${target}: ${reply.error.message}`);
      return reply.result?.output;
    }
    if (trigger.kind === "register") {
      await invoke("agent.register", { ...declaration, id: alternateProviderId, name: "Alternate fixture" });
      await invoke("agent.register", declaration);
      registered.resolve();
      return {};
    }
    if (trigger.kind !== "tool") return {};
    const { id, args } = trigger;
    if (id === "health") return { result: { name: registration.name, available: true, complete: false, supportsRunModel: true, sandboxed: false, error: null } };
    if (id === 'worktree') {
      requireChatWorktreeCaller(trigger.caller);
      return { result: await createTree(directories, worktreeArgs.parse(args)) };
    }
    if (id === "inspect") {
      const query = args.query;
      const alternate = args.providerId === alternateProviderId;
      const input = args.args as { action?: string; path?: string; baseDir?: string; revision?: string; range?: string; includeHidden?: boolean };
      let data: unknown;
      if (query === 'workspace') {
        const { locality, hostId, ...target } = args.args as Record<string,unknown>;
        if (args.version === 2) { assert.equal(locality,'local'); assert.equal(hostId,'local'); }
        data = await inspectWorkspace(directories, workspaceArgs.parse(target));
      }
      else if (query === 'template') {
        assert.ok(args.operationId);
        assert.deepEqual(input, { name: 'weekly' });
        data = { text: 'Weekly summary of $1' };
      } else if (query === 'commands' && args.version === 2) {
        assert.ok(!args.operationId);
        data = { commands: [{name:'compact',source:'builtin'}, {name:'fixture-op',source:'builtin'}] };
      } else if (query === 'commands') {
        assert.ok(args.operationId);
        data = { commands: [{ name: 'audit', source: 'extension', description: 'Review the change' },
          { name: 'weekly', source: 'prompt' }, { name: 'skill:review-note', source: 'skill' }] };
      } else if (query === "environment") data = { locality: "local", hostId: "local", hostName: "Browser fixture", driver: "fixture", driverLabel: alternate ? "Alternate" : "Fixture",
        defaultCwd: directories.defaultCwd, homeDir: directories.homeDir, directoryPolicy: directories.policy, platform: process.platform };
      else if (query === "directories") data = await directories.list(input.path, input.includeHidden);
      else if (query === "models") {
        const selected = alternate ? { id: "fixture/alternate", label: "Alternate Chat" } : model;
        const models = [{ ...selected, effort: null }];
        if (!alternate) models.push({ id: "fixture/second", label: "Second model", effort: null });
        data = { defaultModel: selected.id, nextCursor: null, models };
      } else {
        assert.equal(query, "preview");
        assert.equal(args.providerId, providerId);
        assert.ok(input.path);
        if (antigravity && args.version === 2) {
          const { providerId: _providerId, ...inspect } = args;
          return { result: await antigravity.handle("inspect", inspect) };
        }
        const path = { ...input, path: input.path };
        data = await bridge.inspect(Number(args.version), input, async (_, signal) => {
          if (input.action === 'content') return streamPreviewFile(directories, path, input.revision!, signal, input.range);
          const entry = await describePreviewPath(directories, path);
          if (args.version !== 3 || entry.kind !== 'text' || entry.size > 32768) return Response.json(entry);
          const body = await streamPreviewFile(directories, path, entry.revision, signal);
          return Response.json({ ...entry, text:await body.text() });
        });
      }
      return { result: { query, version: args.version, data } };
    }
    if (id === "transcript") {
      transcriptReads++;
      return { result: (bySession.get(String(args.sessionDir)) ?? []).slice(-Number(args.limit)) };
    }
    const operationId = String(args.operationId);
    if (id === "start") {
      const request = runtimeStartSchema.parse(args);
      assert.ok(request.callbacks);
      const callbackId = request.callbacks;
      const emit = (event: RuntimeEvent) => invoke("runtime-callback.event", { callbackId, event });
      starts.push(request);
      const transcript = bySession.get(request.sessionDir) ?? [];
      bySession.set(request.sessionDir, transcript);
      const operation: { outcome: Outcome | null; interrupt?: () => Promise<unknown> } = { outcome: null };
      byOperation.set(operationId, operation);
      const at = new Date().toISOString();
      const text = (suffix: string, value: string): Extract<Item, { kind: "text" }> => ({ kind: "text", id: `${operationId}:${suffix}`, at, text: value });
      tasks.push((async () => {
        if (request.providerOptions?.command === 'compact') {
          const marker = { type:'compaction' as const, id:'1', reason:'manual' as const };
          await emit({kind:'session',value:{...marker,state:'running'}});
          await updateTool.promise;
          await emit({kind:'session',value:{...marker,state:'retrying',attempt:2}});
          await finishStream.promise;
          await emit({kind:'session',value:{...marker,state:'completed',lastMessageId:'older-assistant',summary:'Archived project notes',
            tokensBefore:8000,estimatedTokensAfter:2000,durationMs:1540,inputTokens:7000,outputTokens:450}});
        } else if (request.prompt === stopPrompt || request.prompt === failurePrompt) {
          transcript.push(text("before", liveText));
          if (stream) await emit({ kind: "output", value: { sequence: 1, from: 0, text: liveText } });
          if (request.prompt === failurePrompt) {
            transcript.push({ kind: 'tool', id: 'params', at, tool: 'bash', callId: 'params', args: '{}', toolPhase: 'interrupted' },
              { kind: 'tool', id: 'running', at, tool: 'read', callId: 'running', args: '{}', toolPhase: 'executing' },
              { kind: 'tool', id: 'unknown', at, tool: 'read', callId: 'unknown', args: '{}' });
          }
          if (request.prompt === stopPrompt) {
            await lateOutput.promise;
            transcript.push(text("late", "\n\nLate fragment"));
            if (stream) await emit({ kind: "output", value: { sequence: 2, from: liveText.length, text: "\n\nLate fragment" } });
            lateDelivered = true;
          }
          await finishStream.promise;
          operation.outcome = request.prompt === stopPrompt
            ? { outcome: "finished", sessionId: operationId, error: null, stopEvidence: "turn_cancelled" }
            : { outcome: "failed", sessionId: operationId, error: "Pi run aborted" };
          await emit({ kind: "settled", operationId, outcome: operation.outcome });
          return;
        } else if (request.prompt === delayedPrompt) {
          await finishStream.promise;
          transcript.push(text('final', siblingText));
        } else if (request.prompt === markdownPrompt) {
          const gates = [updateTool, nextTool, finishStream];
          let body = "";
          for (const [index, part] of reportParts.entries()) {
            if (index) await gates[index - 1].promise;
            const from = body.length;
            body += part;
            const item = { kind: "text" as const, text: body, at, id: request.runId, messageId: operationId };
            if (index) transcript.pop();
            transcript.push(index < gates.length ? { ...item, partial: true } : item);
            if (stream) await emit({ kind: "output", value: { sequence: index + 1, from, text: part } });
          }
        } else if (stream && request.prompt === streamPrompt) {
          let from = 0;
          async function part(first: number, last: number) {
            for (let sequence = first; sequence <= last; sequence++) {
              const text = `${sequence === 1 ? "" : " "}word${sequence}`;
              await emit({ kind: "output", value: { sequence, from, text } });
              from += text.length;
            }
          }
          await part(1, 75);
          initialOutput.resolve();
          await appendOffline.promise;
          await part(76, 325);
          appended.resolve();
          await finishStream.promise;
          await part(326, 350);
          transcript.push(text("final", streamText(350)));
        } else if (request.prompt === liveTracePrompt) {
          const intro = "Inspecting the file.";
          const middle = "Checking the build.";
          const read = { kind: "tool" as const, id: "read-call", messageId: "first", at, callId: "read-1", tool: "read", args: JSON.stringify({ path: "sample.ts" }), output: "" };
          transcript.push({ ...text("intro", intro), messageId: "first" });
          if (stream) await emit({ kind: "output", value: { sequence: 1, from: 0, text: intro } });
          if (remote) await appendOffline.promise;
          if (argumentsLive) {
            const draft = { ...read, id: request.runId, partial: true as const, toolPhase: 'generating' as const, argumentChars: 12, args: JSON.stringify({ path: 'sam' }) };
            transcript.push(draft);
            if (!remote) await emit({ kind: 'progress', value: { phase: 'thinking', tool: 'read' } });
            await generateTool.promise;
            draft.args = read.args;
            draft.argumentChars = 20;
            await startTool.promise;
            transcript.pop();
          }
          transcript.push(read);
          // Remote stores live tool changes in its transcript without progress events.
          if (!remote) await emit({ kind: "progress", value: { phase: "reading", tool: "read" } });
          await updateTool.promise;
          read.output = "partial file contents";
          if (!remote) await emit({ kind: "progress", value: { phase: "reading", tool: "read" } });
          await nextTool.promise;
          read.output = "";
          transcript.push({ kind: "result", id: "read-result", at, callId: "read-1", tool: "read", text: "complete file contents", error: false },
            { ...text("middle", middle), messageId: "second" },
            { kind: "tool", id: "bash-call", messageId: "second", at, callId: "bash-1", tool: "bash", args: JSON.stringify({ command: "build" }) });
          if (stream) await emit({ kind: "output", value: { sequence: 2, from: intro.length, text: `\n\n${middle}` } });
          if (!remote) await emit({ kind: "progress", value: { phase: "executing", tool: "bash" } });
          secondToolStarted = true;
          await failTool.promise;
          transcript.push({ kind: "result", id: "bash-result", at, callId: "bash-1", tool: "bash", text: "build error", error: true });
          if (!remote) await emit({ kind: "progress", value: { phase: "thinking", tool: null } });
          await finishStream.promise;
          transcript.push(text("final", siblingText));
        } else if (request.prompt === tracePrompt) {
          if (argumentsLive && toolItems[0]?.kind === 'tool') {
            const draft = { ...toolItems[0], id: request.runId, partial: true as const, toolPhase: 'generating' as const,
              args: JSON.stringify({ code: 'const data =' }), argumentChars: 22 };
            transcript.push(draft);
            if (!remote) await emit({ kind: 'progress', value: { phase: 'thinking', tool: draft.tool } });
            await generateTool.promise;
            draft.args = JSON.stringify({ code: 'const data = await tools.read(' });
            draft.argumentChars = 39;
            await startTool.promise;
            transcript.pop();
          }
          transcript.push(...toolItems);
          if (toolResults.length || intermediateResults.length) {
            if (intermediateResults.length) {
              await nextTool.promise;
              transcript.push(...intermediateResults);
              const paragraph = intermediateResults.find(item => item.kind === 'text' && !item.thinking);
              if (stream && paragraph?.kind === 'text') await emit({ kind: 'output', value: { sequence: 1, from: 0, text: paragraph.text } });
              const pending = toolResults[0] ?? intermediateResults.find(item => item.kind === 'tool');
              if (!remote || !paragraph) await emit({ kind: "progress", value: { phase: "executing",
                tool: pending?.kind === 'result' || pending?.kind === 'tool' ? pending.tool : null } });
            }
            await finishStream.promise;
            transcript.push(...toolResults);
          }
          transcript.push(text("final", siblingText));
        } else if (request.prompt === prompt) {
          transcript.push(text("first", liveText),
            { kind: "tool", id: `${operationId}:tool`, at, tool: "read", callId: operationId, args: fileName },
            { kind: "result", id: `${operationId}:result`, at, tool: "read", callId: operationId, text: "Read the synthetic report", error: false });
          if (stream) await emit({ kind: "output", value: { sequence: 1, from: 0, text: liveText } });
          const requestId = randomUUID();
          await emit({ kind: 'resources', value: { version: '1.0', skills: ['skill:weekly-note', 'skill:other'], extensions: 1 } });
          operation.interrupt = () => emit({ kind: "interrupt", requestId });
          const answer = await emit({ kind: "question", requestId, value: { method: "select", title: question, message: "Choose whether to keep the report.", options: ["Keep report", "Discard report"], timeoutMs: 60_000 } });
          operation.interrupt = undefined;
          answers.push(answer);
          const path = join(projectPath, fileName);
          transcript.push(text("final", `${finalText}\n\n [${fileLabel}](${path})\n\n[${unindentedFileLabel}](${path})`));
        } else {
          assert.ok(request.prompt === siblingPrompt || request.prompt === '/weekly notes');
          await emit({kind:'session',value:{type:'commands',commands:[{name:'audit',source:'extension'},{name:'weekly',source:'prompt'}]}});
          transcript.push({...text("final", siblingText), messageId:'older-assistant'});
        }
        operation.outcome = { outcome: "finished", sessionId: operationId, error: null, ...(stream ? { stopEvidence: "provider_idle" as const } : {}) };
        await emit({ kind: "settled", operationId, outcome: operation.outcome });
      })().catch(error => {
        errors.push(String(error));
        if (stream) appended.reject(error);
      }));
      return { result: { operationId } };
    }
    const operation = byOperation.get(operationId);
    assert.ok(operation, `Unknown synthetic operation ${operationId}`);
    if (id === "status") return { result: { operationId, outcome: operation.outcome, failure: false } };
    if (id === "inject") {
      assert.equal(operation.outcome, null);
      assert.equal(typeof args.message, "string");
      injections.push({ operationId, message: String(args.message) });
      return { result: { accepted: true } };
    }
    if (id === "abort") {
      aborts.push(operationId);
      await operation.interrupt?.();
      return { result: { requested: true } };
    }
    assert.equal(id, "release");
    return { result: { released: true } };
  });
  const errors: string[] = [];
  return { starts, answers, injections, toolItems, intermediateResults, toolResults, errors, peer, registered: registered.promise,
    stop: { aborts, lateOutput, lateDelivered: () => lateDelivered }, stream: { generateTool, startTool, initialOutput, appendOffline, appended, updateTool, nextTool, secondToolStarted: () => secondToolStarted, failTool, finishStream, transcriptReads: () => transcriptReads },
    async close() { lateOutput.resolve(); await antigravity?.stop(); bridge.stop(); generateTool.resolve(); startTool.resolve(); updateTool.resolve(); nextTool.resolve(); failTool.resolve(); appendOffline.resolve(); finishStream.resolve(); await Promise.all(tasks); } };
}

export async function createChatRecoveryInstance({ withNotify = false, mailCertificate, stream, runPreview, remote, argumentsLive, restore }: { restore?: string; argumentsLive?: boolean; remote?: boolean; withNotify?: boolean; mailCertificate?: string; stream?: boolean; runPreview?: boolean } = {}) {
  await using cleanup = new AsyncDisposableStack();
  const dataDir = await mkdtemp(join(tmpdir(), "chrona-e02-"));
  cleanup.defer(() => rm(dataDir, { recursive: true, force: true }));
  const database = testDb({ injectedAgent: false });
  let runEventReads = 0;
  const db = stream ? database.$extends({ query: { runEvent: { findMany({ args, query }) {
    if (args.where?.runId && args.where.sequence && args.take === 100) runEventReads++;
    return query(args);
  } } } }) as typeof database : database;
  let databaseDir: string | undefined;
  cleanup.defer(async () => {
    try { await db.$disconnect(); }
    finally { if (databaseDir) await rm(databaseDir, { recursive: true, force: true }); }
  });
  const databases = await db.$queryRawUnsafe<{ name: string; file: string }[]>("PRAGMA database_list");
  const databaseUrl = "file:" + databases.find(row => row.name === "main")!.file;
  databaseDir = dirname(databaseUrl.slice(5));
  if (restore) {
    await db.$disconnect();
    restoreSqliteDatabase(databaseUrl, restore, { dataDir, force: true, preserveSecrets: true, verifyManifest: true });
  }
  const workspaceId = (restore ? await db.workspace.findFirstOrThrow() : await db.workspace.create({ data: { name: "Isolated E02" } })).id;
  const projectPath = join(dataDir, "browser-project");
  await mkdir(join(projectPath, ".git"), { recursive: true });
  const report = join(projectPath, fileName);
  await writeFile(report, originalContents);
  const provider = await syntheticProvider(dataDir, projectPath, stream, runPreview, remote, argumentsLive);
  cleanup.defer(() => provider.close());
  const steward = createStewardRuntime(db, { dataDir, tickSeconds: 0.25, timers: globalThis });
  const { ports } = steward;
  const release = resolve(import.meta.dir, "../../release");
  const sdk = resolve(import.meta.dir, "../../Chrona/packages/app-sdk");
  const sandbox = ports.sandbox!;
  ports.sandbox = { ...sandbox, startModule(input) {
    if (input.identity.name === testProviderManifest.name) return provider.peer.startModule(input);
    if (input.identity.name === "mail" && mailCertificate) {
      // Keep TLS verification enabled and trust only this test process's fixture certificate.
      return sandbox.startModule!({ ...input, entry: { path: "index.ts", runtime: "env", args: [
        `NODE_EXTRA_CA_CERTS=${mailCertificate}`, `CHRONA_SDK=${sdk}`, process.execPath, "--preload", join(sdk, "chrona-sdk-loader.ts"),
      ] } });
    }
    return sandbox.startModule!(input);
  } };
  const backend = restore ? await db.module.findFirstOrThrow({ where: { workspaceId, name: testProviderManifest.name } }) : await db.module.create({ data: { workspaceId, name: testProviderManifest.name } });
  const manifest = moduleManifestSchema.parse({ ...testProviderManifest, register: true, requires: { "kernel.lifecycle": "^1.1.0" }, tools: [
    ...testProviderManifest.tools.filter(tool => tool.name !== "complete").map(tool => tool.name === "transcript"
      ? { ...tool, parameters: { ...tool.parameters, properties: { ...tool.parameters.properties, runId: { type: "string" } } } } : tool),
    { name: 'worktree', description: 'Create a test worktree', visibility: ['modules'], idempotent: true, agentTool: false,
      parameters: { type: 'object', properties: { providerId: { type: 'string' }, path: { type: 'string' }, base: { type: 'string' }, requestKey: { type: 'string' } } }, output: {} },
    { name: "inspect", description: "Inspect the synthetic workspace", visibility: ["kernel"],
      parameters: { type: "object", properties: { query: { type: "string" }, version: { type: "number" }, args: { type: "object", properties: {}, additionalProperties: true },
        providerId: { type: "string" }, operationId: { type: "string" }, configurationRevision: { type: "string" } } }, output: {} },
  ] });
  if (!restore) {
    await installTestModuleVersion(ports, backend, manifest);
    await db.module.update({ where: { id: backend.id }, data: { dataSchema: manifest.data.schema } });
  }
  const modules = new Map<string, { id: string; hash: string }>();
  const directories = ["web", "chat", "files"].map(name => join(release, name));
  if (withNotify || mailCertificate) directories.push(join(release, "notify"));
  if (mailCertificate) directories.push(join(release, "mail"));
  if (restore) {
    const context = moduleContext(ports, workspaceId);
    const state = await db.$transaction(tx => installedGeneration(tx, workspaceId));
    const selections = [];
    for (const row of state.modules) {
      assert.equal(row.status, "paused");
      const version = await db.moduleVersion.findFirstOrThrow({ where: { moduleId: row.id, hash: row.activeHash!, status: "approved" } });
      await ensureVersionMaterial(context, version);
      modules.set(row.name, { id: row.id, hash: version.hash });
      selections.push({ name: row.name, hash: version.hash, resume: true });
    }
    const trial = await trialPages(context, Object.fromEntries(selections.map(item => [item.name, item.hash])), {});
    assert.deepEqual(trial.registrations.map(item => [item.name, item.pages.sort()]).sort(), [
      ["chat", ["main"]], ["files", ["main", "preview", "sidebar", "workspace"]],
    ]);
    assert.ok(state.generationId);
    await activateGeneration(context, state.generationId, state.baseline);
  } else for (const directory of directories) {
    const manifest = moduleManifestSchema.parse(await Bun.file(join(directory, "module.json")).json());
    const files = await snapshotModuleMaterial(dirname(directory), basename(directory));

    const hash = await storeVersionMaterial(join(dataDir, "platform"), files);
    const { id } = await db.module.create({ data: { workspaceId, name: manifest.name, status: "paused", dataSchema: manifest.data.schema } });
    const version = await db.moduleVersion.create({ data: { moduleId: id, hash, manifest, source: "user", status: "approved", intent: {}, report: {} } });
    await ensureVersionMaterial(moduleContext(ports, workspaceId), version);
    modules.set(manifest.name, { id, hash });
  }
  if (!restore) {
    const context = moduleContext(ports, workspaceId);
    const lock = Object.fromEntries([...modules].map(([name, item]) => [name, item.hash]));
    lock[backend.name] = (await db.module.findUniqueOrThrow({ where: { id: backend.id } })).activeHash!;
    const declarations = Object.fromEntries(Object.keys(lock).map(name => [name, {}]));
    const sources = { "chrona.config.ts": "export const systemConfig = " + JSON.stringify({ modules: declarations }) };
    const target = await buildGeneration(context, { sources }, lock);
    await activateGeneration(context, target.id);
  }
  const config = join(dataDir, "platform", "data", modules.get("web")!.id);
  await mkdir(config, { recursive: true, mode: 0o700 });
  if (restore) assert.equal(await Bun.file(join(config, "web-host.json")).exists(), false);
  await writeFile(join(config, "web-host.json"), JSON.stringify({ apiKey: setupKey }), { mode: 0o600 });
  const viewer = modules.get("files")!;
  const activation = withNotify ? await recordModuleActivation(moduleContext(ports, workspaceId), db,
    { moduleId: viewer.id, hash: viewer.hash, previousHash: null }) : null;
  cleanup.defer(() => steward.stop());
  await moduleSupervisor(ports).reconcile();
  await provider.registered;
  const app = await createServerApp({ steward });
  const eventConnections = new Set<ReadableStreamDefaultReader<Uint8Array>>();
  let closeEvents: (() => void) | undefined;
  let allowed = Promise.resolve();
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, idleTimeout: 0,
    fetch: async request => {
      if (!stream || new URL(request.url).pathname !== "/api/web/events") return app.fetch(request);
      await allowed;
      const response = await app.fetch(request);
      if (!response.ok || !response.body) return response;
      const reader = response.body.getReader();
      eventConnections.add(reader);
      const forget = () => eventConnections.delete(reader);
      void reader.closed.then(forget, forget);
      let closed = false;
      return new Response(new ReadableStream<Uint8Array>({
        start(controller) {
          closeEvents = () => { closed = true; controller.close(); void reader.cancel(); };
        },
        async pull(controller) {
          const { done, value } = await reader.read();
          if (closed) return;
          if (done) { closed = true; controller.close(); }
          else controller.enqueue(value);
        },
        cancel() { closed = true; return reader.cancel(); },
      }), response);
    },
  });
  if (mailCertificate) ports.publicUrl = server.url.origin;
  cleanup.defer(() => server.stop(true));
  steward.start();
  const resources = cleanup.move();
  const owner = { ...kernelOrigin(workspaceId), caller: { kind: "owner" as const, via: null } };
  return { dataDir, databaseDir, origin: server.url.origin, projectPath, report, modules, provider,
    pageInvocationCount: () => db.moduleInvocation.count({ where: { mode: 'sync', runId: null, OR: [
      { target: 'web', tool: { in: ['page-set', 'publish'] } },
      { target: 'chat', tool: { in: ['execute', 'draft'] }, callerModuleId: modules.get('web')!.id },
    ] } }),
    async document(path: string, content?: string) {
      return (await callSync(ports, owner, content === undefined ? "files.read" : "files.write",
        content === undefined ? { path } : { path, content })).output;
    },
    async stopDrained() {
      await server.stop(false);
      const supervisor = moduleSupervisor(ports);
      const deadline = Date.now() + 10_000;
      while (!supervisor.tryQuiesce()) {
        if (Date.now() >= deadline) throw new Error("Cannot export a busy instance");
        await Bun.sleep(20);
      }
      await steward.stop();
      await db.$disconnect();
    },
    async exportStopped(path: string) {
      await this.stopDrained();
      backupSqliteDatabase(databaseUrl, path, dataDir, undefined, { preserveSecrets: true, manifest: true });
    },
    async questionNotice() {
      const facts = await db.kernelFact.findMany({ where: { workspaceId } });
      return facts.map(row => row.payload as { type: string; data: { run: string; questionId: string } }).find(row => row.type === 'notice')?.data;
    },
    eventConnections: () => eventConnections.size,
    runEventReads: () => runEventReads,
    disconnectEvents() {
      const reconnect = Promise.withResolvers<void>();
      allowed = reconnect.promise;
      closeEvents?.();
      return reconnect.resolve;
    },
    async registerViewerAction(definition: Record<string, unknown>) {
      return callSync(ports, { ...kernelOrigin(workspaceId), caller: { kind: 'module', module: 'files', moduleId: viewer.id, hash: viewer.hash } },
        { moduleId: modules.get('web')!.id, tool: 'page-set' }, definition);
    },
    async registerAsChat(definition: Record<string, unknown>) {
      const chat = modules.get("chat")!;
      const web = modules.get("web")!;
      return callSync(ports, { ...kernelOrigin(workspaceId), caller: { kind: "module", module: "chat", moduleId: chat.id, hash: chat.hash } },
        { moduleId: web.id, tool: "page-set" }, definition);
    },
    async seedToday() {
      const approval = await createApprovals({ db, workspaceId, now: ports.now }).create({ action: "modify_external",
        title: "Review the proposed change", detail: "Today fixture approval", preview: "Inspect the change", payload: {} });
      await recordModuleOutputMismatch(db, { workspaceId, moduleId: viewer.id, hash: viewer.hash, activationId: activation!.activationId,
        tool: "preview", callId: "today-preview-failure", issues: ["Fixture output violates its contract"], now: ports.now() });
      await callSync(ports, kernelOrigin(workspaceId), "notify.send", { key: "today-report", level: "web", title: "Report delivered", body: "The report is ready." });
      const created = await callSync(ports, owner, "chat.create", { requestKey: "today-resume", providerId, emptyTools: true });
      const conversation = JSON.parse((created.output as { json: string }).json) as { id: string };
      await callSync(ports, owner, "chat.edit", { id: conversation.id, patch: JSON.stringify({ title: "Continue the existing report" }) });
      return { approval, conversation };
    },
    async pauseSources() {
      for (const id of [modules.get("notify")!.id, backend.id]) {
        await steward.service.forWorkspace(workspaceId).modules.disable(id, "cli");
      }
    },
    [Symbol.asyncDispose]: () => resources.disposeAsync() };
}
