import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test, viewports } from './browser-test.fixture';
import { webAssets } from './web-assets';
import { createRegistrationTest } from './registration-test';

const root = join(import.meta.dir, '../release');
const chat = join(root, 'chat/dist');
const registered = { module: 'chat', moduleId: 'chat', id: 'main', title: 'Chat', layout: 'workspace', revision: '1', hash: 'fixture', hasStyle: true, content: { tool: 'attachment-content' }, transfer: { tool: 'file-transfer' }, tools: ['catalog', 'list', 'read', 'transcript-page', 'project', 'browse-directories', 'workspace', 'draft', 'execute'], keyed: [], props: {} };
const transcript = [
  { kind: 'tool', tool: 'fixture.read', callId: 'read', args: JSON.stringify({ command: 'read example.txt\n  --check' }) },
  { kind: 'result', tool: 'fixture.read', callId: 'read', text: 'Expanded output\n'.repeat(40) },
  { kind: 'tool', tool: 'fixture.check', callId: 'check' },
  { kind: 'result', tool: 'fixture.check', callId: 'check', text: 'Check failed', error: true },
  { kind: 'tool', tool: 'subagent', callId: 'solo', subagent: {
    version: 1, id: 'solo', execution: 'provider', title: 'Dependency scan', status: 'completed', runtimeLabel: 'Pi', depth: 1, prompt: 'Scan dependencies',
  } },
  { kind: 'tool', tool: 'subagent', callId: 'audit', subagent: {
    version: 1, id: 'audit', batchId: 'parallel', execution: 'provider', title: 'Audit', status: 'completed', runtimeLabel: 'Pi', depth: 1,
    steps: [{ kind: 'tool', tool: 'read', callId: 'audit-read', argsSummary: 'fixture.txt' },
      { kind: 'text', text: '**Audit progress**' }, { kind: 'result', tool: 'read', callId: 'audit-read', text: 'Fixture audit passed' }],
    summary: '**Audit passed**\n\n| Check | Result |\n| --- | --- |\n| Dependency | `ok` |',
  } },
  { kind: 'tool', tool: 'chat.delegate', callId: 'verify', subagent: {
    version: 1, id: 'verify', batchId: 'parallel', execution: 'chrona', title: 'Verify', status: 'waiting', runtimeLabel: 'Chrona', depth: 1,
    conversationId: 'delegated', runId: 'child-run', pendingApproval: { id: 'approval', tool: 'fixture.write' },
  } },
];
const fileViewer = join(root, 'files/dist');
const filePage = { module: 'files', moduleId: 'files', id: 'preview', title: 'File preview', layout: 'document', surface: 'modal', match: { slot: 'chat.file-preview' }, revision: '1', hash: 'fixture', hasVendorJavascript: true, tools: [], keyed: [], props: {} };
const workspacePage = { ...filePage, id:'workspace', surface:'inline', match:{slot:'files.workspace'}, hasStyle:true };
const mermaid = join(root, 'mermaid/dist');
const diagram = 'graph TD\n  A[Start] --> B[Finish]';
test('[WEB-070] [CHAT-050] [WEB-056] [WEB-026] [CHAT-066] [CHAT-067] [CHAT-068] [CHAT-069] [CHAT-083] [FILES-106] [CHAT-090] Chat preserves viewport, task and conversation behavior', async ({ page }, testInfo) => {
  test.slow();
  const register = (name: string) => createRegistrationTest(join(import.meta.dir, `../chrona-module-${name}/index.ts`),
    { manifest: join(root, name, 'module.json') });
  const registration = await register('mermaid');
  const renderers = await (async () => {
    try {
      await registration.activate();
      assert.deepEqual(await registration.callTool('preview', { source: diagram }), { source: diagram });
      const pages = await registration.pages.list(true, 'inline');
      assert.deepEqual(pages.map(page => page.id), ['markdown', 'tool-result']);
      return pages;
    } finally {
      await registration.close();
    }
  })();
  const panels = await Promise.all(['files', 'remind', 'token-usage'].map(async name => {
    const module = await register(name);
    try {
      await module.activate();
      const [entry] = await module.pages.list(true, 'inline', 'workspace.sidebar');
      assert(entry && entry.id === 'sidebar');
      assert.deepEqual(entry.tools, [name === 'token-usage' ? 'overview' : 'list']);
      const bundle = await module.pages.get(name, 'sidebar');
      assert(bundle);
      return { entry, bundle };
    } finally { await module.close(); }
  }));
  let inlineMode: 'review' | 'inactive' | 'active' | 'broken' | 'conflict' = 'inactive';
  let emptyWorkspace = false, largeWorkspace = false;
  let libraryRequests = 0;
  let remoteModelReads = 0;
  let inlineHasNewMessage = false;
  let inlineContext: string | null = 'current';
  const nextUsage = Promise.withResolvers<void>();
  let historyGate: ReturnType<typeof Promise.withResolvers<void>> | undefined;
  const refreshStarted = Promise.withResolvers<void>();
  let historyReads = 0;
  let windowCount = 105;
  const archiveGate = Promise.withResolvers<void>();
  let archiveAttempts = 0;
  const growthMessages = Array.from({ length: 300 }, (_, i) => ({ id: String(i), role: 'user', text: ('long ' + i + ' ').repeat(20 + i % 60) }));
  let growing = 'First fragment';
  const growthReceipt = Promise.withResolvers<void>();
  let growthGate: ReturnType<typeof Promise.withResolvers<void>> | undefined;
  let growthReads = 0;
  const usageRequests: string[] = [];
  let backgroundStatus: 'running' | 'waiting' | 'completed' = 'waiting';
  let backgroundStartedAt = new Date(Date.now() - 15_000).toISOString();
  let parentContinues = false;
  const publish = (id: string) => {
    const event = { type: 'module.event', moduleId: 'chat', module: 'chat', topic: 'conversation.updated', payload: { id } };
    for (const stream of eventStreams) stream.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
  };
  const eventStreams = new Set<ReadableStreamDefaultController<Uint8Array>>();
  const encoder = new TextEncoder();
  let fileReads = 0, directoryReads = 0;
  let previewedFile: { providerId: string; path: string } | undefined;
  let sentDraft: string | undefined;
  const sendReceipt = Promise.withResolvers<void>();
  const supplementReceipt = Promise.withResolvers<void>();
  const bothSupplements = Promise.withResolvers<void>();
  const supplements: { key: string; kind: string; input: { runId: string; text: string } }[] = [];
  let queued = true;
  const streamConversation = () => ({ ...conversation, id: 'stream',
    queue: { version: queued ? 1 : 2, items: queued ? [{ id: 'queued', text: 'Queued instruction' }] : [] }, messages: conversation.messages.slice(0, 48), active: {
    runId: 'live-tool', providerId: 'pi', transcript: [{ kind: 'tool', tool: 'bash', callId: 'live-command', args: '{"command":"fixture"}', output: toolOutput }],
  } });
  let toolOutput: string | undefined;
  const usage = { scope: 'run', cost: 0, input: 40, output: 2, total: 42, cacheRead: 0, cacheWrite: 0 };
  let savedDraftPatch: Record<string, unknown> | null = null;
  const binding = { locality: 'local', hostId: 'local', hostName: 'Local', path: `/work/projects/${'very-long-folder-name/'.repeat(5)}checkout`, projectId: 'demo' };
  const table = ['| Name | Result |', '| --- | --- |', ...Array.from({ length: 16 }, (_, i) => `| Table row ${i + 1} | Pass |`)].join('\n');
  const conversation = {
    id: 'long', archived: false, pinned: false, title: 'Long conversation', updatedAt: '2026-01-01T00:00:00Z', revision: 0, draft: '',
    settings: { providerId: 'pi', model: 'openai/gpt-late', thinking: '', tools: [{ moduleId: 'files-id', tool: 'read' }] }, attachments: [], operations: [], deliveries: [], active: null,
    context: { contextId: 'current', providerId: 'pi' }, workspace: binding,
    messages: Array.from({ length: 50 }, (_, i) => i === 49
      ? { id: String(i), role: 'assistant', at: '2026-01-01T00:01:00Z', run: { runId: 'run', providerId: 'pi', contextId: 'current', events: [
        { kind: 'usage', payload: { value: { ...usage, contextTokens: 42, contextWindow: 200 } } },
        { kind: 'usage', payload: { value: { ...usage, contextTokens: null, contextWindow: null } } },
      ], transcript: [...transcript, { kind: 'text', text: `[Absolute path](/tmp/absolute.ts#L2) · [File URI](file:///tmp/source.ts#L3)\n\n![ATLAS](docs/atlas-ui/overview.webp)\n\n${table}` }], ended: true } }
      : { id: String(i), role: 'user', at: '2026-01-01T00:00:00Z', text: `Message ${i}`, attachments: i === 48 ? [{ id: 'attachment', name: 'fixture.png' }] : [] }),
  };
  const backgroundConversation = () => ({ ...conversation,
    ...(parentContinues && { active: { runId: 'next-turn', liveReply: 'Parent keeps writing' } }),
    messages: conversation.messages.map(message => !message.run ? message : {
    ...message, run: { ...message.run, transcript: message.run.transcript.map(part => 'subagent' in part && part.subagent?.id === 'verify'
      ? { ...part, subagent: { ...part.subagent, startedAt: backgroundStartedAt, status: backgroundStatus,
        ...(backgroundStatus === 'completed' ? { summary: 'Verification finished', endedAt: new Date().toISOString() } : {}),
        pendingApproval: backgroundStatus === 'waiting' ? part.subagent.pendingApproval : undefined } } : part) },
  }) });
  const rows = [
    { ...conversation, workspace: undefined },
    { id: 'pinned-row', title: 'Pinned focus', pinned: true, archived: false, unread: true, updatedAt: '2026-01-02T00:00:00Z', runState: 'running' as const },
    { id: 'project-waiting', title: 'Project waiting', pinned: false, archived: false, unread: true, updatedAt: '2026-01-02T00:00:00Z', workspace: binding, runState: 'waiting' as const },
    { id: 'project-failed', title: 'Failed conversation', pinned: false, archived: false, updatedAt: '2026-01-02T00:00:00Z', workspace: { ...binding, projectId: 'failed-project' }, runState: 'error' as const },
    { id: 'qq-channel', title: 'QQ relay chat', pinned: false, archived: false, unread: true, updatedAt: '2026-01-02T00:00:00Z', origin: { moduleId: 'qq-id', name: 'qq' }, runState: 'running' as const },
    ...Array.from({ length: 40 }, (_, i) => ({
      id: `row-${i}`, title: i === 0 ? 'WideConversationTitle'.repeat(6) : `Sidebar conversation ${i}`,
      pinned: false, updatedAt: '2026-01-01T00:00:00Z',
      workspace: i === 0 ? { ...binding, projectId: undefined } : undefined, archived: false,
    })),
    { id: 'archived', title: 'Archived fixture', pinned: false, updatedAt: '2026-01-01T00:00:00Z', archived: true },
  ];
  const provider = (id: string, name: string, available = true) => ({ id, name, available, capabilities: { conversation: true }, inspections: ['directories', 'workspace'].map(query => ({ query, version: 1, scope: 'provider' })) });
  const environment = (locality: string, hostName: string) => ({ locality, hostId: locality, hostName, driverLabel: 'Pi', directoryPolicy: { allowedRoots: [], mode: 'unrestricted' } });
  const model = (value: string, label: string) => ({ value, label, effort: { options: ['low', 'high'], default: 'high' } });
  const manyModels = [
    model('anthropic/claude', 'Claude'),
    ...Array.from({ length: 18 }, (_, i) => model(`openai/gpt-${i}`, `GPT ${i}`)),
    model('openai/gpt-late', 'GPT Late'),
  ];
  const catalog = {
    tools: [{ target: { moduleId: 'files-id', tool: 'read' }, module: 'files', name: 'read', label: 'Read file', description: 'Read workspace file', available: true }],
    projects: [{ id: 'demo', name: 'Example project', binding }, { id: 'failed-project', name: 'Failed project', binding }],
    providers: [provider('pi', 'Pi'), provider('remote-gpu-pi', 'GPU · Pi'), provider('remote-offline-pi', 'Offline · Pi', false)],
    configs: {
      pi: { environment: environment('local', 'Local'), models: manyModels, defaultModel: 'openai/gpt-0' },
      'remote-gpu-pi': { environment: environment('remote', 'GPU'), modelsPending: true, models: [] },
      'remote-offline-pi': { environment: { ...environment('remote', 'Offline'), hostId: 'offline' }, offline: true, offlineReason: 'Fixture offline', models: [] },
    },
  };
  const webAsset = webAssets(join(root, 'web'));
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request, server) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/runtime/') || path === '/style.css') return webAsset(request);
    if (path === '/api/web/pages/chat/main/source') return new Response(Bun.file(join(chat, 'ui.js')));
    if (path === '/api/web/pages/chat/main/file' || path === '/api/web/file-preview/11111111-1111-4111-8111-111111111111') return new Response(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ZsAAAAASUVORK5CYII=', 'base64'), { headers: { 'content-type': 'image/png' } });
    if (path === '/api/web/pages/chat/main/style') {
      const css = await Bun.file(join(chat, 'ui.css')).text();
      return new Response(`@layer module-custom { @scope ([data-chrona-app="chat"][data-chrona-revision="1"]) { ${css} } }`, { headers: { 'content-type': 'text/css' } });
    }
    const panel = panels.find(({ entry }) => path.startsWith('/api/web/pages/' + entry.module + '/sidebar/'));
    if (panel && path.endsWith('/source')) return new Response(panel.bundle.javascript, { headers: { 'Content-Type': 'text/javascript' } });
    if (panel && path.endsWith('/style')) return new Response(panel.bundle.css, { headers: { 'Content-Type': 'text/css' } });
    if (path.startsWith('/api/web/pages/review/')) return new Response(
      'import {useModuleHost} from "@chrona/web-ui"; export default function Review(){ const {input} = useModuleHost().props; return input.rows ? "Table: " + input.rows.length : "Section: " + input.outputId; }', { headers: { 'Content-Type': 'text/javascript' } });
    if (path === '/api/web/pages') {
      if (request.url.endsWith('surface=modal')) return Response.json([filePage]);
      if (!request.url.endsWith('surface=inline')) return Response.json([registered]);
      if (inlineMode === 'inactive') return Response.json([workspacePage]);
      if (inlineMode === 'review') return Response.json(['chat.markdown-table', 'chat.model-output-footer'].map(slot => ({
        ...registered, module: 'review', moduleId: 'review', id: slot.slice(5), surface: 'inline', match: { slot }, hasStyle: false,
      })));
      if (inlineMode === 'broken') return Response.json([{ ...renderers[0], revision: 'broken' }]);
      if (inlineMode === 'conflict') return Response.json([renderers[0], { ...renderers[0], id: 'duplicate' }]);
      return Response.json([workspacePage, ...renderers, ...panels.map(panel => panel.entry)]);
    }
    if (path === '/api/web/file-preview' && request.method === 'POST') {
      const args = await request.json();
      if (args.action === 'stat') {
        if (args.path === 'docs/atlas-ui/overview.webp') {
          assert.equal(args.providerId,'pi');
          assert.deepEqual(args.run,{id:'long',runId:'run'});
          return Response.json({kind:'image',name:'overview.webp',path:'/work/docs/atlas-ui/overview.webp',url:'/api/web/file-preview/11111111-1111-4111-8111-111111111111'});
        }
        previewedFile = args;
        if (args.path === 'notes/other.ts') return Response.json({kind:'text',name:'other.ts',path:args.path,url:'/api/web/file-preview/fixture',text:'const message = "Hello";\n// read data\nexport function count(items: string[]) { return items.length + 123; }',revision:'r2'});
        if (args.path === 'notes/example.md') return Response.json({ kind:'text', path:binding.path + '/' + args.path, name:'example.md', revision:'r1', text:'First line\nSecond line\nThird line\n\n[Local reference](./other.ts)\n\n' + 'More text\n\n'.repeat(60), url:'/api/web/file-preview/fixture' });
        return Response.json({ kind: 'text', path: args.path, name: args.path.split('/').at(-1), revision:'r1', url: '/api/web/file-preview/fixture' });
      }
    }
    if (path === '/api/web/file-preview/fixture') { fileReads++; return new Response('First line\nSecond line\nThird line'); }
    if (path.startsWith('/api/web/pages/mermaid/')) {
      const asset = path.split('/').at(-1);
      if (path.includes('/broken/')) return new Response(null, { status: 404 });
      if (asset === 'source' || asset === 'vendor-0.js') return new Response(Bun.file(join(mermaid, asset === 'source' ? 'page.js' : asset)));
      if (asset === 'style') return new Response(Bun.file(join(mermaid, 'page.css')));
    }
    if (path.startsWith('/api/web/pages/files/preview/') || path.startsWith('/api/web/pages/files/workspace/')) {
      if (path.endsWith('/style')) return new Response(Bun.file(join(fileViewer, 'page.css')));
      const asset = path.split('/').at(-1);
      if (asset === 'source' || (asset && /^vendor-\d+\.js$/.test(asset))) return new Response(Bun.file(join(fileViewer, asset === 'source' ? 'page.js' : asset)));
    }
    if (path === '/api/web/bootstrap') return Response.json({ authenticated: true, authStatus: { authenticated: true, passwordSet: true }, pages: [registered], modules: [] });
    if (path === '/api/web/events') {
      if (inlineMode !== 'active') return new Response(': connected\n\n', { headers: { 'content-type': 'text/event-stream' } });
      server.timeout(request, 0);
      let stream: ReadableStreamDefaultController<Uint8Array>;
      return new Response(new ReadableStream<Uint8Array>({
        start(controller) {
          stream = controller;
          eventStreams.add(stream);
          stream.enqueue(encoder.encode(': connected\n\n'));
        },
        cancel() { eventStreams.delete(stream); },
      }), { headers: { 'content-type': 'text/event-stream' } });
    }
    if (path === '/api/web/call') {
      const { target, args } = await request.json();
      if (target === 'files.list') { libraryRequests++; return Response.json({ entries: [] }); }
      if (target === 'chat.workspace' && args.action === 'list') {
        directoryReads++;
        assert.equal(args.path, binding.path);
        assert.equal(args.providerId, 'pi');
        return Response.json({ truncated: false, entries: emptyWorkspace ? [] : largeWorkspace && !args.relative ? Array.from({ length: 1000 }, (_, i) => ({ kind: 'file', name: 'file-' + i })) : args.relative ? [{ kind: 'file', name: 'example.md' }, {kind:'file', name:'other.ts'}] : [{ kind: 'directory', name: 'notes' }, { kind: 'file', name: '.hidden' }, { kind: 'directory', name: 'build', ignored: true }] });
      }
      if (target === 'remind.list') return Response.json({ reminders: [{ key: 'one', text: 'Check sidebar', status: 'active' }] });
      if (target === 'token-usage.overview') {
        usageRequests.push(args.sessionId);
        if (args.sessionId === 'next') await nextUsage.promise;
        return Response.json({ summary: { total: args.sessionId === 'current' ? 321 : 999, input: 300, output: 21, unknown: 0 } });
      }
      if (target === 'chat.list') return Response.json({ items: rows.filter(row => !args?.query || row.title.toLowerCase().includes(args.query)).map(row => row.id === 'long'
        ? { ...row, runState: backgroundStatus === 'completed' ? undefined : backgroundStatus } : row) });
      if (target === 'chat.transcript-page' && args.runId === 'oversized-final') {
        if (args.cursor) {
          const json = Buffer.from(JSON.stringify({ kind: 'text', messageId: 'final', text: 'Long final preview — complete 🙂' }));
          const first = args.cursor === 'item:1:0';
          assert(first || args.cursor === 'item:1:1');
          return Response.json({ status: 'available', items: [], gaps: [], nextCursor: first ? 'item:1:1' : null,
            fragment: (first ? json.subarray(0, -4) : json.subarray(-4)).toString('base64') });
        }
        return Response.json({ status: 'available', gaps: ['oversized:1', 'missing:2'], start: 0, itemPrefix: 'item:', nextCursor: null,
          items: [{ kind: 'text', messageId: 'note', text: 'Earlier note' }] });
      }
      if (target === 'chat.transcript-page' && args.runId === 'archived-run') {
        assert.equal(args.archive, true);
        assert.equal(args.id, 'window-test');
        if (!args.cursor) return Response.json({ status: 'available', gaps: [], nextCursor: 'archive:104:1:50', items: [
          { kind: 'text', text: 'First progress' }, { kind: 'tool', tool: 'read', callId: 'file', args: '{"path":"note.md"}' },
        ] });
        assert.equal(args.cursor, 'archive:104:1:50');
        await archiveGate.promise;
        if (++archiveAttempts === 1) return Response.json({ status: 'expired' });
        return Response.json({ status: 'available', gaps: [], nextCursor: null, items: [
          { kind: 'result', callId: 'file', text: 'Archived output' }, { kind: 'text', text: 'Final response' },
        ] });
      }
      if (target === 'chat.read') {
        if (args.id === 'delegated' || args.id === 'orphan') return Response.json({ ...conversation, id: args.id, title: 'Verify child', messages: [],
          delegation: { parentConversationId: args.id === 'orphan' ? 'missing-parent' : 'long' } });
        if (args.id === 'missing-parent') return Response.json({ message: 'Conversation not found' }, { status: 404 });
        if (args.id === 'window-test') {
          if (args.detailSeq) {
            assert.equal(args.detailSeq, 105);
            return Response.json({ text: args.offset ? 'section two' : 'entry 105 section one ', next: args.offset ? null : 22 });
          }
          const end = args.afterSeq ? Math.min(windowCount, args.afterSeq + 50) : (args.beforeSeq ?? windowCount + 1) - 1;
          const first = args.afterSeq ? args.afterSeq + 1 : Math.max(1, end - 49);
          const versions = Array.from({ length: end - first + 1 }, (_, i) => String(first + i));
          const known = new Set(args.known?.split(','));
          return Response.json({ ...conversation, id: args.id, window: { first, total: windowCount, versions },
            messages: versions.filter(token => !known.has(token)).map(id => id === '104'
              ? { id, seq: 104, role: 'assistant', text: 'Final response', abbreviated: true, run: { runId: 'archived-run', ended: true } }
              : id === '103' ? { id, seq: 103, role: 'assistant', text: 'Long final preview', abbreviated: true, run: { runId: 'oversized-final', ended: true } }
              : { id, seq: Number(id), role: 'user', text: 'entry ' + id, abbreviated: id === '105' }) });
        }
        if (args.id === 'growth') {
          growthReads++;
          await growthGate?.promise;
          return Response.json({ ...conversation, id: 'growth', title: 'Growth',
            messages: growthMessages,
            active: growing ? { runId: 'live-tool', providerId: 'pi', transcript: [{ kind: 'text', text: growing, partial: true }] } : null });
        }
        if (args.id === 'stream') return Response.json(streamConversation());
        if (args.id === 'row-1') {
          historyReads++;
          const gate = historyGate;
          if (gate) { refreshStarted.resolve(); await gate.promise; }
          return Response.json({ ...conversation, id: args.id, title: 'Sidebar conversation 1',
            messages: Array.from({ length: 300 }, (_, i) => ({ id: String(i), role: 'user', text: gate && i === 299 ? 'Updated history' : `History ${i}` })) });
        }
        if (args.id?.match(/^row-[2-6]$/)) return Response.json({ ...conversation, id: args.id, title: `Sidebar conversation ${args.id.slice(4)}`,
          messages: [{ id: 'sample', role: 'user', text: `Loaded ${args.id}` }] });
        if (args.id === 'review') return Response.json({ ...conversation, id: 'review', title: 'Workspace review', messages: [
          { id: 'review-turn', role: 'assistant', text: '', run: { runId: 'review', ended: true, transcript: [
            { kind: 'text', messageId: 'intro', text: 'Checking the workspace.' },
            ...[1, 2, 3, 4, 5].flatMap(i => [
              { kind: 'tool', tool: 'read', messageId: i === 1 ? 'intro' : 'batch', callId: String(i), args: JSON.stringify({ path: 'sample-' + i }) },
              { kind: 'result', tool: 'read', callId: String(i), text: i === 5 ? 'Unavailable' : 'OK', error: i === 5 },
            ]),
            { kind: 'text', messageId: 'report', text: 'Review results.\n\n' + table.split('\n').slice(0, 14).join('\n') + '\n\n```ts\nconst passed = 4;\n```\n\nReview complete.' },
          ] } },
        ] });
        if (args.id === 'inline') return Response.json({ ...conversation, id: 'inline', context: inlineContext ? { contextId: inlineContext, providerId: 'pi' } : null,
          revision: inlineContext === 'current' ? Number(inlineHasNewMessage) : inlineContext ? 2 : 3, messages: [
          { id: 'diagram', role: 'assistant', run: { ended: true, transcript: [
            { kind: 'text', text: `\`\`\`mermaid\n${diagram}\n\`\`\`` },
            { kind: 'tool', tool: 'm_mermaid_preview', callId: 'diagram' },
            { kind: 'result', tool: 'm_mermaid_preview', callId: 'diagram', text: JSON.stringify({ source: diagram }) },
          ] } },
          ...(inlineHasNewMessage ? [{ id: 'new-message', role: 'user', text: 'New message after diagram' }] : []),
        ] });
        return Response.json(args.id === 'long' ? backgroundConversation() : { ...conversation, id: args.id, context: null, messages: [] });
      }
      if (target === 'chat.execute') {
        if (args.id === 'stream') {
          if (args.input.queueItemId === 'queued') {
            queued = false;
            return Response.json({ ...streamConversation(), operations: [{ key: args.key, kind: args.kind, status: 'succeeded' }] });
          }
          supplements.push(args);
          if (supplements.length === 2) bothSupplements.resolve();
          await supplementReceipt.promise;
          return Response.json({ ...streamConversation(), operations: supplements.map(({ key, kind }) => ({ key, kind, status: 'succeeded' })) });
        }
        if (args.id === 'growth') {
          await growthReceipt.promise;
          growthMessages.push({ id: 'sent', role: 'user', text: args.input.snapshot.draft });
          return Response.json({ ...conversation, id: 'growth', title: 'Growth', messages: growthMessages, operations: [{ key: args.key, kind: args.kind, status: 'succeeded' }] });
        }
        if (args.input.snapshot.draft === 'Chat while inspecting') {
          return Response.json({ ...backgroundConversation(), operations: [{ key: args.key, kind: args.kind, status: 'succeeded' }] });
        }
        sentDraft = args.input.snapshot.draft;
        await sendReceipt.promise;
        conversation.revision++;
        return Response.json({ ...conversation, operations: [{ key: args.key, kind: args.kind, status: 'succeeded' }] });
      }
      if (target === 'chat.catalog' && args.modelsFor === 'remote-gpu-pi') {
        remoteModelReads++;
        return Response.json({ models: [model('deepseek/r1', 'DeepSeek R1')], defaultModel: 'deepseek/r1' });
      }
      if (target === 'chat.catalog') return Response.json(catalog);
      if (target === 'chat.project' && args.action === 'list') return Response.json({ items: catalog.projects });
      if (target === 'chat.draft') {
        const patch = JSON.parse(args.patch);
        savedDraftPatch = patch;
        if (patch.settings) conversation.settings = patch.settings;
        conversation.revision++;
        return Response.json(conversation);
      }
      if (target === 'chat.browse-directories') {
        const path = args.path ?? '/work';
        const entries = (path === '/work' ? ['projects', 'scratch'] : path === '/' ? ['work'] : path === '/work/projects' ? ['demo-repo'] : []).map(name => ({ name, path: `${path.replace(/\/$/, '')}/${name}`, isGitRepo: name === 'demo-repo' }));
        return Response.json({ currentPath: path, parentPath: path === '/' ? null : path.slice(0, path.lastIndexOf('/')) || '/', roots: [{ label: '/', path: '/' }], entries, truncated: false });
      }
    }
    if (!path.startsWith('/api/')) return webAsset(request);
    return Response.json({ message: `Unexpected fixture request: ${path}` }, { status: 404 });
  } });

  try {
    page.setDefaultTimeout(8_000);
    async function assertFits(label: string) {
      assert.deepEqual(await page.evaluate(() => {
        const root = document.documentElement;
        const composer = document.querySelector('.chat-composer')!.getBoundingClientRect();
        const nav = document.querySelector('.shell-mobile')!.getBoundingClientRect();
        return { vertical: root.scrollHeight - root.clientHeight, horizontal: root.scrollWidth - root.clientWidth, scrollY: window.scrollY, composerVisible: composer.height > 0 && composer.bottom <= (nav.height ? nav.top : root.clientHeight) };
      }), { vertical: 0, horizontal: 0, scrollY: 0, composerVisible: true }, label);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    {
      // [CHAT-090] Updating the live tail must not replace the detached history window.
      inlineMode = 'active';
      const isolated = await page.context().browser()!.newPage();
      isolated.setDefaultTimeout(6000);
      rows.push({ id: 'window-test', title: 'Window', pinned: false, archived: false, updatedAt: '2025-12-31T00:00:00Z' });
      try {
        await isolated.goto(new URL('/chat?conversation=window-test&lang=en', server.url).href);
        const entry = (n: number) => isolated.getByText(n === 105 ? 'entry 105 section one section two' : 'entry ' + n, { exact: true });
        const click = (name: string) => isolated.getByRole('button', { name, exact: true }).click();
        await entry(105).waitFor();
        await isolated.getByText('Loading execution history…').waitFor();
        await isolated.getByText('Final response', { exact: true }).waitFor();
        archiveGate.resolve();
        await click('Retry');
        await isolated.getByText('First progress', { exact: true }).waitFor();
        await isolated.getByText('Earlier note', { exact: true }).waitFor();
        const restored = isolated.getByRole('article').filter({ hasText: 'Long final preview — complete 🙂' });
        await restored.getByText('Long final preview — complete 🙂', { exact: true }).waitFor();
        await isolated.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await restored.getByRole('button', { name: 'Copy message', exact: true }).click();
        await isolated.waitForFunction(async () => await navigator.clipboard.readText() === 'Earlier note\n\nLong final preview — complete 🙂');
        await restored.getByRole('button', { name: 'Copy by section' }).waitFor();
        await isolated.getByText('There are 1 unreadable gaps in the history.').waitFor();
        assert.equal(await isolated.getByText('Final response', { exact: true }).count(), 1);
        await isolated.getByText('read', { exact: true }).click();
        await isolated.getByText('Archived output', { exact: true }).waitFor();
        assert.equal(await isolated.getByRole('button', { name: /Read full content in sections|Next section|Previous section|Collapse content/ }).count(), 0);
        await click('Earlier messages');
        await entry(55).waitFor();
        const patch = isolated.waitForResponse(r => r.url().endsWith('/api/web/call') && !!r.request().postDataJSON()?.args?.known);
        windowCount++;
        publish('window-test');
        assert.equal((await (await patch).json()).messages.length, 1);
        assert.equal(await entry(106).count(), 0);
        await click('Newer messages');
        await entry(105).waitFor();
        await click('Jump to latest message');
        await entry(106).waitFor();
        assert.equal(await entry(105).count(), 1);
      } finally { archiveGate.resolve(); await isolated.close(); rows.pop(); }
    }
    {
      inlineMode = 'active';
      rows.push({ id: 'growth', title: 'Growth', pinned: false, archived: false, updatedAt: '2025-12-31T00:00:00Z' });
      const growth = await page.context().newPage();
      await growth.setViewportSize({ width: 1440, height: 900 });
      await growth.goto(new URL('/chat?conversation=growth&lang=en', server.url).href);
      const area = growth.locator('.chat-scroller .renderer-scroll-area:visible');
      const gap = () => area.evaluate(async el => {
        for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
        return el.scrollHeight - el.clientHeight - el.scrollTop;
      });
      await area.getByText('First fragment').waitFor();
      assert((await gap()) <= 1, 'virtual measurements preserve initial follow');
      await growth.locator('button[title="Sidebar conversation 1"]').click({ modifiers: ['Control'] });
      await growth.getByText('History 299', { exact: true }).waitFor();
      const beforeGrowth = growthReads;
      growing = 'output '.repeat(2500) + 'NEWEND';
      const refreshed = growth.waitForResponse(response => response.url().endsWith('/api/web/call') && response.request().postDataJSON().target === 'chat.read' && response.request().postDataJSON().args.id === 'growth');
      publish('growth');
      await (await refreshed).finished();
      assert.equal(growthReads, beforeGrowth + 1);
      growthGate = Promise.withResolvers<void>();
      await growth.locator('.chat-tab-select[title="Growth"]').click();
      await area.getByText(/NEWEND/).waitFor({ timeout: 3000 });
      assert((await gap()) <= 1, 'return shows fresh background data before revalidation');
      growthGate.resolve();
      await area.evaluate(el => { el.scrollTop -= 25; });
      await growth.locator('.chat-progress-jump').waitFor();
      growing += ' next '.repeat(1000) + 'NEXTEND';
      publish('growth');
      await area.getByText(/NEXTEND/).waitFor();
      assert((await gap()) > 24, 'deliberate upward scroll pauses follow');
      await growth.locator('.chat-progress-jump').click();
      await growth.setViewportSize({ width: 1024, height: 768 });
      assert((await gap()) <= 1, 'jump resumes follow through remeasurement');
      growing = '';
      publish('growth');
      await growth.locator('.chat-progress-end').waitFor({ state: 'detached', timeout: 3000 });
      await area.evaluate(el => { el.scrollTop = 360; });
      await growth.locator('.chat-scroller .scroll-new-content').waitFor({ timeout: 3000 });
      const compose = growth.locator('.chat-composer textarea');
      await compose.fill('send before receipt');
      const firstFrame = await area.evaluateHandle(el => {
        const frame = Promise.withResolvers<{ following: boolean; gap: number }>();
        document.addEventListener('keydown', () => requestAnimationFrame(() => frame.resolve({ following: el.hasAttribute('data-following'), gap: el.scrollHeight - el.clientHeight - el.scrollTop })), { once: true });
        return () => frame.promise;
      });
      await compose.press('Enter');
      const sent = await firstFrame.evaluate(read => read());
      assert(sent.following && sent.gap <= 1, JSON.stringify(sent));
      await area.getByText('send before receipt', { exact: true }).waitFor({ timeout: 2500 });
      const distance = await gap();
      assert(distance <= 1, 'virtual send before receipt: gap=' + distance);
      assert(await area.evaluate(el => el.hasAttribute('data-following')));
      growthReceipt.resolve();
      await growth.close();
      rows.pop();
      inlineMode = 'inactive';
    }
    await page.goto(new URL('/chat?conversation=long&lang=en', server.url).href);
    await page.waitForFunction(()=>Array.from(document.images).some(image=>image.alt==='ATLAS' && image.naturalWidth>0));
    const pane = page.locator('.chat-scroller .renderer-scroll-area:visible');
    const tab = (title: string) => page.locator(`.chat-tabs .chat-tab-select[title="${title}"]`);
    await pane.locator('article').first().waitFor();
    const editor = page.locator('.chat-composer textarea');
    await editor.fill(Array.from({ length: 40 }, (_, i) => 'Line ' + i).join('\n'));
    await editor.evaluate((el: HTMLTextAreaElement) => {
      el.setSelectionRange(200, 215, 'backward');
      el.scrollTop = 500;
    });
    await pane.evaluate(el => { el.scrollTop = 520; });
    await page.getByRole('complementary', { name: 'Conversations' }).locator('button[title="Sidebar conversation 1"]').click({ modifiers: ['Control'] });
    await pane.locator('.chat-virtual-turn').first().waitFor();
    await pane.evaluate(el => { el.scrollTop = 4000; });
    const settledTop = () => pane.evaluate(async el => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return el.scrollTop;
    });
    const historyTop = await settledTop();
    assert(historyTop > 0);
    await tab('Long conversation').click();
    assert.equal(await settledTop(), 520);
    assert.deepEqual(await editor.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd, el.selectionDirection, el.scrollTop]),
      [200, 215, 'backward', 500], 'switching restores the draft selection and inner scroll');
    await editor.fill('');
    await tab('Sidebar conversation 1').click();
    assert.equal(await settledTop(), historyTop);
    const jump = page.locator('.chat-scroller .scroll-new-content');
    assert(await jump.evaluate(button => button.getBoundingClientRect().top >= button.previousElementSibling!.getBoundingClientRect().bottom), 'jump stays outside the message viewport');
    await jump.click();
    assert(await editor.evaluate(el => document.activeElement === el), 'jump returns focus to the composer');
    await pane.getByText('History 299', { exact: true }).waitFor();
    await settledTop();
    assert(await pane.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop <= 1));
    await pane.evaluate(el => { el.scrollTop -= 18; });
    await settledTop();
    assert.equal(await page.locator('.chat-scroller .scroll-new-content').count(), 0, 'minor scroll stays in follow mode');
    await editor.fill('line\n'.repeat(15));
    await settledTop();
    assert(await pane.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop <= 1), 'resizing follows a near-bottom view');
    await editor.fill('');
    await page.evaluate(() => sessionStorage.clear());
    const review = new URL('/chat?conversation=review', server.url).href;
    await page.goto(review);
    const result = page.locator('.chat-thread');
    await result.getByText('Review complete.').waitFor();
    await page.locator('.chat-tab[data-current="true"]').getByText('Workspace review').waitFor();
    await page.getByRole('button', { name: 'All tabs', exact: true }).click();
    const switcher = page.locator('.chat-all-tabs');
    await switcher.getByRole('textbox').fill('Workspace review');
    assert.equal(await switcher.locator('.chat-tab').count(), 1);
    await switcher.locator('.chat-tab-select').click();
    await switcher.waitFor({ state: 'hidden' });
    assert.equal(await result.locator('tbody tr').count(), 12);
    assert.equal(await result.locator('.markdown-table-preview button').count(), 0);
    assert.equal(await result.locator('.chat-model-output-footer:visible').count(), 0);
    const first = result.locator('.chat-trace').first();
    await first.scrollIntoViewIfNeeded();
    const gap = await first.evaluate(el => el.parentElement!.querySelector('.chat-tool-group')!.getBoundingClientRect().top - el.getBoundingClientRect().bottom);
    assert(gap >= 0 && gap <= 12, 'adjacent tools without an extension: ' + gap);
    await page.screenshot({ path: testInfo.outputPath('review.png') });
    await page.setViewportSize({ width: 1280, height: 633 });
    await page.waitForFunction(() => {
      const thread = document.querySelector('.chat-thread')!.getBoundingClientRect();
      const composer = document.querySelector('.chat-composer')!.getBoundingClientRect();
      const space = document.querySelector('.chat-layout')!.clientWidth;
      const sidebar = document.querySelector('.workspace-sidebar')!.getBoundingClientRect();
      return sidebar.width === Math.min(280, Math.max(224, Math.round(space * .18))) &&
        Math.abs(thread.x - composer.x) <= 1 && Math.abs(thread.width - composer.width) <= 1;
    }, undefined, { timeout: 3000 });
    await assertFits('short desktop with tool calls and table');
    const rail = await page.locator('.shell-rail').boundingBox();
    const sidebar = await page.locator('.workspace-sidebar').boundingBox();
    const thread = await result.boundingBox();
    const composer = await page.locator('.chat-composer').boundingBox();
    assert(rail && rail.width === 56 && sidebar && sidebar.width >= 224 && sidebar.width <= 280);
    const columnWidth = await result.evaluate(el => {
      const available = el.closest('.chat-main')!.clientWidth;
      return Math.min(available, 1600, Math.max(56 * parseFloat(getComputedStyle(document.documentElement).fontSize), available * .74));
    });
    assert(thread && composer && Math.abs(thread.width - columnWidth) <= 1 && Math.abs(thread.x - composer.x) <= 1, JSON.stringify({ thread, composer, columnWidth }));
    await page.screenshot({ path: testInfo.outputPath('short-desktop.png') });
    for (const width of [1680, 2554]) {
      await page.setViewportSize({ width, height: width === 2554 ? 1366 : 900 });
      await page.waitForFunction(() => {
        const main = document.querySelector('.chat-main')!.clientWidth;
        const thread = document.querySelector('.chat-thread')!.getBoundingClientRect();
        const composer = document.querySelector('.chat-composer')!.getBoundingClientRect();
        return Math.abs(thread.width - Math.min(1600, main * .74)) <= 1 && Math.abs(thread.x - composer.x) <= 1;
      }, undefined, { timeout: 3000 });
      await assertFits(`wide desktop ${width}`);
      await page.screenshot({ path: testInfo.outputPath(`workspace-${width}.png`) });
      if (width === 2554) {
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.waitForFunction(() => getComputedStyle(document.querySelector('.renderer-composer')!).backgroundColor === 'rgb(35, 36, 49)');
        await page.screenshot({ path: testInfo.outputPath('workspace-night.png') });
        await page.emulateMedia({ colorScheme: 'light' });
      }
    }
    await page.setViewportSize({ width: 1280, height: 633 });
    await page.waitForFunction(width => document.querySelector('.workspace-sidebar')?.getBoundingClientRect().width === width, sidebar.width, { timeout: 3000 });
    const listPane = page.locator('.workspace-sidebar');
    const resize = page.locator('.chat-rail-resize');
    const grip = (await resize.boundingBox())!;
    await page.mouse.move(grip.x + 4, grip.y + 80);
    await page.mouse.down(); await page.mouse.move(grip.x + 56, grip.y + 80); await page.mouse.up();
    assert.equal((await listPane.boundingBox())?.width, sidebar.width + 52);
    await resize.dblclick();
    assert.equal((await listPane.boundingBox())?.width, await listPane.evaluate(el => Math.min(280, Math.max(224, Math.round(el.closest('.chat-layout')!.clientWidth * .18)))));
    await page.setViewportSize({ width: 1024, height: 768 });
    await listPane.waitFor({ state: 'hidden' });
    const main = page.locator('.chat-main');
    const bounds = await main.boundingBox();
    await page.locator('.chat-sidebar-toggle').hover();
    await listPane.waitFor({ timeout: 2500 });
    assert.deepEqual(await main.boundingBox(), bounds);
    await page.keyboard.press('Escape');
    await listPane.waitFor({ state: 'hidden' });
    await page.locator('.rail-toggle').hover();
    await page.locator('[data-preview="true"] .shell-rail').waitFor({ timeout: 2500 });
    assert.deepEqual(await main.boundingBox(), bounds);
    await page.keyboard.press('Escape');
    await page.mouse.move(600, 380);
    await page.setViewportSize({ width: 1440, height: 900 });
    inlineMode = 'review';
    await page.reload();
    await result.getByText('Table: 12').waitFor();
    await result.getByText('Section: intro').waitFor();
    await result.getByText('Section: report').waitFor();
    const inlineUrl = new URL('/chat?conversation=inline', server.url).href;
    inlineMode = 'active';
    await page.goto(inlineUrl);
    await page.waitForFunction(() => [...document.images].some(image => image.src.startsWith('blob:') && image.naturalWidth > 0));
    const motionPanel = page.locator('[data-slot=trace-collapsible-content]').last();
    await page.click('.chat-trace-trigger');
    const heights = await motionPanel.evaluate(async panel => {
      const samples: number[] = [];
      do {
        samples.push(panel.getBoundingClientRect().height);
        await new Promise(requestAnimationFrame);
      } while (samples.length < 40 && (samples.length < 5 || panel.getAnimations().length));
      return [...samples, panel.getBoundingClientRect().height];
    });
    assert(heights.some(h => h > 0 && h < heights.at(-1)!), 'intermediate trace heights ' + heights);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.click('.chat-trace-trigger');
    await motionPanel.waitFor({ state: 'hidden' });
    await page.click('.chat-trace-trigger');
    assert.equal(await motionPanel.evaluate(el => el.getAnimations().length), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction(() => [...document.images].filter(image => image.src.startsWith('blob:') && image.naturalWidth > 0).length === 2);
    await page.click('[data-chrona-app="mermaid"] button[aria-label="Zoom in"], [data-chrona-app="mermaid"] button[aria-label="放大"]');
    await page.waitForFunction(() => document.querySelector('.mermaid-controls')?.textContent?.includes('125%'));
    await page.click('[data-chrona-app="mermaid"] button[aria-expanded="false"]');
    await page.waitForFunction(() => document.querySelector('.mermaid-view pre')?.textContent?.includes('graph TD'));
    const image = await page.$('.mermaid-view img');
    assert(image);
    const original = await image.evaluate(img => {
      const scroller = img.parentElement!;
      scroller.scrollLeft = 20;
      return { src: img.src, scrollLeft: scroller.scrollLeft };
    });
    assert(original.scrollLeft > 0);
    assert(eventStreams.size > 0);
    inlineHasNewMessage = true;
    const update = { type: 'module.event', moduleId: 'chat', module: 'chat', topic: 'conversation.updated', payload: { id: 'inline' } };
    for (const stream of eventStreams) stream.enqueue(encoder.encode(`data: ${JSON.stringify(update)}\n\n`));
    await page.waitForFunction(() => document.querySelector('.chat-thread')?.textContent?.includes('New message after diagram'));
    assert.deepEqual(await image.evaluate(img => ({
      sameImage: img === document.querySelector('.mermaid-view img'),
      src: img.src,
      scrollLeft: img.parentElement?.scrollLeft,
      zoom: document.querySelector('.mermaid-controls')?.textContent?.includes('125%'),
      sourceOpen: document.querySelector('.mermaid-view pre')?.textContent?.includes('graph TD'),
    })), { ...original, sameImage: true, zoom: true, sourceOpen: true });
    await image.dispose();
    const togglePanel = page.getByRole('button', { name: 'Extensions', exact: true });
    const panelBody = page.locator('.workspace-panel-body');
    const switchPanel = async (name: string) => {
      await page.getByRole('combobox', { name: 'Switch extension' }).click();
      await page.getByRole('option', { name, exact: true }).click();
    };
    const checkExtensionPosition = async () => {
      assert(await togglePanel.evaluate(button => {
        const rect = button.getBoundingClientRect();
        const title = button.closest('.chat-header')!.querySelector('h1')!.getBoundingClientRect();
        const actions = document.querySelector('.shell-actions')!.getBoundingClientRect();
        return rect.left >= title.right && rect.right <= actions.left && button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      }), 'Extension control follows the title and is clear of global actions');
    };
    await checkExtensionPosition();
    await togglePanel.click();
    await page.getByRole('combobox', { name: 'Switch extension' }).getByText('Workspace files').waitFor();
    const dot = panelBody.getByRole('button', { name: 'Show dotfiles and hidden folders' });
    const ignored = panelBody.getByRole('button', { name: 'Show Git-ignored entries' });
    const hiddenFile = panelBody.getByText('.hidden', { exact: true });
    const buildDir = panelBody.getByText('build', { exact: true });
    await panelBody.getByText('notes', { exact: true }).waitFor();
    assert.equal(await hiddenFile.count() + await buildDir.count(), 0);
    await dot.click();
    await hiddenFile.waitFor();
    assert.equal(await buildDir.count(), 0);
    await ignored.click();
    await buildDir.waitFor();
    await dot.click();
    await buildDir.waitFor();
    assert.equal(await hiddenFile.count(), 0);
    await ignored.click();
    const measureVisible = async (label: string, selector: string) => {
      await page.locator(selector).first().waitFor();
      const elapsed = await page.evaluate(async selector => {
        const start = performance.now();
        const element = document.querySelector<HTMLElement>(selector)!;
        element.click();
        const target = selector.endsWith('"notes"]') ? '.files-tree-row [title="notes/example.md"]' : '.chat-file-pane .markdown';
        while (!document.querySelector(target)?.textContent?.trim()) {
          if (performance.now() - start > 5000) throw Error('Timed out opening ' + selector);
          await new Promise(requestAnimationFrame);
        }
        await new Promise(requestAnimationFrame);
        return Math.round(performance.now() - start);
      }, selector);
      console.log('files-visible-ms', label, elapsed);
    };
    await measureVisible('directory', '.files-tree-row [title="notes"]');
    const initialReads = directoryReads, initialFiles = fileReads;
    await panelBody.getByText('notes', {exact:true}).click();
    await panelBody.getByText('example.md', {exact:true}).waitFor({state:'hidden'});
    await measureVisible('cached directory', '.files-tree-row [title="notes"]');
    assert.equal(directoryReads, initialReads);
    await measureVisible('markdown', '.files-tree-row [title="notes/example.md"]');
    // [FILES-106] Workspace and message files open inside the current pane, never a modal.
    await page.locator('.chat-file-pane').getByText('First line Second line Third line', {exact:true}).waitFor();
    assert.equal(await page.getByRole('dialog', {name:'example.md'}).count(), 0);
    assert.equal(fileReads, initialFiles);
    const filePane = page.locator('.chat-file-pane');
    assert.equal(await filePane.locator('.chat-file-tabs').count(), 1);
    for (const icon of [filePane.locator('.chat-file-strip .ui-file-type[aria-hidden=true] svg'),panelBody.locator('.files-tree-row[data-current=true] .ui-file-type svg')]) {
      const box = await icon.first().boundingBox();
      assert(box && box.width === 16 && box.height === 16, 'file symbols share a 16px box');
    }
    await filePane.getByRole('link',{name:'Local reference'}).click();
    await filePane.locator('.preview-path[title="notes/other.ts"]').waitFor();
    await filePane.locator('.cm-content[aria-readonly=true][contenteditable=false]').waitFor({timeout:4000});
    await panelBody.locator('.files-tree-row[data-current=true] [title="notes/other.ts"]').waitFor({timeout:4000});
    await filePane.locator('[aria-pressed=true][title="notes/other.ts"]').waitFor();
    const keyword = filePane.locator('.tok-keyword').first();
    await keyword.waitFor({timeout:4000});
    const color = () => keyword.evaluate(el => getComputedStyle(el).color);
    const light = await color();
    await page.emulateMedia({colorScheme:'dark'});
    await page.waitForFunction(light => getComputedStyle(document.querySelector('.chat-file-pane .tok-keyword')!).color !== light,light,{timeout:3500});
    assert.equal(await color(),'rgb(214, 186, 255)');
    await page.waitForFunction(()=>document.querySelectorAll('.mermaid-diagram img').length && Array.from(document.querySelectorAll<HTMLImageElement>('.mermaid-diagram img')).every(img=>img.naturalWidth>0));
    await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{}))));
    await page.screenshot({path:testInfo.outputPath('files-dark.png')});
    await page.emulateMedia({colorScheme:'light'});
    await filePane.getByRole('button',{name:'All files'}).click();
    await page.locator('.chat-all-files').getByText('notes/example.md').click();
    await filePane.getByRole('button',{name:'Close other.ts'}).click();
    await filePane.locator('.markdown').waitFor();
    await filePane.getByRole('separator').press('ArrowLeft');
    assert.equal(await filePane.getByRole('separator').getAttribute('aria-valuenow'), '55');
    const divider = filePane.getByRole('separator');
    for(let i=0;i<5;i++) await divider.press('ArrowRight');
    assert.equal(await divider.getAttribute('aria-valuenow'),'30');
    assert(await divider.evaluate(el=>el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'none' && getComputedStyle(el).boxShadow.includes('inset')));
    assert(await filePane.locator('.preview-actions').first().evaluate(el => el.scrollWidth <= el.clientWidth && el.clientHeight < 55));
    await divider.press('Home');
    await divider.press('ArrowLeft');
    await filePane.locator('.markdown').evaluate(node => node.scrollTop = 190);
    await filePane.getByRole('button',{name:'Collapse files'}).click();
    await filePane.waitFor({state:'hidden'});
    await page.getByRole('button',{name:'Restore files'}).click();
    await page.waitForFunction(() => (document.querySelector('.chat-file-pane .markdown')?.scrollTop ?? 0) > 100, undefined, {timeout:3500});
    await page.screenshot({path:testInfo.outputPath('files-split.png')});
    await page.getByRole('button', {name:'Keep open', exact:true}).click();
    await page.waitForFunction(()=>Object.keys(sessionStorage).some(key=>key.startsWith('chat.files.') && sessionStorage.getItem(key)?.includes('notes/example.md')));
    await page.setViewportSize({width:390,height:844});
    await page.locator('.chat-file-pane').waitFor();
    await page.locator('.chat-task-main').first().waitFor({ state: 'hidden', timeout: 3000 });
    await filePane.getByRole('button',{name:'Back to chat'}).click({timeout:4000});
    await page.getByRole('button',{name:'Restore files'}).click();
    await filePane.locator('.markdown').waitFor();
    assert((await filePane.getByRole('button',{name:'Close example.md'}).boundingBox())!.height >= 44);
    await page.screenshot({path:testInfo.outputPath('files-phone.png')});
    await page.setViewportSize({width:1440,height:900});
    assert.equal(previewedFile?.path, 'notes/example.md');
    assert.equal(previewedFile?.providerId, 'pi');
    await page.getByRole('button', {name:'Full width',exact:true}).click();
    await page.locator('.chat-task-main').first().waitFor({ state: 'hidden', timeout: 3000 });
    await page.getByRole('button', {name:'Split',exact:true}).click();
    await page.locator('.chat-task-main').first().waitFor({ state: 'visible', timeout: 3000 });
    await page.getByRole('button', {name:'Close example.md'}).click();
    await page.waitForFunction(()=>document.activeElement?.matches('[title="notes/example.md"], .chat-task-main textarea, .chat-extension-toggle'),undefined,{timeout:2500});
    assert.equal(libraryRequests, 0);
    await page.screenshot({ path: testInfo.outputPath('sidebar-files.png') });
    await switchPanel('Reminders');
    await panelBody.getByText('Check sidebar').waitFor();
    await switchPanel('Token usage');
    await panelBody.getByText('321', { exact: true }).waitFor();
    await page.screenshot({ path: testInfo.outputPath('sidebar-usage.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('dialog', { name: 'Extensions' }).getByText('321', { exact: true }).waitFor();
    inlineContext = 'next';
    publish('inline');
    await panelBody.getByText('Loading usage…').waitFor({ timeout: 8000 });
    assert.equal(await panelBody.getByText('321').count(), 0);
    inlineContext = null;
    publish('inline');
    await panelBody.getByText('No execution context yet').waitFor({ timeout: 8000 });
    const delayed = page.waitForResponse(response => response.url().endsWith('/api/web/call') && response.request().postDataJSON().args?.sessionId === 'next');
    nextUsage.resolve();
    await delayed;
    assert(usageRequests.includes('next') && usageRequests.every(id => id === 'current' || id === 'next'));
    assert.equal(await panelBody.getByText('999').count(), 0);
    await switchPanel('Reminders');
    await panelBody.getByText('Check sidebar').waitFor();
    await page.screenshot({ path: testInfo.outputPath('sidebar-phone.png') });
    await page.keyboard.press('Escape');
    await panelBody.waitFor({ state: 'detached' });
    await checkExtensionPosition();
    await page.setViewportSize({ width: 1440, height: 900 });
    emptyWorkspace = true;
    await togglePanel.click();
    await panelBody.getByRole('button', { name: 'Refresh file tree' }).click();
    await panelBody.getByText('This folder is empty').waitFor();
    emptyWorkspace = false;
    largeWorkspace = true;
    await panelBody.getByRole('button', { name: 'Refresh file tree' }).click();
    await panelBody.getByText('file-0', { exact: true }).waitFor();
    assert(await panelBody.getByRole('treeitem').count() < 40);
    await panelBody.locator('.files-tree-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await panelBody.getByText('file-999', { exact: true }).waitFor();
    await togglePanel.click();
    await togglePanel.click();
    await panelBody.getByText('file-999', { exact: true }).waitFor();
    largeWorkspace = false;
    await panelBody.getByRole('button', { name: 'Refresh file tree' }).click();
    await panelBody.getByText('notes', { exact: true }).waitFor();
    await switchPanel('Reminders');
    await panelBody.getByText('Check sidebar').waitFor();
    inlineMode = 'inactive';
    for (const stream of eventStreams) stream.enqueue(encoder.encode('data: {"type":"system.invalidate","scopes":["pages"]}\n\n'));
    await page.waitForFunction(() => !document.querySelector('.mermaid-view') && document.querySelector('.chat-thread pre')?.textContent?.includes('graph TD')).catch(async error => {
      throw new Error(`Inline disable did not restore source: ${await page.$$eval('.chat-thread pre, .mermaid-view', nodes => nodes.map(node => node.textContent?.slice(0, 45)).join('|'))}`, { cause: error });
    });
    await panelBody.waitFor({ state: 'detached' });
    await togglePanel.click();
    await panelBody.getByText('notes', { exact: true }).waitFor();
    await togglePanel.click();
    for (const mode of ['broken', 'conflict'] as const) {
      inlineMode = mode;
      await Promise.all([
        page.waitForResponse(response => response.url().endsWith('surface=inline')),
        ...(mode === 'broken' ? [page.waitForResponse(response => response.url().includes('/broken/source') && response.status() === 404)] : []),
        page.goto(inlineUrl),
      ]);
      await page.waitForFunction(() => document.querySelector('.chat-thread pre')?.textContent?.includes('graph TD'));
      assert.equal(await page.$('.mermaid-view'), null, mode);
    }
    console.log('Chat inline Mermaid rendering, zoom and fallback passed.');
    // [WEB-070] [CHAT-084] Inspecting a task takes precedence over the extension.
    inlineMode = 'active';
    await page.goto(new URL('/chat?conversation=long', server.url).href);
    await togglePanel.click();
    await panelBody.waitFor();
    await page.locator('.chat-subagent-card').getByRole('button', { name: /Dependency scan/ }).click();
    await page.locator('.chat-task-inspector').waitFor();
    await panelBody.waitFor({ state: 'detached' });
    assert.equal(await togglePanel.count(), 0);
    await page.keyboard.press('Escape');
    await page.locator('.chat-task-inspector').waitFor({ state: 'detached' });
    await togglePanel.waitFor();
    assert.equal(await panelBody.count(), 0);
    await page.locator('.chat-tab[data-current="true"] .chat-tab-title').dblclick();
    await page.getByRole('button', { name: 'New tab', exact: true }).click();
    await page.getByRole('button', { name: 'Open Long conversation on the right' }).click();
    for (const side of ['false', 'true']) {
      const trigger = page.locator('.chat-layout[data-side="' + side + '"]').getByRole('button', { name: 'Extensions', exact: true });
      await trigger.click();
      await page.getByRole('dialog', { name: 'Extensions' }).locator('.workspace-panel-body').waitFor();
      assert.equal(await page.locator('.workspace-panel').count(), 0);
      await panelBody.getByText(side === 'true' ? 'notes' : 'Choose a working directory to browse files.', { exact: true }).waitFor();
      if (side === 'true') await page.screenshot({ path: testInfo.outputPath('split-extensions.png') });
      await page.keyboard.press('Escape');
      await panelBody.waitFor({ state: 'detached' });
      assert.equal(await page.locator('.chat-panes .chat-layout').count(), 2);
    }
    inlineMode = 'inactive';
    for (const { width, height } of viewports) {
      await page.setViewportSize({ width, height });
      await page.goto(new URL('/chat?new=1', server.url).href);
      await page.waitForSelector('.chat-welcome .chat-composer', { state: "visible" });
      await assertFits(`${width}×${height} welcome`);
      // Each viewport checks the default disclosure, not the preceding viewport's explicit choice.
      await page.evaluate(() => {
        for (const key of Object.keys(sessionStorage)) if (key.startsWith('chrona.chat.tool-group.')) sessionStorage.removeItem(key);
      });
      await page.goto(new URL('/chat?session=retired&conversation=long', server.url).href);
      await page.waitForFunction(() => document.querySelectorAll('.chat-thread article').length === 50);
      const meter = page.locator('.chat-composer [role=meter]');
      assert.equal(await meter.getAttribute('aria-valuenow'), '42');
      assert.equal(await meter.getAttribute('aria-valuemax'), '200');
      await page.locator('.chat-composer .chat-provider-hud button').click();
      const hud = await page.locator('.chat-context-details').innerText();
      await page.keyboard.press('Escape');
      assert.match(hud ?? '', /42 \/ 200 \(21%\)/);
      assert.match(hud ?? '', /\$0/);
      assert.match(await page.$eval('.chat-thread .chat-provider-hud', node => node.textContent) ?? '', /42 tokens/i);
      await assertFits(`${width}×${height} long conversation`);
      // Single 48px workspace header & non-overlapping shell actions
      const headerGeo = await page.evaluate(() => {
        const scroller = document.querySelector('.chat-scroller')!.getBoundingClientRect();
        const title = document.querySelector('.chat-header h1')!.getBoundingClientRect();
        const actions = document.querySelector('.shell-header .shell-actions')!.getBoundingClientRect();
        const column = document.querySelector('.chat-thread')!.getBoundingClientRect();
        return { scrollerTop: scroller.top, sameRow: Math.abs(title.top + title.height / 2 - (actions.top + actions.height / 2)) <= 12, noOverlap: title.right <= actions.left, columnWidth: column.width, titleWidth: title.width };
      });
      const tabBar = page.locator('.chat-tabs');
      assert.equal(await tabBar.count(), width >= 1024 ? 1 : 0);
      const tabHeight = width >= 1024 ? await tabBar.evaluate(el => el.getBoundingClientRect().height) : 0;
      assert(tabHeight <= 40, `compact tab strip (${tabHeight})`);
      assert(headerGeo.scrollerTop - tabHeight <= (width < 768 ? 80 : 50), `compact workspace header (${headerGeo.scrollerTop - tabHeight})`);
      assert(headerGeo.sameRow && headerGeo.noOverlap, `header title and shell actions share single row without overlap at ${width}×${height}`);
      await checkExtensionPosition();
      assert(headerGeo.titleWidth >= 80, `task actions leave room for the conversation title at ${width}×${height}`);
      if (width === 1440) assert(headerGeo.columnWidth > 840, `wide adaptive chat column (${headerGeo.columnWidth} > 840)`);
      if (width >= 768) {
        const path = page.locator('.chat-workspace-path');
        assert(await path.evaluate(node => node.scrollWidth > node.clientWidth));
        await path.focus();
        await page.locator('.chat-workspace-tooltip').getByText(/very-long-folder-name/).waitFor();
        await page.keyboard.press('Escape');
      }
      const toolGroup = page.locator('.chat-tool-group');
      assert.equal(await toolGroup.locator('.chat-trace-trigger:visible').count(), 0);
      await toolGroup.locator('.chat-tool-summary').click();
      assert.match(await toolGroup.locator('.chat-tool-summary').innerText(), /1 (completed|项完成)/);
      const firstTool = toolGroup.locator('.chat-trace-trigger').first();
      assert.equal(await firstTool.locator('code').innerText(), 'read example.txt --check');
      await firstTool.click();
      await toolGroup.locator('pre').waitFor({ state: 'visible' });
      const preview = page.locator('.chat-thread .markdown-table-preview');
      assert.equal(await preview.locator('tbody tr').count(), 8);
      const expand = preview.getByRole('button', { name: /展开剩余 8 行|Show 8 more rows/ });
      await expand.scrollIntoViewIfNeeded();
      assert.equal(await page.locator('.chat-scroller').getByRole('button', { name: /有新内容|New content/ }).count(), 0, 'reading existing tools does not signal a new reply');
      await page.screenshot({ path: testInfo.outputPath('table-' + width + '.png') });
      await expand.press('Enter');
      assert.equal(await preview.locator('tbody tr').count(), 16);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.locator('.chat-scroller').getByRole('button', { name: /有新内容|New content/ }).count(), 0, 'table expansion is not a new reply');
      assert(await preview.locator('.markdown-table-scroll').evaluate(node => node.scrollHeight <= node.clientHeight + 1));
      await preview.locator('button').click();
      assert.equal(await preview.locator('tbody tr').count(), 8);
      await assertFits(`${width}×${height} expanded code`);
      assert(await page.$eval('.chat-scroller .renderer-scroll-area', element => element.scrollHeight > element.clientHeight));
      const approval = /Review request|去审批/;
      const dock = page.locator('.chat-task-dock');
      const taskHeader = page.locator('.chat-task-header');
      await dock.getByRole('button', { name: approval }).waitFor();
      await taskHeader.getByRole('button', { name: approval }).waitFor();
      const single = page.locator('.chat-subagent-card').filter({ hasText: 'Dependency scan' });
      await single.getByRole('button', { name: /Dependency scan/ }).click();
      const inspector = width >= 1024 ? page.locator('.chat-task-inspector') : page.getByRole('dialog');
      await inspector.getByRole('heading', { name: 'Dependency scan', exact: true }).waitFor();
      await inspector.getByText('Scan dependencies', { exact: true }).waitFor({ state: 'hidden' });
      await inspector.getByRole('button', { name: /^Task$|任务目标/ }).click();
      await inspector.getByText('Scan dependencies', { exact: true }).waitFor();
      await page.keyboard.press('Escape');
      await inspector.waitFor({ state: 'hidden' });
      const batch = page.locator('.chat-subagent-card').filter({ hasText: 'Audit' });
      await batch.getByRole('button', { name: approval }).waitFor();
      await batch.getByRole('button', { name: /Audit/ }).click();
      await inspector.getByRole('heading', { name: 'Audit', exact: true }).waitFor();
      await inspector.locator('.markdown strong').getByText('Audit passed').waitFor();
      await inspector.getByRole('cell', { name: 'ok' }).locator('code').waitFor();
      await inspector.locator('.markdown strong').getByText('Audit progress').waitFor();
      assert.equal(await inspector.locator('.chat-trace-trigger').count(), 1);
      await inspector.locator('.chat-trace-trigger').click();
      await inspector.getByText('Fixture audit passed', { exact: true }).waitFor();
      if (width >= 1024) {
        const input = page.locator('.chat-composer textarea');
        await input.fill('Chat while inspecting');
        if (width === 1440) {
          const sent = page.waitForResponse(response => response.url().endsWith('/api/web/call') && response.request().postDataJSON().target === 'chat.execute');
          await page.locator('.chat-composer').getByRole('button', { name: /^Send$|^发送$/ }).click();
          assert((await sent).ok());
          await inspector.getByRole('heading', { name: 'Audit', exact: true }).waitFor();
        } else await input.clear();
        assert.equal(await page.getByRole('dialog').count(), 0);
        await inspector.getByRole('tab', { name: /Verify/ }).click();
      } else {
        await inspector.getByRole('combobox').click();
        await page.getByRole('option', { name: /Verify/ }).click();
      }
      await inspector.getByRole('button', { name: approval }).waitFor();
      await inspector.getByRole('button', { name: /Stop subagent|停止此子代理/ }).waitFor();
      assert(await inspector.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      await assertFits(`${width}×${height} subagent inspector`);
      await inspector.getByRole('button', { name: approval }).click();
      const returnButton = page.getByRole('button', { name: /Back to parent conversation|返回父对话/ });
      await returnButton.waitFor();
      if (width >= 1024) {
        if (!await listPane.isVisible()) await page.click('.chat-sidebar-toggle');
        await listPane.locator('li[data-run-state="waiting"]').filter({ hasText: 'Long conversation' }).waitFor();
        if (await page.locator('.chat-layout[data-peek="true"]').count()) await page.keyboard.press('Escape');
      }
      await returnButton.click();
      await taskHeader.getByRole('button', { name: approval }).waitFor();
    }
    inlineMode = 'active';
    backgroundStatus = 'running';
    parentContinues = true;
    backgroundStartedAt = new Date(Date.now() - 15_000).toISOString();
    await page.goto(new URL('/chat?conversation=long', server.url).href);
    await page.getByText('Parent keeps writing').waitFor();
    const dock = page.locator('.chat-task-dock');
    await dock.getByRole('button', { name: /Expand background tasks|展开后台任务/ }).click();
    await dock.getByRole('button', { name: /^Stop$|停止/ }).waitFor();
    const elapsed = dock.locator('.chat-task-dock-list .chat-subagent-count').last();
    const initial = await elapsed.innerText();
    await page.waitForFunction(previous => document.querySelector('.chat-task-dock-list .chat-subagent-count')?.textContent !== previous, initial);
    await dock.getByRole('button', { name: /Jump to message|定位到消息/ }).click();
    await page.locator('.chat-subagent-card [data-chat-task="verify"] button:focus').waitFor();
    backgroundStatus = 'waiting';
    publish('long');
    await dock.getByRole('button', { name: /Review request|去审批/ }).first().waitFor();
    await page.locator('.chat-task-header').getByRole('button', { name: /Review request|去审批/ }).waitFor();
    backgroundStatus = 'completed';
    publish('long');
    await dock.getByRole('button', { name: /View results|查看结果/ }).click();
    await page.getByRole('dialog').getByText('Verification finished').waitFor();
    await page.keyboard.press('Escape');
    await dock.getByRole('button', { name: /Dismiss completion notice|关闭完成提示/ }).click();
    await dock.waitFor({ state: 'detached' });
    await page.locator('.chat-subagent-card [data-chat-task="verify"]').waitFor({ state: 'hidden' });
    parentContinues = false;
    backgroundStatus = 'waiting';
    await page.goto(new URL('/chat?conversation=orphan', server.url).href);
    await page.getByText(/parent conversation was deleted|父对话已删除/).waitFor();
    inlineMode = 'inactive';
    const clickText = (selector: string, label: string) => page.$$eval(selector, (items, text) => {
      const item = items.find(node => node.textContent?.trim() === text) as HTMLElement | undefined;
      if (!item) throw new Error(`Missing ${text} in ${selector}`);
      item.click();
    }, label);
    await page.addInitScript(() => {
      const flags = new URLSearchParams(location.search);
      if (flags.has('lang')) localStorage.setItem('chrona.web.language', flags.get('lang')!);
      if (flags.has('theme')) localStorage.setItem('chrona.theme', flags.get('theme')!);
    });
    const assertWelcomeCentered = async () => {
      const centers = await page.locator('.chat-welcome').evaluate(root => {
        const center = (element: Element) => {
          const box = element.getBoundingClientRect();
          return box.left + box.width / 2;
        };
        return [center(root), center(root.querySelector('h2')!), center(root.querySelector('.renderer-composer')!)];
      });
      assert(Math.max(...centers) - Math.min(...centers) <= 1, 'Welcome title and composer center in the chat pane: ' + centers);
    };
    await page.setViewportSize({ width: 2547, height: 1392 });
    await page.goto(new URL('/chat?new=1&lang=zh-CN&theme=dark', server.url).href);
    await page.locator('.chat-welcome textarea').waitFor();
    await assertWelcomeCentered();
    for (const { width, height } of viewports) {
      for (const lang of ['zh-CN', 'en']) for (const theme of ['light', 'dark']) {
        const en = lang === 'en';
        await page.setViewportSize({ width, height });
        await page.goto(new URL(`/chat?new=1&lang=${lang}&theme=${theme}`, server.url).href);
        await page.waitForSelector('.chat-composer', { state: "attached" });
        await page.waitForFunction(([language, mode]) => document.documentElement.lang === language && document.documentElement.dataset.theme === mode, [lang, theme]);
        await assertWelcomeCentered();
        if (width >= 768) {
          assert(await page.locator('.chat-tabs .chat-tab[data-current="true"]').evaluate(tab => {
            const strip = tab.parentElement!.getBoundingClientRect(), rect = tab.getBoundingClientRect();
            return rect.left >= strip.left - 1 && rect.right <= strip.right + 1;
          }), `selected tab fits the strip at ${width}`);
        }
        const welcomeDraft = page.locator('.chat-welcome textarea');
        const draftLines = await welcomeDraft.evaluate(input => input.clientHeight / parseFloat(getComputedStyle(input).lineHeight));
        assert(Math.abs(draftLines - (width < 768 ? 2 : 3)) < 0.1, 'Empty draft lines at ' + width);
        assert.equal(await page.locator('.chat-prompts').count(), 0);
        await page.evaluate(() => document.fonts.ready);
        assert(await page.locator('.composer-actions').evaluate(row => {
          const buttons = [...row.querySelectorAll(':scope > button')];
          const fits = row.scrollWidth <= row.clientWidth + 1 && buttons.length >= 3 && buttons.every(button => Math.abs(button.getBoundingClientRect().top - buttons[0].getBoundingClientRect().top) < 3);
          if (!fits) throw new Error(JSON.stringify([row.clientWidth, row.scrollWidth, ...buttons.map(b => [b.className, b.offsetTop, b.offsetWidth])]));
          return fits;
        }), 'Composer buttons stay on one row at ' + width);
        if (!en && theme === 'light') {
          await page.screenshot({ path: testInfo.outputPath('welcome-' + width + '.png') });
          if (width === 1440) await page.keyboard.press('Control+k');
          else await page.getByRole('button', { name: '搜索应用和设置' }).click();
          const dialog = page.getByRole('dialog', { name: '搜索应用和设置' });
          await dialog.locator('input').fill('API');
          assert.equal(await dialog.getByRole('link').getAttribute('href'), '/settings/providers');
          await page.keyboard.press('Escape');
          await dialog.waitFor({ state: 'hidden' });
        }
        await welcomeDraft.fill('/');
        const commands = page.locator('.chat-command-list');
        await commands.waitFor();
        assert(await commands.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Command list fits at ' + width);
        await welcomeDraft.fill(en ? '/model' : '/模型');
        await commands.getByText('/model', { exact: true }).waitFor();
        await welcomeDraft.press('Escape');
        await commands.waitFor({ state: 'hidden' });
        await welcomeDraft.fill('W'.repeat(400));
        assert(await page.locator('.chat-welcome .renderer-composer').evaluate(composer => {
          const bounds = composer.getBoundingClientRect();
          const welcome = composer.closest('.chat-welcome')!.getBoundingClientRect();
          return bounds.left >= welcome.left && bounds.right <= welcome.right + 1;
        }), `long draft composer fits ${width}×${height} ${lang} ${theme}`);
        await welcomeDraft.clear();
        if (width < 768) await page.click('.chat-mobile-toggle');
        else if (width < 1280) await page.click('.chat-sidebar-toggle');
        const sidebar = width < 768 ? '.chat-sidebar-sheet .chat-sidebar' : '.workspace-sidebar .chat-sidebar';
        await page.waitForSelector(`${sidebar} .chat-project .chat-folder-trigger`, { state: "visible" });
        // Verify group ordering: Pinned -> Projects -> Channels -> Recent, item height >= 38px, and runState dots
        assert(await page.locator(`${sidebar} .chat-sidebar-top .chat-actions > button`).first().evaluate(button =>
          button.scrollWidth <= button.clientWidth + 1 && button.scrollHeight <= button.clientHeight + 1), `new conversation label fits at ${width} ${lang}`);
        const sidebarChecks = await page.$eval(sidebar, root => {
          const groups = [...root.querySelectorAll('.chat-group')].map(el => el.getAttribute('data-group'));
          const itemHeights = [...root.querySelectorAll('.chat-group li')].filter(li => li.getClientRects().length).slice(0, 5).map(li => li.getBoundingClientRect().height);
          const channelSummary = root.querySelector('.chat-channel .chat-folder-trigger')?.textContent ?? '';
          const groupStates = [...root.querySelectorAll('.chat-group-state')].map(el => el.getAttribute('data-state'));
          const pinnedDot = root.querySelector('[data-group="pinned"] .chat-run-dot')?.getAttribute('data-state');
          return { groups, minHeight: Math.min(...itemHeights), channelSummary, groupStates, pinnedDot };
        });
        assert.deepEqual(sidebarChecks.groups, ['pinned', 'projects', 'channels', 'recent'], `sidebar group order ${width}×${height} ${lang}`);
        assert(sidebarChecks.minHeight >= 38, `sidebar item height >= 38 (${sidebarChecks.minHeight})`);
        assert(sidebarChecks.channelSummary.includes('QQ'), 'QQ channel group visible');
        assert(sidebarChecks.groupStates.includes('waiting') && sidebarChecks.groupStates.includes('running'), 'collapsed project/channel headers show runState');
        assert.equal(sidebarChecks.pinnedDot, 'running');
        const recent = page.locator(`${sidebar} [data-group="recent"]`);
        assert.equal(await recent.locator('li').count(), 20);
        assert(await page.$eval(`${sidebar} .chat-sidebar-scroll`, scroll =>
          scroll.scrollWidth === scroll.clientWidth && [...scroll.querySelectorAll('.chat-row-meta, .chat-row-title')].some(label => label.scrollWidth > label.clientWidth)),
        `long sidebar labels fit their rows at ${width}×${height}`);
        if (en && theme === 'light') {
          const grouping = page.locator(`${sidebar} .chat-filters`).getByRole('combobox', { name: 'Group by' });
          for (const mode of ['provider', 'time', 'state', 'source']) {
            await grouping.click();
            await page.locator(`[data-option="${mode}"]`).click();
            await page.locator(`${sidebar} [data-group="${mode === 'source' ? 'recent' : mode}"]`).first().waitFor();
            assert.equal(await page.evaluate(() => localStorage.getItem('chrona.chat.groupBy')), mode);
          }
          const search = page.locator(`${sidebar} .chat-search-box input`);
          await search.fill('Sidebar conversation 39');
          const results = page.locator(`${sidebar} [data-group="results"]`);
          await results.getByText('Sidebar conversation 39', { exact: true }).waitFor();
          assert.equal(await results.locator('li').count(), 1);
          await search.clear();
          await recent.getByRole('button', { name: 'Show more conversations' }).click();
          assert.equal(await recent.locator('li').count(), 40);
          await recent.getByRole('button', { name: 'Show more conversations' }).click();
          assert.equal(await recent.locator('li').count(), 41);
          assert.equal(await recent.getByRole('button', { name: 'Show more conversations' }).count(), 0);
        }
        const failedProject = page.locator(`${sidebar} .chat-project .chat-folder`).filter({ has: page.locator('.chat-folder-trigger').filter({ hasText: 'Failed project' }) });
        await failedProject.locator('.chat-folder-trigger').waitFor({ state: 'visible' });
        assert.equal(await failedProject.locator('.chat-folder-trigger .chat-group-state').count(), 0);
        await failedProject.locator('.chat-folder-trigger').click();
        await failedProject.locator('li .chat-run-dot[data-state="error"]').waitFor({ state: 'visible' });
        for (const marker of ['[data-group="pinned"] button > .chat-unread-dot:first-child', '.chat-project:not(.chat-channel) .chat-folder-trigger .chat-unread-dot', '.chat-channel .chat-folder-trigger .chat-unread-dot']) {
          await page.waitForSelector(`${sidebar} ${marker}`, { state: 'visible' });
        }
        assert(await page.$eval(sidebar, root => {
          const top = root.querySelector('.chat-sidebar-top')!, footer = root.querySelector('.chat-sidebar-footer')!, scroll = root.querySelector('.chat-sidebar-scroll')!;
          const before = [top.getBoundingClientRect().top, footer.getBoundingClientRect().top];
          scroll.scrollTop = 300;
          return scroll.scrollTop > 0 && root.scrollTop === 0 && !top.querySelector('[role="tablist"]')
            && before[0] === top.getBoundingClientRect().top && before[1] === footer.getBoundingClientRect().top && footer.getBoundingClientRect().bottom <= innerHeight;
        }), `sidebar scroll ${width}×${height} ${lang} ${theme}`);
        await page.click(`${sidebar} .chat-sidebar-footer button`);
        await page.waitForFunction(selector => document.querySelector(selector)?.textContent?.includes('Archived fixture'), sidebar);
        await page.click(`${sidebar} .chat-sidebar-top [role="status"] button`);
        await page.waitForSelector(`${sidebar} .chat-project .chat-folder-trigger`, { state: "attached" });
        if (width < 768) await page.click(`.chat-sidebar-sheet button[aria-label="${en ? 'Close conversation list' : '关闭会话列表'}"]`);
        else {
          if (width < 1280) await page.keyboard.press('Escape');
          else await page.click('.chat-sidebar-toggle');
          await page.waitForSelector('.renderer-workspace.sidebar-closed', { state: 'attached' });
          await page.click('.chat-sidebar-toggle');
          await page.waitForSelector('.renderer-workspace.sidebar-open', { state: 'attached' });
          await page.locator('.workspace-sidebar .chat-sidebar-top button[aria-label="' + (en ? 'Sidebar display' : '侧边栏显示方式') + '"]').click();
          await page.getByRole('menuitem', { name: /自动|Automatic/ }).click();
          await page.locator('.chat-layout[data-peek="false"]').waitFor();
        }
        await page.click('.chat-model-button');
        await page.waitForFunction(() => [...document.querySelectorAll('.ui-picker-group-label')].some(label => label.textContent?.includes('Anthropic')));
        assert(await page.$$eval('.ui-picker-group-label', labels => labels.some(label => label.textContent?.includes('Offline'))));
        await clickText('.ui-picker-pills button', 'GPU · Pi');
        await page.waitForFunction(() => document.querySelector('.ui-picker-group-label')?.textContent?.includes('DeepSeek'));
        assert.deepEqual(await page.$$eval('.ui-picker-item .ui-picker-item-copy > span', items => items.map(item => item.textContent)), ['DeepSeek R1']);
        await page.keyboard.press('Escape');
        await page.waitForSelector('.ui-picker', { state: "hidden" });
        await page.click('.chat-welcome .chat-workspace');
        await page.waitForSelector('.ui-picker-breadcrumbs [aria-current]', { state: "attached" });
        await page.click('.ui-picker-path > button:last-child');
        await page.locator('.ui-picker-path input').fill('/');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelector('.ui-picker-target')?.textContent === '/');
        await clickText('.ui-picker-item .ui-picker-item-copy > span', 'work');
        await page.waitForFunction(() => document.querySelector('.ui-picker-target')?.textContent === '/work');
        await page.click('.ui-picker-breadcrumbs li:first-child button');
        await page.waitForFunction(() => document.querySelector('.ui-picker-target')?.textContent === '/');
        await clickText('.ui-picker-item .ui-picker-item-copy > span', 'work');
        await page.waitForFunction(() => document.querySelector('.ui-picker-target')?.textContent === '/work');
        await page.locator('.ui-picker-search input').pressSequentially('proj');
        assert.deepEqual(await page.$$eval('.ui-picker-item', items => items.map(item => item.textContent)), ['projects']);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelector('.ui-picker-target')?.textContent === '/work/projects');
        await page.waitForFunction(() => document.querySelector('.ui-picker-item')?.parentElement?.textContent?.includes('Git'));
        await assertFits('directory picker');
        await clickText('.ui-picker-footer button', en ? 'Select “projects”' : '选择「projects」');
        await page.waitForSelector('.ui-picker', { state: "hidden" });
        await page.click('.chat-model-button');
        await page.waitForSelector('.ui-picker-group-label', { state: "attached" });
        assert(await page.$$eval('.ui-picker-group-label', labels => labels.some(label => label.textContent?.includes('Anthropic') && getComputedStyle(label).position === 'sticky')));
        await page.locator('.ui-picker-search input').pressSequentially('Claude');
        assert.deepEqual(await page.$$eval('.ui-picker-item .ui-picker-item-copy > span', items => items.map(item => item.textContent)), ['Claude']);
        await assertFits('model picker');
        await page.click('.ui-picker-item');
        await page.waitForFunction(() => document.querySelector('.chat-model-button')?.textContent?.includes('Claude'));
        await page.goto(new URL(`/chat?conversation=long&lang=${lang}&theme=${theme}`, server.url).href);
        await pane.locator('article').first().waitFor();
        await pane.evaluate(el => { el.scrollTop = 120; });
        const latest = page.locator('.chat-scroller').getByRole('button', { name: en ? 'Jump to latest' : '跳到最新', exact: true });
        await latest.click();
        await latest.waitFor({ state: 'hidden' });
        assert(await pane.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop <= 1));
        await page.locator('.chat-task-header-pill').click();
        const details = width >= 1024 ? page.locator('.chat-task-inspector') : page.getByRole('dialog');
        await details.getByRole('button', { name: en ? 'Review request' : '去审批' }).waitFor();
        await assertFits(`${width}×${height} ${lang} ${theme} task inspector`);
        if (en && theme === 'dark') await page.screenshot({ path: testInfo.outputPath(`inspector-${width}x${height}.png`) });
        await page.keyboard.press('Escape');
        await details.waitFor({ state: 'hidden' });
      }
    }
    // Verify ModelPicker scroll-to-selected and single-form Conversation Settings on existing conversation
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(new URL('/chat?conversation=long&lang=zh-CN&theme=dark', server.url).href);
    await page.waitForSelector('.chat-thinking-button:enabled');
    const commandInput = page.locator('.chat-composer textarea');
    await commandInput.fill('/thinking');
    await commandInput.press('Enter');
    await page.getByRole('menuitemradio', { name: 'low' }).waitFor();
    await page.keyboard.press('Escape');
    const beforeRefresh = remoteModelReads;
    await page.clock.setFixedTime(new Date(Date.now() + 65_000));
    const refreshed = page.waitForResponse(response => response.request().postData()?.includes('"modelsFor":"remote-gpu-pi"') === true, { timeout: 5000 });
    await page.click('.chat-model-button');
    await refreshed;
    assert(remoteModelReads > beforeRefresh);
    await page.clock.setSystemTime(new Date());
    await page.waitForSelector('.ui-picker-item[data-selected]', { state: "visible" });
    assert(await page.evaluate(() => {
      const viewport = document.querySelector('.ui-picker-viewport')!.getBoundingClientRect();
      const selected = document.querySelector('.ui-picker-item[data-selected]')!.getBoundingClientRect();
      return selected.top >= viewport.top - 1 && selected.bottom <= viewport.bottom + 1;
    }), 'ModelPicker scrolls selected model into viewport');
    assert.match(await page.locator('.ui-picker-item[data-selected]').innerText(), /GPT Late/);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ui-picker', { state: "hidden" });
    await page.getByRole('button', { name: '对话操作' }).click();
    await page.getByRole('menuitem', { name: '对话设置' }).click();
    await page.waitForSelector('[role="dialog"] form[aria-label="对话设置"]', { state: "attached" });
    assert.equal(await page.$$eval('[role="dialog"] button[type="submit"]', buttons => buttons.length), 1);
    savedDraftPatch = null;
    await page.locator('[role="dialog"] input[name="minutes"]').fill('15');
    await page.click('[role="dialog"] button[type="submit"]');
    await page.waitForSelector('[role="dialog"]', { state: "hidden" });
    assert.equal((savedDraftPatch?.settings as { confirmationTimeoutSeconds?: number })?.confirmationTimeoutSeconds, 900);
    assert.equal(savedDraftPatch?.autoTools, undefined, 'saving timeout without changing tools preserves autoTools');
    for (const [label, path, line] of [['Absolute path', '/tmp/absolute.ts', 'Second line'], ['File URI', '/tmp/source.ts', 'Third line']]) {
      await page.waitForFunction(text => [...document.querySelectorAll('.chat-thread a')].some(link => link.textContent === text), label);
      await page.$$eval('.chat-thread a', (links, text) => {
        (links.find(link => link.textContent === text) as HTMLAnchorElement).click();
      }, label);
      await page.waitForFunction(text => document.querySelector('.chat-file-pane .preview-line.marked code')?.textContent === text, line);
      assert.equal(previewedFile?.providerId, 'pi');
      assert.equal(previewedFile?.path, path);
      await page.locator('.chat-file-tabs button').first().click();
      assert.equal(new URL(page.url()).searchParams.get('conversation'), 'long');
    }
    await page.getByRole('button', { name: 'fixture.png' }).click();
    const imageDialog = page.getByRole('dialog', { name: 'fixture.png' });
    await imageDialog.getByRole('img', { name: 'fixture.png' }).waitFor();
    await imageDialog.locator('.chat-preview-viewport').hover();
    await page.mouse.wheel(0, -120);
    await imageDialog.getByText('125%').waitFor();
    await imageDialog.getByRole('button', { name: '适应窗口' }).click();
    await imageDialog.getByText('100%').waitFor();
    await page.keyboard.press('Escape');
    await imageDialog.waitFor({ state: 'hidden' });
    const input = '.chat-composer textarea';
    const historyChanges = await page.locator('.chat-thread').evaluateHandle(thread => {
      let changes = 0;
      const observer = new MutationObserver(entries => { changes += entries.length; });
      observer.observe(thread, { childList: true, characterData: true, subtree: true });
      return () => { observer.disconnect(); return changes; };
    });
    await page.locator(input).pressSequentially('Draft survives navigation');
    assert.equal(await historyChanges.evaluate(stop => stop()), 0, 'typing leaves history DOM intact');
    await historyChanges.dispose();
    const reading = page.locator('.chat-scroller .renderer-scroll-area');
    await reading.evaluate(async el => {
      el.scrollTop = 360;
      await new Promise(resolve => el.addEventListener('scroll', resolve, { once: true }));
    });
    await page.click('button[title="Pinned focus"]');
    await page.waitForSelector('.chat-welcome .chat-composer', { state: "attached" });
    assert.equal(await page.locator('.chat-provider-hud:visible').count(), 0);
    assert.equal(await page.locator('.chat-provider-hud:not([inert] *)').count(), 0);
    await page.click('button[title="Long conversation"]');
    await page.waitForFunction(selector => document.querySelector<HTMLTextAreaElement>(selector)?.value === 'Draft survives navigation', input);
    assert.equal(await reading.evaluate(el => el.scrollTop), 360, 'switching back restores the reading position');
    await page.reload();
    await page.waitForFunction(selector => document.querySelector<HTMLTextAreaElement>(selector)?.value === 'Draft survives navigation', input);
    assert.equal(await settledTop(), 360, 'reload restores the reading position before sending');
    await page.click('.chat-composer button[aria-label="发送"]');
    await page.waitForFunction(selector => document.querySelector<HTMLTextAreaElement>(selector)?.value === '', input);
    const atBottom = () => pane.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop <= 1);
    await page.locator('.chat-scroller').getByText('Draft survives navigation', { exact: true }).waitFor();
    await settledTop();
    assert(await atBottom(), 'send follows the local message before its receipt');
    await pane.locator('article .chat-reply-status').filter({ hasText: '正在发送' }).waitFor();
    await page.keyboard.type('continue');
    assert.equal(await editor.inputValue(), 'continue', 'mouse send keeps typing in the composer');
    await pane.evaluate(el => { el.scrollTop = 250; });
    await page.locator(input).fill('Draft survives navigation');
    assert.equal(await settledTop(), 250, 'editing a draft preserves the reading position');
    await page.waitForFunction(() => document.querySelector('.chat-composer button[aria-label="发送"]')?.hasAttribute('disabled'));
    const receipt = page.waitForResponse(response => response.url().endsWith('/api/web/call') && response.request().postDataJSON().target === 'chat.execute');
    sendReceipt.resolve();
    await receipt;
    assert.equal(sentDraft, 'Draft survives navigation');
    await page.waitForFunction(() => !document.querySelector('.chat-composer button[aria-label="发送"]')?.hasAttribute('disabled'));
    assert.equal(await page.locator(input).inputValue(), 'Draft survives navigation');
    assert.equal(await settledTop(), 250, 'a late receipt respects a new scroll up');

    inlineMode = 'active';
    await page.goto(new URL('/chat?conversation=stream', server.url).href);
    await page.getByRole('button', { name: /bash fixture/ }).click();
    await page.getByText('等待工具输出…', { exact: true }).waitFor();
    const viewport = page.locator('.chat-scroller .renderer-scroll-area');
    await viewport.evaluate(el => { el.scrollTop = 80; });
    assert.equal(await settledTop(), 80);
    await page.getByRole('button', { name: '立即补充', exact: true }).click();
    await page.getByText('1. Queued instruction', { exact: true }).waitFor({ state: 'hidden' });
    await settledTop();
    assert(await atBottom(), 'sending a queued instruction follows the live thread');
    assert(await editor.evaluate(el => document.activeElement === el));
    const offset = await viewport.evaluate(async view => {
      view.scrollTop = view.scrollHeight;
      await new Promise(requestAnimationFrame);
      const scrolled = new Promise(resolve => view.addEventListener('scroll', resolve, { once: true }));
      view.scrollTop -= 24;
      await scrolled;
      return view.scrollTop;
    });
    assert(offset > 0);
    toolOutput = 'Partial tool response\nSecond line\nThird line';
    for (const stream of eventStreams) stream.enqueue(encoder.encode(`data: ${JSON.stringify({ ...update, payload: { id: 'stream' } })}\n\n`));
    await page.getByText(toolOutput, { exact: true }).waitFor();
    await viewport.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await viewport.evaluate(view => view.scrollTop), offset, 'reading position after streaming output');
    await page.locator('.chat-scroller :is(.scroll-new-content, .chat-progress-jump):visible').click();
    assert(await viewport.evaluate(view => view.scrollHeight - view.clientHeight - view.scrollTop <= 1));
    assert(await editor.evaluate(el => document.activeElement === el), 'live jump also restores typing focus');
    const toolBlock = page.locator('.chat-trace .ui-code').filter({ hasText: toolOutput });
    const copyButton = toolBlock.getByRole('button', { name: '复制内容', exact: true });
    await copyButton.focus();
    assert(await toolBlock.evaluate(block => {
      const actions = block.querySelector('.ui-code-actions')!;
      const button = actions.querySelector('button')!.getBoundingClientRect();
      const bounds = block.getBoundingClientRect();
      return getComputedStyle(actions).opacity === '1' && button.top - bounds.top <= 12
        && bounds.right - button.right <= 12 && button.width >= 24 && button.height >= 24;
    }), 'the tool output copy icon is visible at the upper right on keyboard focus');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.keyboard.press('Enter');
    await toolBlock.getByRole('status').filter({ hasText: '已复制' }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), toolOutput);
    for (let index = 0; index < 2; index++) {
      await viewport.evaluate(el => { el.scrollTop = 20; });
      await page.locator(input).fill('Follow up');
      assert.equal(await settledTop(), 20);
      await page.locator(input).press('Enter');
      await page.waitForFunction(selector => document.querySelector<HTMLTextAreaElement>(selector)?.value === '', input);
    }
    const received = page.waitForResponse(response => response.url().endsWith('/api/web/call') && response.request().postDataJSON().target === 'chat.execute');
    await bothSupplements.promise;
    await page.getByText('Follow up', { exact: true }).nth(1).waitFor();
    await settledTop();
    assert(await atBottom(), 'Enter follows supplements before their receipts');
    assert.equal(supplements.length, 2);
    assert.notEqual(supplements[0]?.key, supplements[1]?.key);
    assert.deepEqual(supplements.map(({ kind, input }) => ({ kind, input })), [
      { kind: 'message', input: { runId: 'live-tool', text: 'Follow up' } },
      { kind: 'message', input: { runId: 'live-tool', text: 'Follow up' } },
    ]);
    supplementReceipt.resolve();
    await received;
    for (const route of ['/history', '/sessions/retired']) {
      await page.goto(new URL(route, server.url).href);
      await page.waitForSelector('main [role="alert"]', { state: "attached" });
      assert.equal(await page.$('.chrona-app-surface'), null);
    }
    // CHAT-050: evict the mounted thread, then cross the inactive query GC deadline.
    const idle = await page.context().newPage();
    await idle.addInitScript(() => localStorage.setItem('chrona.web.language', 'en'));
    await idle.clock.install();
    await idle.setViewportSize({ width: 1440, height: 900 });
    await idle.goto(new URL('/chat?conversation=row-1&lang=en', server.url).href);
    const history = idle.getByText('History 299', { exact: true });
    await history.waitFor();
    const before = historyReads;
    for (let i = 2; i <= 6; i++) {
      await idle.locator(`button[title="Sidebar conversation ${i}"]`).click({ modifiers: ['Control'] });
      await idle.getByText(`Loaded row-${i}`, { exact: true }).waitFor();
    }
    assert.equal(await history.count(), 0, 'old thread was unmounted');
    const sync = idle.waitForResponse(response => response.url().endsWith('/api/web/call') && response.request().postDataJSON().target === 'chat.read' && response.request().postDataJSON().args.id === 'row-1');
    publish('row-1');
    await (await sync).finished();
    await idle.clock.fastForward(3_600_000);
    assert.equal(historyReads, before + 1, 'background tab refreshes on event only');
    historyGate = Promise.withResolvers<void>();
    await idle.locator('.chat-tab-select[title="Sidebar conversation 1"]').evaluate(button => button.click());
    await history.waitFor({ timeout: 3000 });
    await refreshStarted.promise;
    assert.equal(historyReads, before + 2, 'return refreshes the snapshot');
    historyGate.resolve();
    await idle.getByText('Updated history', { exact: true }).waitFor();
    await idle.getByRole('button', { name: 'Close tab Sidebar conversation 1', exact: true }).click();
    await idle.getByRole('button', { name: 'Reopen closed tab' }).waitFor();
    await idle.clock.fastForward(310_000);
    historyGate = Promise.withResolvers<void>();
    await idle.getByRole('button', { name: 'Reopen closed tab' }).click();
    await idle.locator('.chat-column[role=status]').filter({ hasText: 'Loading conversations' }).waitFor({ timeout: 3000 });
    historyGate.resolve();
    await idle.getByText('Updated history', { exact: true }).waitFor();
    await idle.close();
    console.log('Chat viewport and retired route regressions passed.');
  } finally {
    growthReceipt.resolve();
    growthGate?.resolve();
    historyGate?.resolve();
    sendReceipt.resolve();
    supplementReceipt.resolve();
    await server.stop(true);
  }
});
