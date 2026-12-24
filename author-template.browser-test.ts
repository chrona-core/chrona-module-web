import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { moduleTemplate } from '../chrona-module-author/template';
import { test, expect, viewports } from './browser-test.fixture';
import { createRegistrationTest } from './registration-test';
import { buildModule, prepareModule } from '../Chrona/apps/cli/src/config';
import { webAssets } from './web-assets';

async function generate(dir: string, name: string, workspace: boolean) {
  const output = moduleTemplate({ name, description: 'Checklist', variant: 'page' });
  for (const file of output.files) {
    let text = file.content;
    if (file.path === 'src/pages.ts') {
      text = text.replace('provideSidebar = false', 'provideSidebar = true');
      if (workspace) text = text.replace("= 'document';", "= 'workspace';");
    }
    await Bun.write(join(dir, file.path), text);
  }
  const cache = join(dir, '..', 'cache'), release = join(dir, '..', `${name}-release`);
  await prepareModule(dir, cache);
  await buildModule(dir, release, { cache, webSdk: join(import.meta.dir, 'sdk/build-page.js') });
  return createRegistrationTest(join(release, 'index.ts'));
}

test('[AUTHOR-001] [WEB-073] generated checklist, workspace and read-only panel', async ({ page }, info) => {
  const dir = info.outputPath('generated');
  await mkdir(dir, { recursive: true });
  const apps = new Map<string, Awaited<ReturnType<typeof generate>>>();
  const assets = webAssets(import.meta.dir);
  let showOther = false;
  let panelReads = 0;
  try {
    for (const name of ['notes', 'tasks']) {
      const app = await generate(join(dir, name), name, name === 'tasks');
      apps.set(name, app);
      await app.activate();
      for (const title of ['First', 'Second']) await app.callTool('add', { id: crypto.randomUUID(), title: `${name} ${title}` });
    }
    const pages = (await Promise.all([...apps.values()].map(app => app.pages.list(true)))).flat();
    const panels = (await Promise.all([...apps.values()].map(app => app.pages.list(true, 'inline', 'workspace.sidebar')))).flat();
    expect(panels.map(panel => panel.tools)).toEqual([['list'], ['list']]);
    const server = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
      const { pathname, searchParams } = new URL(request.url);
      if (pathname === '/api/web/bootstrap') return Response.json({ authenticated: true, authStatus: { authenticated: true, passwordSet: true }, pages, modules: [] });
      if (pathname === '/api/web/pages') return Response.json(searchParams.get('surface') === 'inline' ? panels.filter(p => showOther || p.module === 'tasks') : pages);
      if (pathname === '/api/web/events') return new Response(null, { status: 204 });
      const source = pathname.match(/^\/api\/web\/pages\/(notes|tasks)\/(main|sidebar)\/source$/);
      if (source) {
        const page = await apps.get(source[1])!.pages.get(source[1], source[2]);
        return new Response(page!.javascript, { headers: { 'content-type': 'text/javascript' } });
      }
      if (pathname === '/api/web/call') {
        const { target, args, page } = await request.json();
        const [name, tool] = target.split('.');
        if (page.id === 'sidebar') panelReads++;
        return Response.json(await apps.get(name)!.callTool(tool, args));
      }
      return pathname.startsWith('/api/') ? new Response(null, { status: 404 }) : assets(request);
    } });
    try {
      const goto = (name: string) => page.goto(new URL(`/p/${name}/main`, server.url).href);
      await page.goto(new URL('/api/web/pages', server.url).href);
      const workspace = page.locator('.workspace-main');
      const trigger = workspace.getByRole('button', { name: /^(扩展|Extensions)$/ });
      const panel = page.locator('.workspace-panel-body');
      await goto('tasks');
      await expect(workspace.getByText('tasks First')).toBeVisible();
      await expect(trigger).toHaveCount(0);
      showOther = true;
      for (const language of ['zh-CN', 'en']) for (const theme of ['light', 'dark']) {
        await page.evaluate(({ language, theme }) => {
          localStorage.setItem('chrona.web.language', language);
          localStorage.setItem('chrona.theme', theme);
        }, { language, theme });
        for (const viewport of viewports) {
          await page.setViewportSize(viewport);
          await goto('notes');
          await expect(page.locator('html')).toHaveAttribute('lang', language);
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          const search = page.getByPlaceholder(/搜索事项|Search items/);
          await search.fill('Second');
          await expect(page.getByText('notes Second')).toBeVisible();
          await expect(page.getByText('notes First')).toHaveCount(0);
          const capture = language === 'zh-CN' && (viewport.width === 390 ? theme === 'dark' : theme === 'light');
          if (capture) await page.screenshot({ path: info.outputPath(`list-${viewport.width}.png`) });
          const before = panelReads;
          await goto('tasks');
          await page.getByRole('button', { name: 'tasks Second' }).click();
          await expect(workspace.getByText('tasks Second')).toBeVisible();
          expect(panelReads).toBe(before);
          if (capture && viewport.width === 390) await page.screenshot({ path: info.outputPath('detail-390.png') });
          await trigger.click();
          await expect(panel.getByText('notes First')).toBeVisible();
          await expect(panel.getByRole('button', { name: /编辑|Edit|删除|Delete/ })).toHaveCount(0);
          await expect(page.locator('.workspace-panel')).toHaveCount(viewport.width === 1440 ? 1 : 0);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
          if (capture) await page.screenshot({ path: info.outputPath(`workspace-${viewport.width}.png`) });
          await page.keyboard.press('Escape');
          await expect(panel).toHaveCount(0);
          await expect(trigger).toBeFocused();
          await expect(workspace.getByText('tasks Second')).toBeVisible();
          if (viewport.width === 390) {
            await page.locator('.workspace-toolbar button').click();
            await expect(page.getByRole('button', { name: 'tasks Second' })).toBeVisible();
            if (capture) await page.screenshot({ path: info.outputPath('items-390.png') });
          }
        }
      }
    } finally { server.stop(true); }
  } finally {
    for (const app of apps.values()) await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
