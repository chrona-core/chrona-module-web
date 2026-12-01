import { expect, test } from "bun:test";
import puppeteer, { type HTTPRequest } from "puppeteer-core";

test("registered modules render in the shell, contain asset failures, and ignore a late source after navigation", async () => {
  const chrome = process.env.CHRONA_TEST_CHROME ?? Bun.which("google-chrome") ?? Bun.which("chromium");
  if (!chrome) throw new Error("Set CHRONA_TEST_CHROME to a Chrome/Chromium executable");
  const workbench = Bun.spawn([process.execPath, "dev-workbench.ts"], { cwd: import.meta.dir, stdout: "pipe", stderr: "inherit" });
  try {
    const address = await workbench.stdout.getReader().read();
    if (address.done) throw new Error("Workbench stopped before starting");
    const origin = new TextDecoder().decode(address.value).trim();
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    try {
      const page = await browser.newPage();
      page.setDefaultTimeout(8_000);
      await page.goto(`${origin}/p/workbench/guide`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector('input[name="password"]');
      expect(await page.$(".chrona-app-surface")).toBeNull();
      await page.type('input[name="password"]', "workbench-password");
      await page.setRequestInterception(true);
      let pending: HTTPRequest | undefined;
      page.on("request", request => {
        const url = new URL(request.url());
        if (/\/(?:guide|main)\/source$/.test(url.pathname) && !url.searchParams.has("attempt")) pending = request;
        else void request.continue();
      });
      await page.click('form button[type="submit"]');
      await page.waitForSelector(".chrona-app-surface .page-skeleton");
      if (!pending) await page.waitForRequest(request => request.url().includes("/guide/source"));
      await pending!.respond({ status: 503, contentType: "text/plain" });
      await page.waitForSelector('.chrona-app-surface [role="alert"]');
      await page.click('.chrona-app-surface [role="alert"] button');
      await page.waitForFunction(() => document.querySelector(".chrona-app-surface")?.textContent?.includes("Shared React and Query context are active.")).catch(async error => {
        throw new Error(await page.$eval("main", main => main.textContent ?? ""), { cause: error });
      });
      expect(await page.$(".shell-nav")).not.toBeNull();
      pending = undefined;
      const mainRequested = page.waitForRequest(request => new URL(request.url()).pathname.endsWith("/main/source"));
      await page.evaluate(() => {
        const link = document.createElement("a");
        link.href = "/p/workbench/main";
        document.body.append(link);
        link.click();
        link.remove();
      });
      await mainRequested;
      await page.click('.shell-nav a[href="/"]');
      await page.waitForSelector(".decision-card");
      const sourceLoaded = page.waitForResponse(response => new URL(response.url()).pathname.endsWith("/main/source"));
      await (pending as HTTPRequest | undefined)?.continue();
      await sourceLoaded;
      expect(await page.$(".chrona-app-surface")).toBeNull();
    } finally { await browser.close(); }
  } finally { workbench.kill("SIGTERM"); await workbench.exited; }
}, 30_000);

test("page builder CSS guardrails and three-viewport workbench geometry gate enforce density, contrast, and focus order", async () => {
  const { buildChronaPage } = await import("./sdk/build-page");
  const { mkdtemp, rm, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const temp = await mkdtemp(join(tmpdir(), "chrona-css-gate-"));
  try {
    const entry = join(temp, "page.tsx");
    await writeFile(entry, 'import { defineChronaPage, PageShell } from "@chrona/web-ui"; export default defineChronaPage(() => <PageShell>ok</PageShell>);');
    await expect(buildChronaPage({ entry, module: "demo", css: ".a { font-size: 11px; }" })).rejects.toThrow("font-size >= 12px");
    await expect(buildChronaPage({ entry, module: "demo", css: ".a { color: #ff0000; }" })).rejects.toThrow("semantic var(--*) tokens");
    await expect(buildChronaPage({ entry, module: "demo", css: Array.from({ length: 320 }, (_, i) => `.rule-${i} { padding: 4px; }`).join("\n") })).rejects.toThrow("exceeds 6 KiB");
  } finally {
    await rm(temp, { recursive: true, force: true });
  }

  const chrome = process.env.CHRONA_TEST_CHROME ?? Bun.which("google-chrome") ?? Bun.which("chromium");
  if (!chrome) throw new Error("Set CHRONA_TEST_CHROME to a Chrome/Chromium executable");
  const workbench = Bun.spawn([process.execPath, "dev-workbench.ts"], { cwd: import.meta.dir, stdout: "pipe", stderr: "inherit" });
  try {
    const address = await workbench.stdout.getReader().read();
    const origin = new TextDecoder().decode(address.value).trim();
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900 });
      await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector('input[name="password"]');
      await page.type('input[name="password"]', "workbench-password");
      await page.click('form button[type="submit"]');
      await page.waitForSelector(".today-page");

      for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]] as const) {
        await page.setViewport({ width, height });
        for (const route of ["/", "/apps", "/settings", "/p/workbench/guide", "/p/workbench/main"]) {
          await page.evaluate(href => {
            const a = document.createElement("a");
            a.href = href;
            document.body.append(a);
            a.click();
            a.remove();
          }, route);
          await new Promise(resolve => setTimeout(resolve, 120));
          const metrics = await page.evaluate(() => {
            const overflow = document.documentElement.scrollWidth - window.innerWidth;
            const tinyFonts = [...document.querySelectorAll("h1,h2,h3,p,span,a,button,label,time")]
              .filter(el => {
                const rect = el.getBoundingClientRect();
                return rect.width > 2 && rect.height > 2 && !el.classList.contains("sr-only") && getComputedStyle(el).clipPath === "none";
              })
              .map(el => parseFloat(getComputedStyle(el).fontSize))
              .filter(size => size > 0 && size < 11.9);
            const navItems = [...document.querySelectorAll(".shell-nav a, .shell-nav button")]
              .filter(el => (el as HTMLElement).offsetParent !== null)
              .map(el => Math.round(el.getBoundingClientRect().top));
            let focusOrderBroken = false;
            for (let i = 1; i < navItems.length; i++) {
              if (navItems[i]! < navItems[i - 1]! - 2) focusOrderBroken = true;
            }
            return { overflow, tinyCount: tinyFonts.length, scrollHeight: document.documentElement.scrollHeight, focusOrderBroken };
          });
          expect(metrics.overflow).toBeLessThanOrEqual(0);
          expect(metrics.tinyCount).toBe(0);
          expect(metrics.focusOrderBroken).toBe(false);
          if (width === 1440 && route === "/") {
            // Even with 20 notifications, 7 reminders, and 9 conversations, Today stays bounded near 1 screen.
            expect(metrics.scrollHeight).toBeLessThanOrEqual(1150);
          }
        }
      }

      // These navigations test layout and routing without keeping one SSE connection per reload open.
      await page.setRequestInterception(true);
      page.on('request', request => {
        if (new URL(request.url()).pathname === '/api/web/events') void request.respond({ status: 204 });
        else void request.continue();
      });
      for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]] as const) {
        for (const lang of ['zh-CN', 'en']) for (const mode of ['light', 'dark']) {
          await page.setViewport({ width, height });
          await page.evaluate((locale, theme) => {
            localStorage.setItem('chrona.web.language', locale);
            localStorage.setItem('chrona.theme', theme);
          }, lang, mode);
          await page.goto(new URL('/apps', page.url()).href, { waitUntil: 'domcontentloaded' });
          await page.waitForSelector('main .app-launch[href="/p/workbench/main"]');
          await page.waitForSelector('main a[href="/modules/mail-id"]');
          await page.waitForFunction((locale, theme) => document.documentElement.lang === locale && document.documentElement.dataset.theme === theme, {}, lang, mode);
          const titles = await page.$$eval('main section h3', nodes => nodes.map(node => node.textContent));
          expect(titles).toContain(lang === 'en' ? 'App pages' : '应用页面');
          expect(titles).toContain(lang === 'en' ? 'Installed apps' : '已安装应用');
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          const pin = '.apps-catalog-card:has(a[href="/p/workbench/main"]) .apps-pin-toggle';
          await page.click(pin);
          await page.waitForSelector(`${pin}[aria-pressed="true"]`);
          if (width >= 768) await page.waitForSelector('.shell-pinned a[href="/p/workbench/main"]');
          expect(new URL(page.url()).pathname).toBe('/apps');
          await page.click(pin);
          await page.waitForSelector(`${pin}[aria-pressed="false"]`);
          if (width >= 768) {
            await page.waitForSelector('.shell-pinned a[href="/p/workbench/main"]', { hidden: true });
            await page.click('.shell-nav a[href="/activity"]');
          } else {
            await page.$$eval('.shell-header button', (buttons, label) => buttons.find(button => button.textContent?.trim() === label)!.click(), lang === 'en' ? 'More' : '更多');
            await page.click('.shell-menu a[href="/activity"]');
          }
          await page.waitForSelector('[role="tabpanel"] .ui-bounded-footer', { timeout: 5000 }).catch(async error => {
            throw new Error(`${width}×${height} ${lang} ${mode} ${page.url()} ${await page.$eval('main', main => main.textContent)}`, { cause: error });
          });
          expect(await page.$('main a[href="/modules/mail-id"]')).toBeNull();
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          await page.focus('[role="tab"]:nth-child(2)');
          await page.keyboard.press('Enter');
          await page.waitForSelector('main a[href="/modules/system/agent"]', { timeout: 5000 }).catch(async error => {
            throw new Error(`${width}×${height} ${lang} ${mode} ${page.url()} ${await page.$eval('main', main => main.textContent)}`, { cause: error });
          });
          expect(new URL(page.url()).search).toBe('?tab=system');
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
      }
      // Old module links preserve the selected tab and open a full management page.
      await page.setViewport({ width: 1440, height: 900 });
      await page.goto(new URL('/apps/workbench-id?tab=settings', page.url()).href);
      await page.waitForFunction(() => location.pathname === "/modules/workbench-id" && location.search === "?tab=settings");
      await page.waitForSelector('main .app-management');
      expect(await page.$('.app-settings-overlay')).toBeNull();
      await page.waitForSelector('main input[name="compact"]');
      await page.click('main input[name="compact"]');
      const saved = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/modules/workbench-id/settings'));
      await page.click('main .app-management-content form button[type="submit"]');
      expect((await saved).ok()).toBe(true);
      await page.waitForFunction(() => [...document.querySelectorAll('main [role="status"]')].some(status => /已保存。|Saved\./.test(status.textContent ?? "")));
      await page.goto(new URL('/p/workbench/guide', page.url()).href);
      await page.waitForSelector('.shell-header .shell-page-settings', { timeout: 5000 });
      await page.click('.shell-header .shell-page-settings');
      await page.waitForSelector('.app-settings-overlay input[name="compact"]:checked');
    } finally { await browser.close(); }
  } finally { workbench.kill("SIGTERM"); await workbench.exited; }
}, 45_000);
