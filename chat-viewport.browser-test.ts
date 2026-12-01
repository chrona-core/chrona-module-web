import assert from 'node:assert/strict';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { importMap } from './runtime-map';

const root = import.meta.dir;
const chat = join(root, '../chrona-module-chat/dist');
const registered = { module: 'chat', moduleId: 'chat', id: 'main', title: 'Chat', layout: 'workspace', revision: '1', hash: 'fixture', hasStyle: true, tools: ['catalog', 'list', 'read', 'browse-directories'], keyed: [], props: {} };
const transcript = [
  { kind: 'tool', tool: 'fixture.read', callId: 'read', args: 'example.txt' },
  { kind: 'result', tool: 'fixture.read', callId: 'read', text: 'Expanded output\n'.repeat(40) },
];
const conversation = {
  id: 'long', archived: false, pinned: false, title: 'Long conversation', updatedAt: '2026-01-01T00:00:00Z', revision: 0, draft: '',
  settings: { providerId: '', model: '', thinking: '', tools: [] }, attachments: [], operations: [], deliveries: [], active: null,
  messages: Array.from({ length: 50 }, (_, i) => i === 49
    ? { id: String(i), role: 'assistant', run: { transcript, ended: true } }
    : { id: String(i), role: 'user', text: `Message ${i}`, attachments: [] }),
};
const binding = { locality: 'local', hostId: 'local', hostName: 'Local', path: '/work/projects', projectId: 'demo' };
const rows = [conversation, ...Array.from({ length: 40 }, (_, i) => ({ ...conversation, id: `row-${i}`, title: `Sidebar conversation ${i}`, workspace: i === 0 ? binding : undefined, archived: false })),
  { ...conversation, id: 'archived', title: 'Archived fixture', archived: true }];
const provider = (id: string, name: string, available = true) => ({ id, name, available, capabilities: { conversation: true }, inspections: [{ query: 'directories', version: 1, scope: 'provider' }] });
const environment = (locality: string, hostName: string) => ({ locality, hostId: locality, hostName, driverLabel: 'Pi', directoryPolicy: { allowedRoots: [], mode: 'unrestricted' } });
const model = (value: string, label: string) => ({ value, label, effort: { options: ['low', 'high'], default: 'high' } });
const catalog = { tools: [], projects: [{ id: 'demo', name: 'Example project', binding }], providers: [provider('pi', 'Pi'), provider('remote-gpu-pi', 'GPU · Pi'), provider('remote-offline-pi', 'Offline · Pi', false)], configs: {
  pi: { environment: environment('local', 'Local'), models: [model('anthropic/claude', 'Claude'), model('openai/gpt', 'GPT')], defaultModel: 'openai/gpt' },
  'remote-gpu-pi': { environment: environment('remote', 'GPU'), models: [model('deepseek/r1', 'DeepSeek R1')] },
  'remote-offline-pi': { environment: { ...environment('remote', 'Offline'), hostId: 'offline' }, offline: true, offlineReason: 'Fixture offline', models: [] },
} };
const html = (await Bun.file(join(root, 'index.html')).text()).replace('<!--CHRONA_IMPORT_MAP-->', `<script type="importmap">${importMap}</script>`);
const server = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
  const path = new URL(request.url).pathname;
  if (path.startsWith('/runtime/') || path === '/style.css') return new Response(Bun.file(join(root, path)));
  if (path === '/api/web/pages/chat/main/source') return new Response(Bun.file(join(chat, 'ui.js')));
  if (path === '/api/web/pages/chat/main/style') {
    const css = await Bun.file(join(chat, 'ui.css')).text();
    return new Response(`@layer module-custom { @scope ([data-chrona-app="chat"][data-chrona-revision="1"]) { ${css} } }`, { headers: { 'content-type': 'text/css' } });
  }
  if (path === '/api/web/bootstrap') return Response.json({ authenticated: true, authStatus: { authenticated: true, passwordSet: true }, pages: [registered], modules: [] });
  if (path === '/api/web/events') return new Response(': connected\n\n', { headers: { 'content-type': 'text/event-stream' } });
  if (path === '/api/web/call') {
    const { target, args } = await request.json();
    if (target === 'chat.list') return Response.json({ items: rows });
    if (target === 'chat.read') return Response.json(conversation);
    if (target === 'chat.catalog') return Response.json(catalog);
    if (target === 'chat.browse-directories') {
      const path = args.path ?? '/work';
      const entries = (path === '/work' ? ['projects', 'scratch'] : path === '/' ? ['work'] : path === '/work/projects' ? ['demo-repo'] : []).map(name => ({ name, path: `${path.replace(/\/$/, '')}/${name}`, isGitRepo: name === 'demo-repo' }));
      return Response.json({ currentPath: path, parentPath: path === '/' ? null : path.slice(0, path.lastIndexOf('/')) || '/', roots: [{ label: '/', path: '/' }], entries, truncated: false });
    }
  }
  if (!path.startsWith('/api/')) return new Response(html, { headers: { 'content-type': 'text/html' } });
  return Response.json({ message: `Unexpected fixture request: ${path}` }, { status: 404 });
} });

const executablePath = process.env.CHRONA_TEST_CHROME ?? Bun.which('chromium') ?? Bun.which('google-chrome');
assert(executablePath, 'Set CHRONA_TEST_CHROME to a Chrome/Chromium executable');
const browser = await puppeteer.launch({ executablePath, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  async function assertFits(label: string) {
    assert.deepEqual(await page.evaluate(() => {
      const root = document.documentElement;
      const composer = document.querySelector('.chat-composer')!.getBoundingClientRect();
      const nav = document.querySelector('.shell-mobile')!.getBoundingClientRect();
      return { vertical: root.scrollHeight - root.clientHeight, horizontal: root.scrollWidth - root.clientWidth, scrollY: window.scrollY, composerVisible: composer.height > 0 && composer.bottom <= (nav.height ? nav.top : root.clientHeight) };
    }), { vertical: 0, horizontal: 0, scrollY: 0, composerVisible: true }, label);
  }
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]] as const) {
    await page.setViewport({ width, height });
    await page.goto(new URL('/chat?new=1', server.url).href);
    await page.waitForSelector('.chat-welcome .chat-composer', { visible: true });
    await assertFits(`${width}×${height} welcome`);
    await page.goto(new URL('/chat?session=retired&conversation=long', server.url).href);
    await page.waitForFunction(() => document.querySelectorAll('.chat-thread article').length === 50);
    await assertFits(`${width}×${height} long conversation`);
    await page.click('.chat-trace-trigger');
    await page.waitForSelector('.chat-trace pre', { visible: true });
    await assertFits(`${width}×${height} expanded code`);
    assert(await page.$eval('.chat-scroller .renderer-scroll-area', element => element.scrollHeight > element.clientHeight));
  }
  const clickText = (selector: string, label: string) => page.$$eval(selector, (items, text) => {
    const item = items.find(node => node.textContent?.trim() === text) as HTMLElement | undefined;
    if (!item) throw new Error(`Missing ${text} in ${selector}`);
    item.click();
  }, label);
  await page.evaluateOnNewDocument(() => {
    const flags = new URLSearchParams(location.search);
    if (flags.has('lang')) localStorage.setItem('chrona.web.language', flags.get('lang')!);
    if (flags.has('theme')) localStorage.setItem('chrona.theme', flags.get('theme')!);
  });
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]] as const) {
    for (const lang of ['zh-CN', 'en']) for (const theme of ['light', 'dark']) {
      const en = lang === 'en';
      await page.setViewport({ width, height });
      await page.goto(new URL(`/chat?new=1&lang=${lang}&theme=${theme}`, server.url).href);
      await page.waitForSelector('.chat-composer');
      await page.waitForFunction((language, mode) => document.documentElement.lang === language && document.documentElement.dataset.theme === mode, {}, lang, theme);
      if (width < 768) await page.click('.chat-mobile-toggle');
      const sidebar = width < 768 ? '.chat-sidebar-sheet .chat-sidebar' : '.workspace-sidebar .chat-sidebar';
      await page.waitForSelector(`${sidebar} .chat-project summary`, { visible: true });
      assert(await page.$eval(sidebar, root => {
        const top = root.querySelector('.chat-sidebar-top')!, footer = root.querySelector('.chat-sidebar-footer')!, scroll = root.querySelector('.chat-sidebar-scroll')!;
        const before = [top.getBoundingClientRect().top, footer.getBoundingClientRect().top];
        scroll.scrollTop = 300;
        return scroll.scrollTop > 0 && root.scrollTop === 0 && !top.querySelector('[role="tablist"]')
          && before[0] === top.getBoundingClientRect().top && before[1] === footer.getBoundingClientRect().top && footer.getBoundingClientRect().bottom <= innerHeight;
      }), `sidebar scroll ${width}×${height} ${lang} ${theme}`);
      await page.click(`${sidebar} .chat-sidebar-footer button`);
      await page.waitForFunction(selector => document.querySelector(selector)?.textContent?.includes('Archived fixture'), {}, sidebar);
      await page.click(`${sidebar} .chat-sidebar-top [role="status"] button`);
      await page.waitForSelector(`${sidebar} .chat-project summary`);
      if (width < 768) await page.click(`.chat-sidebar-sheet button[aria-label="${en ? 'Close conversation list' : '关闭会话列表'}"]`);
      await page.click('.chat-model-button');
      await page.waitForFunction(() => [...document.querySelectorAll('.ui-picker-group-label')].some(label => label.textContent?.includes('Anthropic')));
      assert(await page.$$eval('.ui-picker-group-label', labels => labels.some(label => label.textContent?.includes('Offline'))));
      await clickText('.ui-picker-pills button', 'GPU · Pi');
      await page.waitForFunction(() => document.querySelector('.ui-picker-group-label')?.textContent?.includes('DeepSeek'));
      assert.deepEqual(await page.$$eval('.ui-picker-item .ui-picker-item-copy > span', items => items.map(item => item.textContent)), ['DeepSeek R1']);
      await page.keyboard.press('Escape');
      await page.waitForSelector('.ui-picker', { hidden: true });
      await page.click('.chat-welcome .chat-workspace');
      await page.waitForSelector('.ui-picker-breadcrumbs [aria-current]');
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
      await page.type('.ui-picker-search input', 'proj');
      assert.deepEqual(await page.$$eval('.ui-picker-item', items => items.map(item => item.textContent)), ['projects']);
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('.ui-picker-target')?.textContent === '/work/projects');
      await page.waitForFunction(() => document.querySelector('.ui-picker-item')?.parentElement?.textContent?.includes('Git'));
      await assertFits('directory picker');
      await clickText('.ui-picker-footer button', en ? 'Select this directory' : '选择此目录');
      await page.waitForSelector('.ui-picker', { hidden: true });
      await page.click('.chat-model-button');
      await page.waitForSelector('.ui-picker-group-label');
      assert(await page.$$eval('.ui-picker-group-label', labels => labels.some(label => label.textContent?.includes('Anthropic') && getComputedStyle(label).position === 'sticky')));
      await page.type('.ui-picker-search input', 'Claude');
      assert.deepEqual(await page.$$eval('.ui-picker-item .ui-picker-item-copy > span', items => items.map(item => item.textContent)), ['Claude']);
      await assertFits('model picker');
      await page.click('.ui-picker-item');
      await page.waitForFunction(() => document.querySelector('.chat-model-button')?.textContent?.includes('Claude'));
    }
  }
  for (const route of ['/history', '/sessions/retired']) {
    await page.goto(new URL(route, server.url).href);
    await page.waitForSelector('main [role="alert"]');
    assert.equal(await page.$('.chrona-app-surface'), null);
  }
  console.log('Chat viewport and retired route regressions passed.');
} finally {
  await browser.close();
  server.stop(true);
}
