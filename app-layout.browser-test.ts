import { join } from 'node:path';
import { expect, test, viewports } from './browser-test.fixture';
import { createRegistrationTest } from './registration-test';
import { webAssets } from './web-assets';

const at = '2026-12-15T08:00:00Z';
const counters = { sampledAt: at, cpuUsageUsec: 4500000, memoryCurrentBytes: 104857600, memoryPeakBytes: 125829120 };
const samples = [18, 42, 33, 54, 68, 60, 78, 88, 85, 93, 100, 99];
const apps = [
  { name: 'remind', tool: 'list', ready: '.ui-item-list', result: { reminders: [
    { key: 'one', label: 'Team meeting', text: 'Review the project timeline', status: 'active', nextAt: at },
    { key: 'two', text: 'Check delivery', status: 'unknown' },
  ] } },
  { name: 'token-usage', tool: 'overview', ready: '.usage-chart', result: {
    query: { source: 'runs', offset: 0 }, coverage: { runs: { completedAt: at }, applications: {} },
    summary: { total: 13200, input: 8700, output: 4500, cacheRead: 1024, cacheWrite: null, records: 2, unknown: 0 },
    trend: samples.map((total, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, total })),
    groups: [{ label: 'meeting-notes', records: 2, total: 13200 }], count: 2,
    items: [1, 2].map(id => ({ id: 'run-' + id, date: at.slice(0, 10), sampledAt: at, timezone: 'UTC', source: 'runs', sessionId: 'meeting-notes', input: 4350, output: 2250, cacheRead: 512, cacheWrite: null, total: 6600, cost: null, status: 'finished' })),
  } },
  { name: 'resource-monitor', tool: 'overview', ready: '.resource-trend', result: {
    sampledAt: at, service: { ...counters, instanceId: 'host' }, names: { chat: 'Chat' }, historyEnabled: true,
    items: [{ ...counters, moduleId: 'chat', hash: 'fixture', generation: 'first', startedAt: at, state: 'running' }],
    history: samples.map((memory, i) => ({ at: new Date(Date.parse(at) + i * 60000).toISOString(), memory: memory * 1048576, cpu: i * 100000 })),
  } },
  { name: 'device-access', tool: 'status', ready: '.renderer-action-option', result: { phase: 'ready', mode: 'serve', active: false } },
  { name: 'mind', tool: 'overview', ready: '.mind-item-list', result: { visibilityRevision: 1, items: [
    { id: 'sample', revision: 1, goal: 'Review the project timeline', status: 'active', updatedAt: at, summary: 'Checking calendar entries' },
  ] } },
];

for (const { name, tool, ready, result } of apps) test(`[WEB-072] ${name} registered layout`, async ({ page }, info) => {
  const registration = await createRegistrationTest(join(import.meta.dir, `../chrona-module-${name}/index.ts`));
  const assets = webAssets(import.meta.dir);
  try {
    await registration.activate();
    const entry = (await registration.pages.list(true)).find(item => item.id === 'main')!;
    const bundle = (await registration.pages.get(name, 'main'))!;
    expect(entry.tools).toContain(tool);
    const server = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
      const path = new URL(request.url).pathname;
      if (path === '/api/web/bootstrap') return Response.json({ authenticated: true, authStatus: { authenticated: true, passwordSet: true }, pages: [entry], modules: [] });
      if (path === '/api/web/pages') return Response.json([entry]);
      if (path === `/api/web/pages/${name}/main/source`) return new Response(bundle.javascript, { headers: { 'content-type': 'text/javascript' } });
      if (path === `/api/web/pages/${name}/main/style`) return new Response(`@layer module-custom { @scope ([data-chrona-app="${name}"]) { ${bundle.css} } }`, { headers: { 'content-type': 'text/css' } });
      if (path === '/api/web/call' && (await request.json()).target === `${name}.${tool}`) return Response.json(result);
      if (path === '/api/web/events') return new Response(null, { status: 204 });
      if (path.startsWith('/api/')) return Response.json({}, { status: 404 });
      return assets(request);
    } });
    try {
      const app = page.locator(`[data-chrona-app="${name}"]`);
      await page.goto(new URL('/api/web/bootstrap', server.url).href);
      for (const language of ['zh-CN', 'en']) for (const theme of ['light', 'dark']) {
        await page.evaluate(({ language, theme }) => {
          localStorage.setItem('chrona.web.language', language);
          localStorage.setItem('chrona.theme', theme);
        }, { language, theme });
        await page.goto(new URL(`/p/${name}/main`, server.url).href);
        await expect(page.locator('html')).toHaveAttribute('lang', language);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(app.locator(ready).first()).toBeVisible();
        for (const viewport of viewports) {
          await page.setViewportSize(viewport);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
          if (language === 'zh-CN' && (viewport.width === 1440 && theme === 'light' || viewport.width === 390 && theme === 'dark')) {
            await page.screenshot({ path: info.outputPath(`${name}-${viewport.width}.png`) });
          }
        }
        if (name === 'resource-monitor') {
          await expect(app.getByRole('heading', { level: 1 })).toHaveText(language === 'zh-CN' ? '资源监控' : 'Resource Monitor');
          await app.locator('.resource-runs .ui-disclosure').click();
          await expect(app.locator('.resource-runs .resource-metrics')).toBeVisible();
        }
        if (name === 'remind') {
          await app.getByRole('searchbox').fill('timeline');
          await expect(app.getByText('Team meeting')).toBeVisible();
          await expect(app.getByText('Check delivery')).toHaveCount(0);
        }
      }
    } finally { server.stop(true); }
  } finally { await registration.close(); }
});
