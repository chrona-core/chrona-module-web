import { additiveInlineSlots } from "./extension-slots";
import { viewports } from "./browser-test.fixture";
import { expect, test } from "./registered-page-browser.fixture";

test("[WEB-075] [WEB-074] app status separates process and failed capabilities across locales and viewports", async ({ page, workbenchOrigin }, info) => {
  const at = "2026-12-16T11:57:49Z";
  const failure = { tool: "settings", code: "forbidden", at, activationId: null, hash: "chat-version" };
  const health = { observedAt: at, runtime: { state: "running" }, lifecycle: "testing", recentCallFailures: [failure] };
  await page.route("**/api/web/modules", route => route.fulfill({ json: [
    { id: "chat-id", name: "chat", status: "active", activeHash: "chat-version", health },
    { id: "files-id", name: "files", status: "active", activeHash: "files-version", health: { runtime: { state: "idle" } } },
  ] }));
  let requested = false;
  await page.route("**/api/web/modules/chat-id/register", route => {
    expect(route.request().postDataJSON()).toEqual({ hash: "chat-version" });
    requested = true;
    return route.fulfill({ json: { requested } });
  });
  await page.route("**/api/web/modules/chat-id/diagnostics", route => route.fulfill({ json: [{ ...health, configuredStatus: "active",
    registration: { state: requested ? "ready" : "failed", at, attempts: 1 },
    incidents: [], evolution: [], activeHash: "chat-version" }] }));
  await page.goto(workbenchOrigin + "/apps");
  await page.locator('input[name="password"]').fill("workbench-password");
  await page.click('form button[type="submit"]');
  await page.locator('main a[href="/apps?tab=status"]').click();
  await expect(page.getByRole("heading", { name: "App status" })).toBeVisible();
  const url = page.url();
  for (const viewport of viewports) for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) {
    await page.setViewportSize(viewport);
    await page.evaluate(([lang, mode]) => {
      localStorage.setItem("chrona.web.language", lang);
      localStorage.setItem("chrona.theme", mode);
    }, [language, theme]);
    await page.goto(url);
    const zh = language === "zh-CN";
    const row = page.locator('main .ui-item-main[href*="chat-id"]');
    await expect(row).toContainText(zh ? "运行中" : "Running");
    await expect(row).toContainText(zh ? "测试中" : "Testing");
    await expect(row).toContainText(zh ? "调用被拒绝" : "Call refused");
    await expect(page.locator("main")).toContainText(zh ? "正常休眠" : "Idle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`status-${viewport.width}-${language}-${theme}.png`) });
  }
  await page.getByRole("searchbox").fill("chat");
  await expect(page.locator("main .ui-item-main")).toHaveCount(1);
  await page.locator('main .ui-item-main[href*="chat-id"]').click();
  await expect(page.getByRole("heading", { name: "运行时间线" })).toBeVisible();
  await expect(page.locator("main")).toContainText("调用被拒绝");
  await expect(page.locator("main")).toContainText("登记失败");
  await page.getByRole("button", { name: "重新登记" }).click();
  await expect(page.locator("main")).toContainText("已登记");
  expect(requested).toBe(true);
});

test("[WEB-074] failed reads show shell recovery before an automatic retry succeeds", async ({ page, workbenchOrigin }) => {
  const release = Promise.withResolvers<void>();
  let calls = 0;
  await page.route("**/api/web/call", async route => {
    if (route.request().postDataJSON().target !== "workbench.list") return route.continue();
    if (++calls === 1) return route.fulfill({ status: 503, json: { code: "unavailable", message: "temporarily unavailable" } });
    await release.promise;
    await route.continue();
  });
  await page.goto(workbenchOrigin + "/p/workbench/guide");
  await page.locator('input[name="password"]').fill("workbench-password");
  await page.click('form button[type="submit"]');
  try {
    await expect(page.getByRole("link", { name: "View diagnostics" })).toBeVisible();
    await expect(page.locator(".module-recovery")).toContainText("list");
    await expect.poll(() => calls).toBe(2);
    await expect(page.locator(".module-recovery")).toContainText("Reconnecting");
  } finally { release.resolve(); }
  await expect(page.getByText("Shared React and Query context are active.")).toBeVisible();
  await expect(page.locator(".module-recovery")).toHaveCount(0);
});

test("[WEB-075] maintenance survives a failed SSE reconnect and keeps the draft", async ({ page, workbenchOrigin }) => {
  let connects = 0;
  const release = Promise.withResolvers<void>();
  await page.route("**/api/web/events", async route => {
    if (++connects === 1) return route.fulfill({ contentType: "text/event-stream", body: "retry: 50\nevent: chrona-maintenance\ndata: {}\n\n" });
    if (connects === 2) return route.fulfill({ status: 503 });
    await release.promise;
    await route.continue();
  });
  try {
    await page.goto(workbenchOrigin + "/p/workbench/preferences");
    await page.locator('input[name="password"]').fill("workbench-password");
    await page.click('form button[type="submit"]');
    await page.locator("#wb-name").fill("Unpublished draft");
    await expect.poll(() => connects, { timeout: 10000 }).toBeGreaterThanOrEqual(3);
    await expect(page.getByText(/Kernel update in progress/)).toBeVisible();
    await expect(page.locator("#wb-name")).toHaveValue("Unpublished draft");
  } finally { release.resolve(); }
  await expect(page.getByText(/Kernel update in progress/)).toHaveCount(0);
  await expect(page.locator("#wb-name")).toHaveValue("Unpublished draft");
});

test("[WEB-074] a registration change keeps unsaved edits until the owner discards them", async ({ page, workbenchOrigin }) => {
  await page.goto(workbenchOrigin + "/p/workbench/preferences");
  await page.locator('input[name="password"]').fill("workbench-password");
  await page.click('form button[type="submit"]');
  await page.locator("#wb-name").fill("Unpublished draft");
  await page.route("**/api/web/pages", route => route.fulfill({ json: [] }));
  const publish = async () => (await page.request.post(workbenchOrigin + "/__workbench/publish?invalidate=pages", { data: {} })).json();
  await expect.poll(publish).toMatchObject({ result: { subscribers: 1 } });
  await expect(page.locator(".module-recovery")).toContainText("Save your changes");
  await expect(page.locator("#wb-name")).toHaveValue("Unpublished draft");
  await expect(page.getByRole("button", { name: "Reconnect" })).toBeDisabled();
  await page.locator('.ui-sticky-form-bar button[type="button"]').click();
  await expect(page.locator("#wb-name")).toHaveCount(0);
  await page.unroute("**/api/web/pages");
  await expect(page.locator("#wb-name")).toBeVisible();
});

test("[WEB-074] persistent settings failure stops automatic retries and leaves manual recovery available", async ({ page, workbenchOrigin }) => {
  await page.clock.install();
  let reads = 0;
  await page.route("**/api/web/modules/workbench-id/settings", route => {
    reads++;
    return route.fulfill({ status: 503, json: { code: "unavailable", message: "settings refused" } });
  });
  await page.goto(workbenchOrigin + "/p/workbench/guide");
  await page.locator('input[name="password"]').fill("workbench-password");
  await page.click('form button[type="submit"]');
  const notice = page.locator(".module-recovery");
  await expect(notice).toContainText("Settings");
  for (const [index, ms] of [2100, 5100, 10100].entries()) {
    await page.clock.fastForward(ms);
    await expect.poll(() => reads).toBe(index + 2);
    await expect(notice).toContainText("Settings");
  }
  await page.clock.fastForward(30000);
  await expect(notice).not.toContainText("automatically");
  expect(reads).toBe(4);
  await page.unroute("**/api/web/modules/workbench-id/settings");
  await notice.getByRole("button", { name: "Reconnect" }).click();
  await expect(notice).toHaveCount(0);
});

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

test("[WEB-071] [WEB-062] launcher text, search and pinned titles follow the selected language", async ({ page, workbenchOrigin }) => {
  await page.addInitScript(() => localStorage.setItem("chrona.web.language", "en"));
  await page.goto(`${workbenchOrigin}/apps`);
  await page.locator('input[name="password"]').fill("workbench-password");
  await page.click('form button[type="submit"]');
  const card = page.locator('.app-launch[href="/p/workbench/guide"]');
  const shortcut = page.locator(".shell-pinned a[href='/p/workbench/guide']");
  const search = page.getByRole("searchbox");
  await expect(card).toContainText("Browse the example project.");
  const installed = page.locator('.ui-item-row:has(a[href="/modules/workbench-id"])');
  await expect(installed.locator('.ui-item-title')).toHaveText('Work queue');
  await expect(installed.locator('a[href="/p/workbench/main"]')).toBeVisible();
  await expect(page.locator('.ui-item-row:has(a[href="/modules/mail-id"]) a[href^="/p/"]')).toHaveCount(0);
  await search.fill('workbench-id');
  await expect(card).toBeVisible();
  await expect(installed).toBeVisible();
  await search.clear();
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
  await page.goto(workbenchOrigin + '/settings');
  const row = page.locator('.settings-columns a[href="/modules/workbench-id?tab=settings"]');
  await expect(row.locator('.ui-item-title')).toHaveText('Work queue');
  await page.getByRole('searchbox').fill('workbench-id');
  await expect(row).toBeVisible();
  await expect(page.locator('.settings-columns a[href="/modules/mail-id?tab=settings"]')).toHaveCount(0);
});

test.describe("registered apps tabs", () => {
  test.use({ workbenchState: "apps-tabs" });

  test("[WEB-064] apps tabs use active registry metadata and preserve page hosting and browser history", async ({ page, workbenchOrigin }, testInfo) => {
    await page.goto(`${workbenchOrigin}/apps`);
    await page.locator('input[name="password"]').fill("workbench-password");
    const bootstrap = page.waitForResponse(response => response.url().endsWith("/api/web/bootstrap") && response.ok());
    await page.click('form button[type="submit"]');
    const { pages: initialPages } = await (await bootstrap).json();
    const { revision } = initialPages.find((item: { module: string; id: string }) => item.module === "workbench" && item.id === "browse");
    const metadata = {
      module: "workbench", id: "browse", match: { slot: "apps.tab" }, title: "Workbench browser",
      localizations: { en: { description: "Browse fixture content." }, "zh-CN": { title: "工作台浏览", description: "浏览测试内容。" } },
      icon: "folder-open", revision: expect.any(String),
    };
    expect(initialPages).toContainEqual(expect.objectContaining(metadata));
    expect(await (await page.request.get(`${workbenchOrigin}/api/web/pages`)).json()).toContainEqual(expect.objectContaining({ ...metadata, revision }));

    const tabs = page.getByRole("tablist", { name: "Apps" });
    const myApps = tabs.getByRole("tab", { name: "My apps" });
    const mind = tabs.getByRole("tab", { name: "Mind resources" });
    const browse = tabs.getByRole("tab", { name: "Workbench browser" });
    const panel = page.getByRole("tabpanel").and(page.locator(":not([inert])"));
    const props = panel.locator("[data-tab-props]");
    await expect(tabs.getByRole("tab")).toHaveText(["My apps", "Mind resources", "Workbench browser", "Reports"]);
    await expect(myApps).toHaveAttribute("aria-selected", "true");
    await expect(panel).toHaveAccessibleName("My apps");
    await expect(panel.getByRole("searchbox")).toBeVisible();
    await expect(panel.getByRole("combobox")).toBeVisible();
    await expect(panel.locator('.app-launch[href="/p/workbench/guide"]')).toBeVisible();
    await expect(panel.locator('.app-launch[href="/p/workbench/browse"], .app-launch[href="/p/workbench/reports"], .app-launch[href="/p/mind/index"]')).toHaveCount(0);
    await expect(browse.locator(".lucide-folder-open")).toHaveCount(1);
    await expect(browse).toHaveAttribute("title", "Browse fixture content.");

    await myApps.focus();
    await page.keyboard.press("ArrowRight");
    await expect(mind).toBeFocused();
    await expect(page).toHaveURL(`${workbenchOrigin}/apps`);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${workbenchOrigin}/apps?tab=mind/index`);
    await expect(panel).toHaveAccessibleName("Mind resources");
    await expect(page.getByRole("searchbox")).toHaveCount(0);
    await expect(props).toHaveText('{"marker":"index","embedded":true}');
    const toolCall = page.waitForRequest(request => request.url().endsWith("/api/web/call") && request.postDataJSON()?.target === "workbench.list");
    await browse.click();
    expect((await toolCall).postDataJSON()).toMatchObject({ page: { module: "workbench", id: "browse", revision } });
    await expect(page).toHaveURL(`${workbenchOrigin}/apps?tab=workbench/browse`);
    await expect(panel).toHaveAccessibleName("Workbench browser");
    await expect(panel.getByText("Shared React and Query context are active.")).toBeVisible();
    await expect(page.locator(".web-shell-app")).toHaveAttribute("data-layout", "document");
    await expect(props).toHaveText('{"marker":"browse","embedded":true}');
    await expect(props).toHaveCSS("border-left-width", "3px");
    await panel.getByRole("button", { name: "Open tab modal" }).click();
    await expect(page.getByRole("dialog", { name: "Tab modal" })).toContainText("Modal contents");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    await page.goBack();
    await expect(panel).toHaveAccessibleName("Mind resources");
    await page.goBack();
    await expect(panel).toHaveAccessibleName("My apps");
    await page.goForward();
    await expect(panel).toHaveAccessibleName("Mind resources");
    await page.goForward();
    await expect(panel).toHaveAccessibleName("Workbench browser");
    await page.reload();
    await expect(props).toHaveText('{"marker":"browse","embedded":true}');
    await page.goto(`${workbenchOrigin}/apps?tab=workbench%2Freports`);
    await expect(panel).toHaveAccessibleName("Reports");
    await expect(props).toHaveText('{"marker":"reports","embedded":true}');

    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await expect(tabs.getByRole("tab", { name: "Reports" })).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`apps-tabs-${viewport.width}.png`) });
    }
    await page.getByRole('button', { name: 'Navigation and account' }).click();
    await page.getByRole('menuitem', { name: 'Language · Theme' }).click();
    await page.getByRole("button", { name: "Theme", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
    await page.getByRole("combobox", { name: "Language" }).click();
    await page.getByRole("option", { name: "简体中文" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole('button',{name:'关闭',exact:true}).click();
    await expect(page.getByRole("tab", { name: "报告" })).toHaveAttribute("title", "浏览测试内容。");
    await expect(panel).toHaveAccessibleName("报告");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("apps-tabs-390-zh-dark.png") });

    await page.goto(`${workbenchOrigin}/p/workbench/browse`);
    await expect(page.locator("[data-tab-props]")).toHaveText('{"marker":"browse","embedded":false}');
    await expect(page.locator(".web-shell-app")).toHaveAttribute("data-layout", "workspace");
    await expect(page.getByRole("tablist")).toHaveCount(0);
    await page.goto(`${workbenchOrigin}/apps?tab=workbench/missing`);
    await expect(panel).toHaveAccessibleName("我的应用");
    await expect(page).toHaveURL(`${workbenchOrigin}/apps?tab=workbench/missing`);

    await page.getByRole("tab", { name: "工作台浏览" }).click();
    await expect(panel).toHaveAccessibleName("工作台浏览");
    const setStatus = (id: string, action: "disable" | "enable") => page.request.post(`${workbenchOrigin}/api/web/modules/${id}/${action}`, { data: {} });
    expect((await setStatus("workbench-id", "disable")).ok()).toBe(true);
    await expect(panel).toHaveAccessibleName("我的应用");
    await expect(page.getByRole("tab")).toHaveText(["我的应用", "记忆资源"]);
    expect((await setStatus("mind-id", "disable")).ok()).toBe(true);
    await expect(page.getByRole("tablist")).toHaveCount(0);
    await expect(page.locator(".chrona-page-header").getByRole("searchbox")).toBeVisible();
    await expect(page.locator('.app-launch[href="/p/chat/main"]')).toBeVisible();
    await expect(page).toHaveURL(`${workbenchOrigin}/apps?tab=workbench/browse`);
    expect((await setStatus("workbench-id", "enable")).ok()).toBe(true);
    await expect(panel).toHaveAccessibleName("工作台浏览");
    await expect(props).toHaveText('{"marker":"browse","embedded":true}');

    await page.goto(`${workbenchOrigin}/apps/workbench-id?tab=settings`);
    await expect(page).toHaveURL(`${workbenchOrigin}/modules/workbench-id?tab=settings`);
    await expect(page.locator('main').getByRole('checkbox')).toBeVisible();
    await page.locator('.app-management-tabs a[href$="tab=activity"]').click();
    await expect(page.locator('.app-management-tabs a[aria-current=page][href$="tab=activity"]')).toBeInViewport({ratio:1});
  });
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

test('[WEB-055] provider directory distinguishes loading, failure, retry and an empty directory', async ({ page, workbenchOrigin }) => {
  await page.addInitScript(() => localStorage.setItem('chrona.web.language', 'en'));
  await page.goto(workbenchOrigin);
  await page.locator('input[name=password]').fill('workbench-password');
  await page.locator('form button[type=submit]').click();
  await expect(page.locator('.today-page')).toBeVisible();
  const release = Promise.withResolvers<void>();
  let unavailable = true;
  await page.route('**/api/web/providers', async route => {
    await release.promise;
    if (unavailable) return route.fulfill({ status: 503, json: { message: 'Directory unavailable' } });
    return route.fulfill({ json: { hosts: [], preferred: null } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const empty = page.getByText('No model providers installed');
  try {
    await page.goto(workbenchOrigin + '/settings/providers');
    await expect(page.getByText('Loading…', { exact: true }).first()).toBeVisible();
    await expect(empty).toHaveCount(0);
  } finally { release.resolve(); }
  await expect(page.getByRole('alert').filter({ hasText: 'Directory unavailable' })).toBeVisible();
  await expect(empty).toHaveCount(0);
  unavailable = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(empty).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open setup' })).toHaveAttribute('href', '/onboarding');
  await expect(page.getByText(/Directory unavailable/)).toHaveCount(0);
});

test('[WEB-056] [WEB-071] login, Today, settings and detail pages fit each language and theme', async ({ page, workbenchOrigin }, info) => {
  const fit = async (label: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label).toBe(true);
    await page.screenshot({ path: info.outputPath(label + '.png') });
  };
  await page.goto(workbenchOrigin);
  for (const signedIn of [false, true]) {
    if (signedIn) {
      await page.locator('input[name=password]').fill('workbench-password');
      await page.locator('form button[type=submit]').click();
      await expect(page.locator('.today-page')).toBeVisible();
    }
    for (const viewport of viewports) for (const lang of ['en', 'zh-CN']) for (const theme of ['light', 'dark']) {
      await page.setViewportSize(viewport);
      await page.evaluate(([language, mode]) => {
        localStorage.setItem('chrona.web.language', language);
        localStorage.setItem('chrona.theme', mode);
      }, [lang, theme]);
      await page.goto(workbenchOrigin);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const suffix = '-' + viewport.width + '-' + lang + '-' + theme;
      if (!signedIn) {
        await expect(page.locator('form button[type=submit]')).toBeInViewport();
        await fit('login' + suffix);
        continue;
      }
      await expect(page.locator('.decision-card').first()).toBeVisible();
      await fit('today' + suffix);
      for (const [route, selector] of [
        ['/settings', '.settings-columns a[href="/modules/workbench-id?tab=settings"]'],
        ['/modules/workbench-id', '.app-management-overview'],
        ['/modules/system/agent', '.app-management-tabs a[aria-current=page]'],
      ] as const) {
        await page.goto(workbenchOrigin + route);
        await expect(page.locator(selector).first()).toBeVisible();
        if (route === '/modules/system/agent') await expect(page.locator('.app-management-content')).toContainText(lang === 'en' ? 'Agent providers and managed runs.' : 'Agent Providers 与受治理的执行。');
        await fit(route.slice(1).replaceAll('/', '-') + suffix);
      }
    }
  }
});

test("[WEB-041] [WEB-046] [WEB-048] [WEB-056] registered workbench geometry, navigation and settings across three viewports", async ({ page, workbenchOrigin }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${workbenchOrigin}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[name="password"]', { state: "visible" });
  await page.screenshot({ path: info.outputPath('login.png') });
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
      if (route === '/settings') {
        await page.locator('.settings-columns a[href="/modules/workbench-id?tab=settings"]').waitFor();
        const stacked = await page.locator('.settings-columns').evaluate(el => el.children[1]!.getBoundingClientRect().top > el.children[0]!.getBoundingClientRect().top + 10);
        if (width !== 1024) expect(stacked).toBe(width < 768);
      }
      if (!route.startsWith('/p/')) await page.screenshot({ path: info.outputPath((route.slice(1) || 'today') + '-' + width + '.png') });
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
      await expect(page.getByRole('combobox', { name: lang === 'en' ? 'Category' : '模块类别' })).toBeVisible();
      const name = page.locator('.apps-installed a[href="/modules/workbench-id"] .ui-item-title');
      await expect(name).toHaveText('Work queue');
      expect(await name.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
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
        await page.getByRole('button', { name: lang === 'en' ? 'Navigation and account' : '导航与账户', exact: true }).click();
        await page.click('.shell-menu a[href="/activity"]');
      }
      await page.waitForSelector('[role="tabpanel"] .ui-bounded-footer', { state: "attached", timeout: 5000 }).catch(async error => {
        throw new Error(`${width}×${height} ${lang} ${mode} ${page.url()} ${await page.$eval('main', main => main.textContent)}`, { cause: error });
      });
      expect(await page.$('main a[href="/modules/mail-id"]')).toBeNull();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (width === 1440 && lang === 'zh-CN' && mode === 'light') await page.screenshot({ path: info.outputPath('activity.png') });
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
  await page.locator('main').getByRole('checkbox', { name: 'Compact workbench' }).check();
  const saved = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/modules/workbench-id/settings'));
  await page.click('main .app-management-content form button[type="submit"]');
  expect((await saved).ok()).toBe(true);
  await page.waitForFunction(() => [...document.querySelectorAll('main [role="status"]')].some(status => /已保存。|Saved\./.test(status.textContent ?? "")));
  await page.goto(new URL('/p/workbench/guide', page.url()).href);
  await page.waitForSelector('.shell-header .shell-page-settings', { state: "attached", timeout: 5000 });
  await page.click('.shell-header .shell-page-settings');
  const sheet = page.locator(".app-settings-overlay");
  const compact = sheet.getByRole('checkbox', {name: 'Compact workbench'});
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
