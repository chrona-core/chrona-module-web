import { createHash } from 'node:crypto';
import { appendFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createServerApp } from '../../Chrona/apps/server/src/app';
import { createStewardRuntime } from '../../Chrona/apps/server/src/steward-runtime';
import { moduleManifestSchema, runtimeStartSchema, type ProviderInteraction, type RuntimeOutcome } from '../../Chrona/packages/contracts/src/steward';
import { installTestModuleVersion } from '../../Chrona/packages/kernel/src/__testing__/module-release-test-fixture';
import { testDb } from '../../Chrona/packages/kernel/src/__testing__/test-db';
import { testModuleProcess } from '../../Chrona/packages/kernel/src/__testing__/module-test-process';
import { testProviderManifest } from '../../Chrona/packages/kernel/src/__testing__/test-provider-process';
import { admitContextPrimitive } from '../../Chrona/packages/kernel/src/agent/agent-context';
import { createProviderChannel } from '../../Chrona/packages/kernel/src/agent/provider-channel';
import { createRuns, liveRuns } from '../../Chrona/packages/kernel/src/execution/runs';
import { snapshotModuleMaterial, storeVersionMaterial } from '../../Chrona/packages/kernel/src/modules/module-artifacts';
import { callStatus, callSync, kernelOrigin, moduleCallbackContractHash } from '../../Chrona/packages/kernel/src/modules/module-calls';
import { moduleIncidents } from '../../Chrona/packages/kernel/src/modules/module-diagnostics';
import { createTools } from '../../Chrona/packages/kernel/src/tools';
import { createDirectoryBrowser } from '../../chrona-provider-kit/src/transport/directories';
import { describePreviewPath, streamPreviewFile } from '../../chrona-provider-kit/src/transport/files';
import { createPreviewBridge } from '../../chrona-provider-kit/src/transport/preview-bridge';

export const setupKey = 'synthetic-s9-web-bootstrap', password = 'synthetic-s9-web-password';
export const mcpKey = 'synthetic-s9-mcp-client', marker = 'synthetic-s9-private-token';
export const providerId = 'phase-d-preview', previewPrompt = 'Open the isolated report and diagram';
export const reportTitle = 'Readable fixture report';
const root = resolve(import.meta.dir, '../..');
const fileName = 'evidence.md';
const asText = { type: 'string' } as const;

async function viewerMaterial() {
  const source = ['module.json', 'index.ts'];
  const paths = ['page.js', 'page.css', 'page.vendor.css', 'vendor-0.js'].map(name => `dist/${name}`);
  const files = await Promise.all([...source, ...paths].map(async path => ({ path, bytes: await readFile(join(root, 'chrona-module-file-viewer', path)) })));
  return [...files, { path: 'chrona-material.json', bytes: Buffer.from(JSON.stringify({ schema: 1, source,
    artifacts: files.slice(source.length).map(({ path, bytes }) => ({ path, sha256: createHash('sha256').update(bytes).digest('hex') })),
    build: { commands: ['bun run build'], toolchain: 'File Viewer checkout', target: 'browser' },
  })) }];
}

export async function externalIsolationFixture(certificate: string, beacon: string) {
  await using cleanup = new AsyncDisposableStack();
  const dataDir = await mkdtemp(join(tmpdir(), 'chrona-s9-'));
  cleanup.defer(() => rm(dataDir, { recursive: true, force: true }));
  const db = testDb({ injectedAgent: false });
  const dbFile = (await db.$queryRawUnsafe<{ name: string; file: string }[]>('PRAGMA database_list')).find(row => row.name === 'main')!.file;
  cleanup.defer(async () => { try { await db.$disconnect(); } finally { await rm(dirname(dbFile), { recursive: true, force: true }); } });
  const workspaceId = (await db.workspace.create({ data: { name: 'Isolated S9' } })).id;
  const runtime = createStewardRuntime(db, { dataDir, tickSeconds: 0.25, timers: globalThis });
  const sdk = join(dataDir, 'platform/node_modules/chrona');
  const { ports } = runtime;
  const owner = { ...kernelOrigin(workspaceId), caller: { kind: 'owner' as const, via: null } };
  const file = join(dataDir, fileName);
  const html = `<script>window.s9Active = true; fetch('${beacon}/script')</script>`;
  const report = `# ${reportTitle}\n\n${html}\n\n<img src="${beacon}/file" onload="window.s9Active=true">\n`;
  const diagram = `flowchart LR\n A[Readable diagram] --> B[Done]\n click A href "${beacon}/diagram"\n click B call s9Active()\n %% ${html}`;
  await writeFile(file, report);
  const directories = await createDirectoryBrowser(dataDir, [dataDir]);
  const bridge = createPreviewBridge();
  cleanup.defer(() => bridge.stop());
  const dispatchFile = join(dataDir, 'mcp-dispatch.log');
  await appendFile(join(sdk, 'sdk.ts'), `\nimport { appendFileSync as appendS9 } from 'node:fs';
if (process.env.CHRONA_MODULE_NAME === 'mcp') {
const original = chrona.call;
let drop = true;
chrona.call = async (target, args, options) => {
  if (target?.tool !== 'apply') return original(target, args, options);
  appendS9(${JSON.stringify(dispatchFile)}, JSON.stringify({target, key:options.key, expectedTarget:options.expectedTarget})+'\\n');
  const output = await original(target, args, options);
  if (drop) { drop = false; throw new ModelError('unknown', 'Reply lost after write; Authorization: Bearer ${marker}'); }
  return output;
};
}
`);
  const backend = await db.module.create({ data: { workspaceId, name: testProviderManifest.name, activeHash: 'fixture', status: 'active' } });
  const operations = new Map<string, RuntimeOutcome>();
  const provider = testModuleProcess(async ({ trigger }, call) => {
    const invoke = async (target: string, args: object) => {
      const reply = await call('call', { target, args, mode: 'sync', reply: true, key: crypto.randomUUID() }) as { error?: { message: string }; result?: { output: unknown } };
      if (reply.error) throw Error(reply.error.message);
      return reply.result?.output;
    };
    if (trigger.kind === 'activated') {
      await invoke('agent.register', { id: providerId, name: 'S9 preview provider', protocolVersion: 1,
        capabilities: { conversation: true, completion: false, native: false, images: false, interactions: false, resume: true, liveTranscript: true },
        endpoints: { health: 'health', start: 'start', status: 'status', inject: 'inject', abort: 'abort', release: 'release', transcript: 'transcript', inspect: 'inspect' },
        inspections: ['environment', 'models', 'preview'].map(query => ({ query, scope: 'provider', version: 1 })) });
      return {};
    }
    if (trigger.kind !== 'tool') return {};
    const { id, args } = trigger;
    if (id === 'health') return { result: { name: 'S9 preview provider', available: true, complete: false, supportsRunModel: true, sandboxed: false, error: null } };
    if (id === 'inspect') {
      const input = args.args as { action?: string; path: string; baseDir?: string; revision: string; range?: string };
      const data = args.query === 'environment'
        ? { locality: 'local', hostId: 'local', hostName: 'S9', driver: 'fixture', driverLabel: 'Fixture', defaultCwd: dataDir,
          homeDir: dataDir, directoryPolicy: directories.policy, platform: process.platform }
        : args.query === 'models' ? { defaultModel: 'fixture/preview', nextCursor: null, models: [{ id: 'fixture/preview', label: 'Preview', effort: null }] }
        : bridge.offer(async signal => input.action === 'content' ? streamPreviewFile(directories, input, input.revision, signal, input.range)
          : Response.json(await describePreviewPath(directories, input)));
      return { result: { query: args.query, version: args.version, data } };
    }
    if (id === 'start') {
      const start = runtimeStartSchema.parse(args);
      const outcome: RuntimeOutcome = { outcome: 'finished', sessionId: start.sessionDir, error: null };
      operations.set(start.operationId, outcome);
      setTimeout(() => void invoke('runtime-callback.event', { callbackId: start.callbacks, event: { kind: 'settled', operationId: start.operationId, outcome } })
        .catch(error => console.error(JSON.stringify({ component: 's9-provider', event: 'settlement_failed', error: String(error) }))), 10);
      return { result: { operationId: start.operationId } };
    }
    if (id === 'status') return { result: { operationId: args.operationId, outcome: operations.get(String(args.operationId)) ?? null, failure: false } };
    if (id === 'transcript') {
      const at = new Date().toISOString();
      return { result: [
        { kind: 'text', id: 'fixture-preview', at, text: `\`\`\`mermaid\n${diagram}\n\`\`\`\n\n [Open evidence](${file})` },
        { kind: 'tool', id: 'fixture-call', at, tool: 'fixture', callId: 'fixture-secret', args: `Authorization: Bearer ${marker}` },
        { kind: 'result', id: 'fixture-result', at, tool: 'fixture', callId: 'fixture-secret', text: `Read failed: Authorization: Bearer ${marker}`, error: true },
      ] };
    }
    if (id === 'abort') return { result: { requested: true } };
    return { result: { released: true } };
  });
  const sandbox = ports.sandbox!;
  ports.sandbox = { ...sandbox, startModule(input) {
    const name = input.identity.name;
    if (name === testProviderManifest.name) return provider.startModule(input);
    if (name === 'mail') return sandbox.startModule!({ ...input, entry: { path: 'index.ts', runtime: 'env', args: [
      `NODE_EXTRA_CA_CERTS=${certificate}`, `CHRONA_SDK=${sdk}`, process.execPath, '--preload', join(sdk, 'chrona-sdk-loader.ts'),
    ] } });
    return sandbox.startModule!(input);
  } };
  ports.packages = { async install({ dir }) {
    const dependencies = join(dir, 'node_modules');
    if (await Bun.file(join(dir, 'draft-mime.ts')).exists()) await cp(join(root, 'chrona-module-mail/node_modules'), dependencies, { recursive: true });
    else {
      await mkdir(dependencies);
      if (await Bun.file(join(dir, 'authentication.ts')).exists()) {
        await cp(join(root, 'chrona-module-mcp/node_modules/zod'), join(dependencies, 'zod'), { recursive: true, dereference: true });
      }
    }
    return { errors: [], installed: { npm: true, python: false, packages: {} } };
  } };
  await installTestModuleVersion(ports, backend, moduleManifestSchema.parse({ ...testProviderManifest, activated: true, tools: [
    ...testProviderManifest.tools.filter(tool => tool.name !== 'complete').map(tool => tool.name === 'transcript'
      ? { ...tool, readOnly: true, parameters: { ...tool.parameters, properties: { ...tool.parameters.properties, runId: asText } } } : tool),
    { name: 'inspect', description: 'Read the synthetic project', visibility: ['kernel'], parameters: { type: 'object',
      properties: { query: asText, args: { type: 'object', properties: {}, additionalProperties: true }, version: { type: 'number' }, providerId: asText, operationId: asText, configurationRevision: asText } }, output: {} },
  ] }));
  const modules = new Map<string, { id: string; hash: string; manifest: ReturnType<typeof moduleManifestSchema.parse> }>();
  for (const name of ['web', 'chat', 'notify', 'mail', 'file-viewer', 'mermaid', 'mcp']) {
    const files = name === 'file-viewer' ? await viewerMaterial() : await snapshotModuleMaterial(root, `chrona-module-${name}`);
    if (name === 'mcp' && !files.some(file => file.path === 'authentication.ts')) {
      const metadata = files.find(file => file.path === 'chrona-material.json')!;
      const record = JSON.parse(Buffer.from(metadata.bytes).toString());
      record.source.push('authentication.ts');
      metadata.bytes = Buffer.from(JSON.stringify(record));
      files.push({ path: 'authentication.ts', bytes: await readFile(join(root, 'chrona-module-mcp/authentication.ts')) });
    }
    const manifest = moduleManifestSchema.parse(JSON.parse(Buffer.from(files.find(file => file.path === 'module.json')!.bytes).toString()));
    const hash = await storeVersionMaterial(join(dataDir, 'platform'), files);
    const { id } = await db.module.create({ data: { workspaceId, name: manifest.name, status: 'active', activeHash: hash } });
    await db.moduleVersion.create({ data: { moduleId: id, hash, manifest, source: 'user', status: 'approved', intent: {}, report: {} } });
    modules.set(manifest.name, { id, hash, manifest });
  }
  for (const [name, config, apiKey] of [['web', 'web-host.json', setupKey], ['mcp', 'mcp-host.json', mcpKey]]) {
    const directory = join(dataDir, 'platform', 'data', modules.get(name!)!.id);
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, config!), JSON.stringify({ apiKey }), { mode: 0o600 });
  }
  const writer = await db.module.create({ data: { workspaceId, name: 's9-writer', status: 'active' } });
  const writesFile = join(dataDir, 'writes');
  await writeFile(writesFile, '');
  await writeFile(dispatchFile, '');
  const writerHash = await installTestModuleVersion(ports, writer, moduleManifestSchema.parse({ manifestVersion: 1, version: "0.1.0", name: writer.name, entry: 'index.ts', effects: [], keepAlive: true,
    tools: ['apply', 'approve-write'].map(name => ({ name, description: 'Write the test receipt', visibility: ['owner'], sideEffects: ['write_data'],
      policy: name === 'approve-write' ? 'ask' : 'allow', parameters: { type: 'object', required: ['label'], properties: { label: asText } }, output: {} })),
  }), 's9-writer', `import { on, ModelError } from 'chrona';
import { appendFile } from 'node:fs/promises';
on('tool', async ({args,call}) => {
  if (args.label === 'failure') throw new ModelError('failed','Fixture error. Authorization: Bearer ${marker}');
  await appendFile(${JSON.stringify(writesFile)}, call.key+'\\n');
  return {result:{receipt:call.key}};
});`);
  cleanup.defer(() => runtime.stop());
  const app = await createServerApp({ steward: runtime });
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: app.fetch, idleTimeout: 0 });
  ports.publicUrl = server.url.origin;
  cleanup.defer(() => server.stop(true));
  runtime.start();

  async function draftRun() {
    // Use explicit one-invocation confirmation for the owner write, independently of the tool's default policy.
    const chat = modules.get('chat')!, mail = modules.get('mail')!;
    const principal = { workspaceId, ownerId: 'owner', caller: { kind: 'module' as const, moduleId: chat.id, hash: chat.hash } };
    const context = await admitContextPrimitive(ports, principal, 'context', { requestKey: 's9-draft-context' }) as { contextId: string };
    const contract = mail.manifest.tools.find(tool => tool.name === 'save-server-draft')!;
    const submit = (requestKey: string, expectedContractHash: string) => admitContextPrimitive(ports, principal, 'run', { requestKey,
      contextId: context.contextId, lane: 'background', attachments: [], prompt: 'Save the exact server draft', tools: [
        { moduleId: mail.id, tool: contract.name, confirmation: { previewFields: ['id', 'subject'] }, expectedHash: mail.hash, expectedContractHash },
      ] });
    await submit('s9-exact-contract', moduleCallbackContractHash(contract));
    const runs = createRuns(ports, workspaceId);
    const run = await runs.claimNext('background');
    if (!run) throw Error('The draft test could not claim its controlled Run');
    const questions: ProviderInteraction[] = [];
    const channel = createProviderChannel(ports, run, async item => { if (item.status === 'pending') questions.push(item); });
    liveRuns.set(run.id, { done: Promise.resolve(), inject: async () => {}, abort: async () => {} });
    const tools = createTools(ports);
    return { questions, stale: () => submit('s9-stale-contract', 'f'.repeat(64)),
      invoke: (key: string, args: object, timeoutSeconds = 10) => tools.call(run.token, 'm_mail_save_server_draft', args, { key, timeoutSeconds }),
      decide: (question: ProviderInteraction, answer: { decision: 'submit'; value: 0 } | { decision: 'cancel' }) =>
        admitContextPrimitive(ports, principal, 'respond', { runId: run.id, questionId: question.id, requestKey: crypto.randomUUID(), answer }),
      async close() { liveRuns.delete(run.id); await channel.close(); await runs.finish(run.id, { outcome: 'finished', sessionId: null, error: null }, { stopEvidence: 'provider_exited' }); },
    };
  }

  const resources = cleanup.move();
  return { origin: server.url.origin, modules, report, file, diagram, draftRun, writer,
    async readTool(target: Parameters<typeof callSync>[2], args: object) { return (await callSync(ports, owner, target, args)).output; },
    async mcpStatus(key: string) { const mcp = modules.get('mcp')!;
      return callStatus(ports, { ...owner, caller: { kind: 'module', module: 'mcp', moduleId: mcp.id, hash: mcp.hash } }, { target: { moduleId: writer.id, tool: 'apply' }, key }); },
    expectedWriter: { moduleId: writer.id, hash: writerHash },
    writes: async () => (await readFile(writesFile, 'utf8')).trim().split('\n').filter(Boolean),
    dispatches: async () => (await readFile(dispatchFile, 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line)),
    errorLog: () => moduleIncidents(db, workspaceId, writer.id),
    [Symbol.asyncDispose]: () => resources.disposeAsync(),
  };
}
