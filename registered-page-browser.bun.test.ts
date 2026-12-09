import { additiveInlineSlots } from "./extension-slots";
import { viewports } from "./browser-test.fixture";
import { expect, test } from "./registered-page-browser.fixture";

test("[WEB-032] [WEB-045] registered modules render in the shell, contain asset failures, and ignore a late source after navigation", async ({ page, workbenchOrigin }) => {
  await page.goto(`${workbenchOrigin}/p/workbench/guide`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[name="password"]', { state: "attached" });
  expect(await page.$(".chrona-app-surface")).toBeNull();
  await page.locator('input[name="password"]').fill("workbench-password");
  const failGuide = Promise.withResolvers<void>();
  const releaseMain = Promise.withResolvers<void>();
  await page.route(url => /\/(?:guide|main)\/source$/.test(url.pathname) && !url.searchParams.has("attempt"), async (route, request) => {
    if (new URL(request.url()).pathname.endsWith("/guide/source")) {
      await failGuide.promise;
      await route.fulfill({ status: 503, contentType: "text/plain" });
    } else {
      await releaseMain.promise;
      await route.continue();
    }
  });
  try {
    await page.click('form button[type="submit"]');
    await page.waitForSelector(".chrona-app-surface .page-skeleton", { state: "attached" });
    failGuide.resolve();
    await page.waitForSelector('.chrona-app-surface [role="alert"]', { state: "attached" });
    await page.click('.chrona-app-surface [role="alert"] button');
    await page.waitForFunction(() => document.querySelector(".chrona-app-surface")?.textContent?.includes("Shared React and Query context are active.")).catch(async error => {
      throw new Error(await page.$eval("main", main => main.textContent ?? ""), { cause: error });
    });
    expect(await page.$(".shell-nav")).not.toBeNull();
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
    await page.waitForSelector(".decision-card", { state: "attached" });
    const sourceLoaded = page.waitForResponse(response => new URL(response.url()).pathname.endsWith("/main/source"));
    releaseMain.resolve();
    await sourceLoaded;
    expect(await page.$(".chrona-app-surface")).toBeNull();
    await page.goto(`${workbenchOrigin}/p/workbench/missing`);
    await expect(page.locator("main [role=alert]")).toBeVisible();
    await expect(page.locator(".shell-nav")).toBeVisible();
    const apps = page.locator('main a[href="/apps"]');
    await expect(apps).toBeVisible();
    await apps.click();
    await expect(page).toHaveURL(`${workbenchOrigin}/apps`);
    await expect(page.locator('main .app-launch[href="/p/workbench/main"]')).toBeVisible();
  } finally {
    failGuide.resolve();
    releaseMain.resolve();
  }
});

test("[WEB-062] launcher text, search and pinned titles follow the selected language", async ({ page, workbenchOrigin }) => {
  await page.addInitScript(() => localStorage.setItem("chrona.web.language", "en"));
  await page.goto(`${workbenchOrigin}/apps`);
  await page.locator('input[name="password"]').fill("workbench-password");
  await page.click('form button[type="submit"]');
  const card = page.locator('.app-launch[href="/p/workbench/guide"]');
  const shortcut = page.locator(".shell-pinned a[href='/p/workbench/guide']");
  const search = page.getByRole("searchbox");
  await expect(card).toContainText("Browse the example project.");
  await card.locator("..").getByRole("button", { name: "Pin to navigation" }).click();
  await expect(shortcut).toHaveAccessibleName("Project guide");
  await search.fill("example project");
  await expect(card).toBeVisible();
  await page.getByRole("combobox", { name: "Language" }).click();
  await page.getByRole("option", { name: "简体中文" }).click();
  await expect(shortcut).toHaveAccessibleName("项目指南");
  await expect(card).toHaveCount(0);
  await search.fill("示例项目");
  await expect(card).toContainText("浏览示例项目。");
});

test.describe("registered Chat extension slots", () => {
  test.use({ workbenchState: "slots" });

  test("load active contributions and retain semantic tables and copy paths on asset failure", async ({ page, workbenchOrigin }) => {
    await page.goto(`${workbenchOrigin}/chat`, { waitUntil: "domcontentloaded" });
    await page.locator('input[name="password"]').fill("workbench-password");
    await page.click('form button[type="submit"]');
    await expect(page.locator('[data-contribution="table"]')).toContainText('"headers":["Name","Value"],"rows":[["Report","12"]],"alignments":["left","right"]');
    await expect(page.locator('[data-contribution="diagram"]')).toContainText("graph TD");
    await expect(page.locator('[data-contribution="tool-result"]')).toContainText("Tool body");
    await expect(page.getByText("Other tool fallback")).toBeVisible();
    for (const slot of additiveInlineSlots) {
      const region = page.locator(`[data-slot="${slot}"]`);
      const id = slot.slice(5);
      await expect(region.getByText("Built-in control")).toBeVisible();
      const inOrder = [new RegExp(`^mind/${id}:`), new RegExp(`^workbench/${id}:`)];
      if (slot === "chat.composer-footer") inOrder.unshift(/^mind\/actions:/);
      await expect(region.locator("output")).toHaveText(inOrder);
    }
    await expect(page.locator('[data-slot="chat.model-output-footer"] output').first()).toContainText('"runId":"run-1","outputId":"output-1","text":"Output body"');

    await page.getByRole("button", { name: "Preview report" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAccessibleName("Report preview");
    await expect(dialog.locator('[data-contribution="file-preview"]')).toContainText('{"providerId":"provider-1","baseDir":"/workspace","path":"report.txt","startLine":4,"endLine":6}');
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Open generic modal" }).click();
    await expect(dialog.locator('[data-contribution="generic-modal"]')).toContainText("Explicit modal");

    await page.route(url => /\/(table|file-preview)\/source$/.test(url.pathname), route => route.fulfill({ status: 503 }));
    const failure = (id: string) => page.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/${id}/source`) && response.status() === 503);
    const tableFailed = failure("table");
    await page.reload({ waitUntil: "domcontentloaded" });
    await tableFailed;
    await expect(page.locator(".markdown table thead th")).toHaveText(["Name", "Value"]);
    await expect(page.locator(".markdown table tbody strong")).toHaveText("Report");
    await expect(page.locator('[data-contribution="diagram"]')).toContainText("graph TD");
    const modalFailed = failure("file-preview");
    await page.getByRole("button", { name: "Preview report" }).click();
    await modalFailed;
    await expect(dialog.locator(".ui-module-modal-path")).toHaveText("report.txt");
    await expect(dialog.getByRole("button", { name: /copy path|复制路径/i })).toBeVisible();
  });
});

test("[WEB-037] browser invalidates the announced owner query domains through a live SSE stream", async ({ page, workbenchOrigin }) => {
  await page.goto(`${workbenchOrigin}/`, { waitUntil: "domcontentloaded" });
  await page.locator('input[name="password"]').fill("workbench-password");
  await page.click('form button[type="submit"]');
  await expect(page.locator(".today-page")).toBeVisible();
  const publish = async (scopes: string[]) => {
    const query = new URLSearchParams();
    for (const scope of scopes) query.append("invalidate", scope);
    const response = await page.request.post(`${workbenchOrigin}/__workbench/publish?${query}`, { data: { fixture: true } });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  await expect.poll(() => publish(["unknown-fixture-scope"])).toMatchObject({ result: { subscribers: 1 } });
  const reads: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (request.method() === "GET" && path.startsWith("/api/web/")) reads.push(path.slice("/api/web/".length));
  });
  const refresh = async (scope: string, expected: string[], unchanged: string[] = []) => {
    const from = reads.length;
    await publish([scope]);
    await expect.poll(() => reads.slice(from)).toEqual(expect.arrayContaining(expected));
    for (const path of unchanged) expect(reads.slice(from)).not.toContain(path);
  };
  await refresh("today", ["today-content"], ["runs", "modules"]);
  await refresh("runs", ["runs", "runtime"], ["today-content"]);
  await refresh("pages", ["pages"], ["recent-chat"]);
  await refresh("recent-chat", ["recent-chat"], ["modules"]);
  await refresh("modules", ["modules"], ["recent-chat"]);

  const visit = async (path: string) => {
    const loaded = page.waitForResponse(response => new URL(response.url()).pathname === "/api/web/bootstrap" && response.ok());
    await page.goto(`${workbenchOrigin}${path}`, { waitUntil: "domcontentloaded" });
    await loaded;
    await expect.poll(() => publish(["unknown-fixture-scope"])).toMatchObject({ result: { subscribers: 1 } });
  };
  const approvals = await page.request.get(`${workbenchOrigin}/api/web/approvals`);
  const [approval] = await approvals.json() as { id: string }[];
  expect(approval?.id).toBeTruthy();
  await visit(`/?approval=${encodeURIComponent(approval!.id)}`);
  await expect(page.locator(".decision-card")).toBeVisible();
  await refresh("approvals", ["approvals"], ["recent-chat"]);
  await visit("/settings/providers");
  await expect(page.getByRole("heading", { name: "Model providers", exact: true })).toBeVisible();
  await refresh("settings", ["providers"], ["recent-chat"]);
});

test("[WEB-041] [WEB-046] [WEB-048] [WEB-056] registered workbench geometry, navigation and settings across three viewports", async ({ page, workbenchOrigin }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${workbenchOrigin}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[name="password"]', { state: "attached" });
  await page.locator('input[name="password"]').fill("workbench-password");
  await page.click('form button[type="submit"]');
  await page.waitForSelector(".today-page", { state: "attached" });

  const geometryRoutes = [
    ["/", ".decision-card"],
    ["/apps", 'main .app-launch[href="/p/workbench/main"]'],
    ["/settings", ".system-settings"],
    ["/p/workbench/guide", ".chrona-app-surface .chrona-page-shell"],
    ["/p/workbench/main", ".chrona-app-surface .renderer-workspace"],
  ] as const;
  for (const { width, height } of viewports) {
    await page.setViewportSize({ width, height });
    for (const [route, content] of geometryRoutes) {
      await page.evaluate(href => {
        const a = document.createElement("a");
        a.href = href;
        document.body.append(a);
        a.click();
        a.remove();
      }, route);
      await page.waitForURL(new URL(route, workbenchOrigin).href);
      await page.locator(content).first().waitFor({ state: "visible" });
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
  await page.route(url => url.pathname === '/api/web/events', route => route.fulfill({ status: 204 }));
  for (const { width, height } of viewports) {
    for (const lang of ['zh-CN', 'en']) for (const mode of ['light', 'dark']) {
      await page.setViewportSize({ width, height });
      await page.evaluate(([locale, theme]) => {
        localStorage.setItem('chrona.web.language', locale);
        localStorage.setItem('chrona.theme', theme);
      }, [lang, mode]);
      await page.goto(new URL('/apps', page.url()).href, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('main .app-launch[href="/p/workbench/main"]', { state: "attached" });
      await page.waitForSelector('main a[href="/modules/mail-id"]', { state: "attached" });
      await page.waitForFunction(([locale, theme]) => document.documentElement.lang === locale && document.documentElement.dataset.theme === theme, [lang, mode]);
      const titles = await page.$$eval('main section h3', nodes => nodes.map(node => node.textContent));
      expect(titles).toContain(lang === 'en' ? 'App pages' : '应用页面');
      expect(titles).toContain(lang === 'en' ? 'Installed apps' : '已安装应用');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const pin = '.apps-catalog-card:has(a[href="/p/workbench/main"]) .apps-pin-toggle';
      await page.click(pin);
      await page.waitForSelector(`${pin}[aria-pressed="true"]`, { state: "attached" });
      if (width >= 768) await page.waitForSelector('.shell-pinned a[href="/p/workbench/main"]', { state: "attached" });
      expect(new URL(page.url()).pathname).toBe('/apps');
      await page.click(pin);
      await page.waitForSelector(`${pin}[aria-pressed="false"]`, { state: "attached" });
      if (width >= 768) {
        await page.waitForSelector('.shell-pinned a[href="/p/workbench/main"]', { state: "hidden" });
        await page.click('.shell-nav a[href="/activity"]');
      } else {
        await page.$$eval('.shell-header button', (buttons, label) => buttons.find(button => button.textContent?.trim() === label)!.click(), lang === 'en' ? 'More' : '更多');
        await page.click('.shell-menu a[href="/activity"]');
      }
      await page.waitForSelector('[role="tabpanel"] .ui-bounded-footer', { state: "attached", timeout: 5000 }).catch(async error => {
        throw new Error(`${width}×${height} ${lang} ${mode} ${page.url()} ${await page.$eval('main', main => main.textContent)}`, { cause: error });
      });
      expect(await page.$('main a[href="/modules/mail-id"]')).toBeNull();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.focus('[role="tab"]:nth-child(2)');
      await page.keyboard.press('Enter');
      await page.waitForSelector('main a[href="/modules/system/agent"]', { state: "attached", timeout: 5000 }).catch(async error => {
        throw new Error(`${width}×${height} ${lang} ${mode} ${page.url()} ${await page.$eval('main', main => main.textContent)}`, { cause: error });
      });
      expect(new URL(page.url()).search).toBe('?tab=system');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  }
  // Old module links preserve the selected tab and open a full management page.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(new URL('/apps/workbench-id?tab=settings', page.url()).href);
  await page.waitForFunction(() => location.pathname === "/modules/workbench-id" && location.search === "?tab=settings");
  await page.waitForSelector('main .app-management', { state: "attached" });
  expect(await page.$('.app-settings-overlay')).toBeNull();
  await page.waitForSelector('main input[name="compact"]', { state: "attached" });
  await page.click('main input[name="compact"]');
  const saved = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/modules/workbench-id/settings'));
  await page.click('main .app-management-content form button[type="submit"]');
  expect((await saved).ok()).toBe(true);
  await page.waitForFunction(() => [...document.querySelectorAll('main [role="status"]')].some(status => /已保存。|Saved\./.test(status.textContent ?? "")));
  await page.goto(new URL('/p/workbench/guide', page.url()).href);
  await page.waitForSelector('.shell-header .shell-page-settings', { state: "attached", timeout: 5000 });
  await page.click('.shell-header .shell-page-settings');
  const sheet = page.locator(".app-settings-overlay");
  const compact = sheet.locator('input[name="compact"]');
  await expect(compact).toBeChecked();
  await compact.uncheck();
  await page.route("**/api/web/modules/workbench-id/settings", route => route.request().method() === "POST"
    ? route.fulfill({ status: 503, json: { code: "unavailable", message: "Fixture settings unavailable" } })
    : route.continue());
  await sheet.locator('form button[type="submit"]').click();
  await expect(sheet.getByText("Fixture settings unavailable", { exact: true })).toBeVisible();
  await expect(compact).not.toBeChecked();
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  const discard = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
  await discard.getByRole("button", { name: "Keep editing" }).click();
  await expect(compact).not.toBeChecked();
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await discard.getByRole("button", { name: "Discard and leave" }).click();
  await expect(sheet).toHaveCount(0);
  await page.click('.shell-header .shell-page-settings');
  await expect(compact).toBeChecked();
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  const unsupported = page.waitForResponse(response => new URL(response.url()).pathname === "/api/web/modules/mind-id/settings");
  await page.goto(`${workbenchOrigin}/p/mind/main`);
  expect(await (await unsupported).json()).toMatchObject({ supported: false, credentials: [] });
  await expect(page.locator(".chrona-app-surface")).toBeVisible();
  await expect(page.locator(".shell-page-settings")).toHaveCount(0);
  for (const [legacy, current] of [
    ["/today?fixture=1#marker", "/?fixture=1#marker"],
    ["/apps/system?fixture=1", "/modules?fixture=1"],
    ["/chat/new?fixture=1", "/chat?fixture=1&new=1"],
    ["/conversations?conversation=sample", "/chat?conversation=sample"],
  ]) {
    await page.goto(`${workbenchOrigin}${legacy}`);
    await expect(page).toHaveURL(`${workbenchOrigin}${current}`);
  }
  await page.goto(`${workbenchOrigin}/apps`);
  await page.locator('main .app-launch[href="/p/workbench/guide"]').click();
  await expect(page).toHaveURL(`${workbenchOrigin}/p/workbench/guide`);
  await page.click('.shell-header .shell-page-settings');
  await expect(compact).toBeChecked();
  await compact.uncheck();
  await page.evaluate(() => history.back());
  await discard.getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(`${workbenchOrigin}/p/workbench/guide`);
  await expect(compact).not.toBeChecked();
  await page.evaluate(() => history.back());
  await discard.getByRole("button", { name: "Discard and leave" }).click();
  await expect(page).toHaveURL(`${workbenchOrigin}/apps`);
  await page.evaluate(() => history.forward());
  await expect(page).toHaveURL(`${workbenchOrigin}/p/workbench/guide`);
});
