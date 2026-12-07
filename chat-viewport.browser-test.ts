import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test, viewports } from './browser-test.fixture';
import { webAssets } from './web-assets';
import { createRegistrationTest } from './registration-test';

const root = import.meta.dir;
const chat = join(root, '../chrona-module-chat/dist');
const registered = { module: 'chat', moduleId: 'chat', id: 'main', title: 'Chat', layout: 'workspace', revision: '1', hash: 'fixture', hasStyle: true, tools: ['catalog', 'list', 'read', 'browse-directories', 'draft', 'execute'], keyed: [], props: {} };
const transcript = [
  { kind: 'tool', tool: 'fixture.read', callId: 'read', args: 'example.txt' },
  { kind: 'result', tool: 'fixture.read', callId: 'read', text: 'Expanded output\n'.repeat(40) },
  { kind: 'tool', tool: 'subagent', callId: 'solo', subagent: {
    version: 1, id: 'solo', execution: 'provider', title: 'Dependency scan', status: 'completed', runtimeLabel: 'Pi', depth: 1, prompt: 'Scan dependencies',
  } },
  { kind: 'tool', tool: 'subagent', callId: 'audit', subagent: {
    version: 1, id: 'audit', batchId: 'parallel', execution: 'provider', title: 'Audit', status: 'completed', runtimeLabel: 'Pi', depth: 1,
    steps: [{ kind: 'result', tool: 'read', text: 'Fixture audit passed' }],
  } },
  { kind: 'tool', tool: 'chat.delegate', callId: 'verify', subagent: {
    version: 1, id: 'verify', batchId: 'parallel', execution: 'chrona', title: 'Verify', status: 'waiting', runtimeLabel: 'Chrona', depth: 1,
    conversationId: 'delegated', runId: 'child-run', pendingApproval: { id: 'approval', tool: 'fixture.write' },
  } },
];
const fileViewer = join(root, '../chrona-module-file-viewer/dist');
const filePage = { module: 'file-viewer', moduleId: 'file-viewer', id: 'preview', title: 'File preview', layout: 'document', surface: 'modal', match: { slot: 'chat.file-preview' }, revision: '1', hash: 'fixture', hasVendorJavascript: true, tools: [], keyed: [], props: {} };
const mermaid = join(root, '../chrona-module-mermaid/dist');
const diagram = 'graph TD\n  A[Start] --> B[Finish]';
test('[WEB-026] Chat preserves viewport, inline renderer, preview and conversation behavior', async ({ page }) => {
  const registration = await createRegistrationTest(join(mermaid, '../index.ts'));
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
  let inlineMode: 'inactive' | 'active' | 'broken' | 'conflict' = 'inactive';
  let inlineHasNewMessage = false;
  const eventStreams = new Set<ReadableStreamDefaultController<Uint8Array>>();
  const encoder = new TextEncoder();
  let previewedFile: { providerId: string; path: string } | undefined;
  let sentDraft: string | undefined;
  const usage = { scope: 'run', cost: 0, input: 40, output: 2, total: 42, cacheRead: 0, cacheWrite: 0 };
  let savedDraftPatch: Record<string, unknown> | null = null;
  const conversation = {
    id: 'long', archived: false, pinned: false, title: 'Long conversation', updatedAt: '2026-01-01T00:00:00Z', revision: 0, draft: '',
    settings: { providerId: 'pi', model: 'openai/gpt-late', thinking: '', tools: [{ moduleId: 'files-id', tool: 'read' }] }, attachments: [], operations: [], deliveries: [], active: null,
    context: { contextId: 'current', providerId: 'pi' },
    messages: Array.from({ length: 50 }, (_, i) => i === 49
      ? { id: String(i), role: 'assistant', at: '2026-01-01T00:01:00Z', run: { runId: 'run', providerId: 'pi', contextId: 'current', events: [
        { kind: 'usage', payload: { value: { ...usage, contextTokens: 42, contextWindow: 200 } } },
        { kind: 'usage', payload: { value: { ...usage, contextTokens: null, contextWindow: null } } },
      ], transcript: [...transcript, { kind: 'text', text: '[Absolute path](/tmp/absolute.ts#L2) · [File URI](file:///tmp/source.ts#L3)' }], ended: true } }
      : { id: String(i), role: 'user', at: '2026-01-01T00:00:00Z', text: `Message ${i}`, attachments: [] }),
  };
  const binding = { locality: 'local', hostId: 'local', hostName: 'Local', path: '/work/projects', projectId: 'demo' };
  const rows = [
    conversation,
    { id: 'pinned-row', title: 'Pinned focus', pinned: true, archived: false, unread: true, updatedAt: '2026-01-02T00:00:00Z', runState: 'running' as const },
    { id: 'project-waiting', title: 'Project waiting', pinned: false, archived: false, unread: true, updatedAt: '2026-01-02T00:00:00Z', workspace: binding, runState: 'waiting' as const },
    { id: 'project-failed', title: 'Failed conversation', pinned: false, archived: false, updatedAt: '2026-01-02T00:00:00Z', workspace: { ...binding, projectId: 'failed-project' }, runState: 'error' as const },
    { id: 'qq-channel', title: 'QQ relay chat', pinned: false, archived: false, unread: true, updatedAt: '2026-01-02T00:00:00Z', origin: { moduleId: 'qq-id', name: 'qq' }, runState: 'running' as const },
    ...Array.from({ length: 40 }, (_, i) => ({ id: `row-${i}`, title: `Sidebar conversation ${i}`, pinned: false, updatedAt: '2026-01-01T00:00:00Z', workspace: i === 0 ? binding : undefined, archived: false })),
    { id: 'archived', title: 'Archived fixture', pinned: false, updatedAt: '2026-01-01T00:00:00Z', archived: true },
  ];
  const provider = (id: string, name: string, available = true) => ({ id, name, available, capabilities: { conversation: true }, inspections: [{ query: 'directories', version: 1, scope: 'provider' }] });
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
      'remote-gpu-pi': { environment: environment('remote', 'GPU'), models: [model('deepseek/r1', 'DeepSeek R1')] },
      'remote-offline-pi': { environment: { ...environment('remote', 'Offline'), hostId: 'offline' }, offline: true, offlineReason: 'Fixture offline', models: [] },
    },
  };
  const webAsset = webAssets(root);
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request, server) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/runtime/') || path === '/style.css') return webAsset(request);
    if (path === '/api/web/pages/chat/main/source') return new Response(Bun.file(join(chat, 'ui.js')));
    if (path === '/api/web/pages/chat/main/style') {
      const css = await Bun.file(join(chat, 'ui.css')).text();
      return new Response(`@layer module-custom { @scope ([data-chrona-app="chat"][data-chrona-revision="1"]) { ${css} } }`, { headers: { 'content-type': 'text/css' } });
    }
    if (path === '/api/web/pages') {
      if (request.url.endsWith('surface=modal')) return Response.json([filePage]);
      if (!request.url.endsWith('surface=inline')) return Response.json([registered]);
      if (inlineMode === 'inactive') return Response.json([]);
      if (inlineMode === 'broken') return Response.json([{ ...renderers[0], revision: 'broken' }]);
      if (inlineMode === 'conflict') return Response.json([renderers[0], { ...renderers[0], id: 'duplicate' }]);
      return Response.json(renderers);
    }
    if (path === '/api/web/file-preview' && request.method === 'POST') {
      const args = await request.json();
      if (args.action === 'stat') {
        previewedFile = args;
        return Response.json({ kind: 'text', path: args.path, name: args.path.split('/').at(-1), url: '/api/web/file-preview/fixture' });
      }
    }
    if (path === '/api/web/file-preview/fixture') return new Response('First line\nSecond line\nThird line');
    if (path.startsWith('/api/web/pages/mermaid/')) {
      const asset = path.split('/').at(-1);
      if (path.includes('/broken/')) return new Response(null, { status: 404 });
      if (asset === 'source' || asset === 'vendor-0.js') return new Response(Bun.file(join(mermaid, asset === 'source' ? 'page.js' : asset)));
      if (asset === 'style') return new Response(Bun.file(join(mermaid, 'page.css')));
    }
    if (path.startsWith('/api/web/pages/file-viewer/preview/')) {
      const asset = path.split('/').at(-1);
      if (asset === 'source' || asset === 'vendor-0.js') return new Response(Bun.file(join(fileViewer, asset === 'source' ? 'page.js' : asset)));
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
      if (target === 'chat.list') return Response.json({ items: rows });
      if (target === 'chat.read') {
        if (args.id === 'inline') return Response.json({ ...conversation, id: 'inline', revision: Number(inlineHasNewMessage), messages: [
          { id: 'diagram', role: 'assistant', run: { ended: true, transcript: [
            { kind: 'text', text: `\`\`\`mermaid\n${diagram}\n\`\`\`` },
            { kind: 'tool', tool: 'm_mermaid_preview', callId: 'diagram' },
            { kind: 'result', tool: 'm_mermaid_preview', callId: 'diagram', text: JSON.stringify({ source: diagram }) },
          ] } },
          ...(inlineHasNewMessage ? [{ id: 'new-message', role: 'user', text: 'New message after diagram' }] : []),
        ] });
        return Response.json(args.id === 'long' ? conversation : { ...conversation, id: args.id, context: null, messages: [] });
      }
      if (target === 'chat.execute') {
        sentDraft = args.input.snapshot.draft;
        conversation.revision++;
        return Response.json({ ...conversation, operations: [{ key: args.key, kind: args.kind, status: 'succeeded' }] });
      }
      if (target === 'chat.catalog') return Response.json(catalog);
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
    const inlineUrl = new URL('/chat?conversation=inline', server.url).href;
    inlineMode = 'active';
    await page.goto(inlineUrl);
    await page.waitForFunction(() => [...document.images].some(image => image.src.startsWith('blob:') && image.naturalWidth > 0));
    await page.click('.chat-trace-trigger');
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
    inlineMode = 'inactive';
    for (const stream of eventStreams) stream.enqueue(encoder.encode('data: {"type":"system.invalidate","scopes":["pages"]}\n\n'));
    await page.waitForFunction(() => !document.querySelector('.mermaid-view') && document.querySelector('.chat-thread pre')?.textContent?.includes('graph TD')).catch(async error => {
      throw new Error(`Inline disable did not restore source: ${await page.$$eval('.chat-thread pre, .mermaid-view', nodes => nodes.map(node => node.textContent?.slice(0, 45)).join('|'))}`, { cause: error });
    });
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
    inlineMode = 'inactive';
    for (const { width, height } of viewports) {
      await page.setViewportSize({ width, height });
      await page.goto(new URL('/chat?new=1', server.url).href);
      await page.waitForSelector('.chat-welcome .chat-composer', { state: "visible" });
      await assertFits(`${width}×${height} welcome`);
      await page.goto(new URL('/chat?session=retired&conversation=long', server.url).href);
      await page.waitForFunction(() => document.querySelectorAll('.chat-thread article').length === 50);
      const hud = await page.$eval('.chat-composer .chat-provider-hud', node => node.textContent);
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
        return { scrollerTop: scroller.top, sameRow: Math.abs(title.top + title.height / 2 - (actions.top + actions.height / 2)) <= 12, noOverlap: title.right <= actions.left, columnWidth: column.width };
      });
      assert(headerGeo.scrollerTop <= 50, `single workspace header <= 50px (${headerGeo.scrollerTop})`);
      assert(headerGeo.sameRow && headerGeo.noOverlap, `header title and shell actions share single row without overlap at ${width}×${height}`);
      if (width === 1440) assert(headerGeo.columnWidth > 840, `wide adaptive chat column (${headerGeo.columnWidth} > 840)`);
      await page.click('.chat-trace-trigger');
      await page.waitForSelector('.chat-trace pre', { state: "visible" });
      await assertFits(`${width}×${height} expanded code`);
      assert(await page.$eval('.chat-scroller .renderer-scroll-area', element => element.scrollHeight > element.clientHeight));
      const single = page.locator('.chat-subagent-card').filter({ hasText: 'Dependency scan' });
      await single.locator('.chat-trace-trigger').click();
      await single.getByText('Scan dependencies', { exact: true }).waitFor();
      const batch = page.locator('.chat-subagent-card').filter({ hasText: /1\/2/ });
      await batch.locator('.chat-trace-trigger').click();
      await batch.getByRole('button', { name: /Audit/ }).click();
      const sheet = page.getByRole('dialog');
      await sheet.getByRole('heading', { name: 'Audit', exact: true }).waitFor();
      assert.equal(await sheet.getByRole('button', { name: /Stop subagent|停止此子代理/ }).count(), 0);
      if (width < 768) await sheet.locator('select').selectOption('verify');
      else await sheet.getByRole('tab', { name: 'Verify' }).click();
      await sheet.getByRole('button', { name: /Review request|去审批/ }).waitFor();
      await sheet.getByRole('button', { name: /Stop subagent|停止此子代理/ }).waitFor();
      assert(await sheet.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      await assertFits(`${width}×${height} subagent drawer`);
      await page.keyboard.press('Escape');
      await sheet.waitFor({ state: 'hidden' });
    }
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
    for (const { width, height } of viewports) {
      for (const lang of ['zh-CN', 'en']) for (const theme of ['light', 'dark']) {
        const en = lang === 'en';
        await page.setViewportSize({ width, height });
        await page.goto(new URL(`/chat?new=1&lang=${lang}&theme=${theme}`, server.url).href);
        await page.waitForSelector('.chat-composer', { state: "attached" });
        await page.waitForFunction(([language, mode]) => document.documentElement.lang === language && document.documentElement.dataset.theme === mode, [lang, theme]);
        if (width < 768) await page.click('.chat-mobile-toggle');
        const sidebar = width < 768 ? '.chat-sidebar-sheet .chat-sidebar' : '.workspace-sidebar .chat-sidebar';
        await page.waitForSelector(`${sidebar} .chat-project summary`, { state: "visible" });
        // Verify group ordering: Pinned -> Projects -> Channels -> Recent, item height >= 38px, and runState dots
        const sidebarChecks = await page.$eval(sidebar, root => {
          const groups = [...root.querySelectorAll('.chat-group')].map(el => el.getAttribute('data-group'));
          const itemHeights = [...root.querySelectorAll('.chat-group li')].slice(0, 5).map(li => li.getBoundingClientRect().height);
          const channelSummary = root.querySelector('.chat-channel summary')?.textContent ?? '';
          const groupStates = [...root.querySelectorAll('.chat-group-state')].map(el => el.getAttribute('data-state'));
          const pinnedDot = root.querySelector('[data-group="pinned"] .chat-run-dot')?.getAttribute('data-state');
          return { groups, minHeight: Math.min(...itemHeights), channelSummary, groupStates, pinnedDot };
        });
        assert.deepEqual(sidebarChecks.groups, ['pinned', 'projects', 'channels', 'recent'], `sidebar group order ${width}×${height} ${lang}`);
        assert(sidebarChecks.minHeight >= 38, `sidebar item height >= 38 (${sidebarChecks.minHeight})`);
        assert(sidebarChecks.channelSummary.includes('QQ'), 'QQ channel group visible');
        assert(sidebarChecks.groupStates.includes('waiting') && sidebarChecks.groupStates.includes('running'), 'collapsed project/channel headers show runState');
        assert.equal(sidebarChecks.pinnedDot, 'running');
        const failedProject = page.locator(`${sidebar} .chat-project details`).filter({ has: page.locator('summary').filter({ hasText: 'Failed project' }) });
        await failedProject.locator('summary').waitFor({ state: 'visible' });
        assert.equal(await failedProject.locator('summary .chat-group-state').count(), 0);
        await failedProject.locator('summary').click();
        await failedProject.locator('li .chat-run-dot[data-state="error"]').waitFor({ state: 'visible' });
        for (const marker of ['[data-group="pinned"] button > .chat-unread-dot:first-child', '.chat-project:not(.chat-channel) summary .chat-unread-dot', '.chat-channel summary .chat-unread-dot']) {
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
        await page.waitForSelector(`${sidebar} .chat-project summary`, { state: "attached" });
        if (width < 768) await page.click(`.chat-sidebar-sheet button[aria-label="${en ? 'Close conversation list' : '关闭会话列表'}"]`);
        else {
          await page.click('.chat-sidebar-toggle');
          await page.waitForSelector('.renderer-workspace.sidebar-closed', { state: "attached" });
          await page.click('.chat-sidebar-toggle');
          await page.waitForSelector('.renderer-workspace.sidebar-open', { state: "attached" });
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
      }
    }
    // Verify ModelPicker scroll-to-selected and single-form Conversation Settings on existing conversation
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(new URL('/chat?conversation=long&lang=zh-CN&theme=dark', server.url).href);
    await page.waitForSelector('.chat-model-button', { state: "attached" });
    await page.click('.chat-model-button');
    await page.waitForSelector('.ui-picker-item[data-selected]', { state: "visible" });
    assert(await page.evaluate(() => {
      const viewport = document.querySelector('.ui-picker-viewport')!.getBoundingClientRect();
      const selected = document.querySelector('.ui-picker-item[data-selected]')!.getBoundingClientRect();
      return selected.top >= viewport.top - 1 && selected.bottom <= viewport.bottom + 1;
    }), 'ModelPicker scrolls selected model into viewport');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ui-picker', { state: "hidden" });
    await page.click('button[aria-label="对话设置"]');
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
      await page.waitForFunction(text => document.querySelector('[role=dialog] .preview-line.marked code')?.textContent === text, line);
      assert.equal(previewedFile?.providerId, 'pi');
      assert.equal(previewedFile?.path, path);
      await page.keyboard.press('Escape');
      await page.waitForSelector('[role=dialog]', { state: "hidden" });
      assert.equal(new URL(page.url()).searchParams.get('conversation'), 'long');
    }
    const input = '.chat-composer textarea';
    await page.locator(input).fill('Draft survives navigation');
    await page.click('button[title="Pinned focus"]');
    await page.waitForSelector('.chat-welcome .chat-composer', { state: "attached" });
    assert.equal(await page.$('.chat-provider-hud'), null);
    await page.click('button[title="Long conversation"]');
    await page.waitForFunction(selector => document.querySelector<HTMLTextAreaElement>(selector)?.value === 'Draft survives navigation', input);
    await page.reload();
    await page.waitForFunction(selector => document.querySelector<HTMLTextAreaElement>(selector)?.value === 'Draft survives navigation', input);
    await page.click('.chat-composer button[aria-label="发送"]');
    await page.waitForFunction(selector => document.querySelector<HTMLTextAreaElement>(selector)?.value === '', input);
    assert.equal(sentDraft, 'Draft survives navigation');
    for (const route of ['/history', '/sessions/retired']) {
      await page.goto(new URL(route, server.url).href);
      await page.waitForSelector('main [role="alert"]', { state: "attached" });
      assert.equal(await page.$('.chrona-app-surface'), null);
    }
    console.log('Chat viewport and retired route regressions passed.');
  } finally {
    await server.stop(true);
  }
});
