import assert from "node:assert/strict";
import { test, viewports } from "./browser-test.fixture";
import type { ProviderDashboardView, ProviderDriverCard } from "./provider-dashboard-types";
import { webAssets } from "./web-assets";

const makeDriver = (id: string, name: string, state: ProviderDriverCard["statusState"], moduleName = "remote"): ProviderDriverCard => ({
  id, name, driver: "pi", driverLabel: "Pi", moduleId: `${moduleName}-id`, moduleName,
  registered: state !== "missing_credentials", available: state === "online", statusState: state,
  capabilities: { conversation: state !== "missing_credentials", completion: true, images: true, resume: true },
  defaultModel: "fixture/model", models: state === "online" ? [{ id: "fixture/model", label: "Fixture Model", effort: { options: ["low", "high"], default: "high" } }] : [],
});
test("Provider Dashboard preserves responsive navigation, defaults and guarded settings", async ({ page }, info) => {
  let preferred: string | null = null;
  let profile = "/work/profile";
  const writes: unknown[] = [];
  const dashboard: ProviderDashboardView = { preferred, chatModule: { id: "chat-id", name: "chat" }, remoteModule: { id: "remote-id", name: "remote" }, items: [], hosts: [
    { key: "local:local", locality: "local", hostId: "local", hostName: "本机", hostname: "fixture-local", platform: "linux", directoryPolicy: { mode: "unrestricted", allowedRoots: [] }, drivers: [makeDriver("pi", "Pi", "online", "pi")] },
    ...([['gpu', 'GPU Box', 'online'], ['offline', 'Offline Box', 'offline'], ['staging', 'Staging', 'missing_credentials'], ['disabled', 'Disabled Box', 'disabled']] as const).map(([hostId, hostName, state]) => ({
      key: `remote:${hostId}`, locality: "remote" as const, hostId, hostName, endpoint: `http://${hostId}.fixture.test:7822`,
      ...(state === 'online' ? { directoryPolicy: { mode: "restricted" as const, allowedRoots: ["/srv/projects"] } } : {}),
      manageModule: { id: "remote-id", name: "remote" }, drivers: [makeDriver(`remote-${hostId}-pi`, `${hostName} · Pi`, state)],
    })),
  ] };
  const gpu = dashboard.hosts[1]!.drivers[0]!;
  dashboard.items.push({ id: gpu.id, name: gpu.name, moduleId: gpu.moduleId, hash: 'current', available: true });
  gpu.modelsPending = true;
  const models = gpu.models;
  gpu.models = [];
  const serveAssets = webAssets(import.meta.dir);
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/api/web/bootstrap") return Response.json({ authenticated: true, authStatus: { authenticated: true, passwordSet: true }, pages: [], modules: [] });
    if (path === "/api/web/events") return new Response(": connected\n\n", { headers: { "content-type": "text/event-stream" } });
    if (path === "/api/web/pages") return Response.json([{ module: "chat", moduleId: "chat-id", id: "main", title: "Chat" }]);
    if (path === "/api/web/provider-models") {
      const args = new URL(request.url).searchParams;
      assert.equal(args.get('id'), gpu.id);
      assert.equal(args.get('hash'), 'current');
      return Response.json({ models, defaultModel: 'fixture/model' });
    }
    if (path === "/api/web/providers") {
      return Response.json({ ...dashboard, preferred }, { headers: { "x-fixture-profile": profile } });
    }
    if (path === "/api/web/modules/chat-id/settings" && request.method === "POST") {
      const body = await request.json(); writes.push(body); preferred = body.values.defaultProvider || null;
      return Response.json({ supported: true, credentials: [], view: { version: 1, sections: [], values: { defaultProvider: preferred ?? "" } } });
    }
    if (path === "/api/web/modules/pi-id/settings" || path === "/api/web/modules/remote-id/settings") {
      if (request.method === "POST") profile = (await request.json()).values.profile;
      return Response.json({ supported: true, credentials: [], view: {
        version: 1, sections: [{ id: "fixture", title: "Driver configuration", fields: [{ key: "profile", kind: "string", label: "Profile directory" }] }], values: { profile },
      } });
    }
    if (path.startsWith("/api/")) return Response.json({ message: `Unexpected fixture request ${path}` }, { status: 404 });
    return serveAssets(request);
  } });
  try {
    page.setDefaultTimeout(7000);
    const pageErrors: string[] = [];
    page.on("pageerror", error => pageErrors.push(String(error)));
    const fit = async (label: string) => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label);
    const path = new URL("/settings/providers", server.url).href;
    const clickText = (selector: string, text: string) => page.$$eval(selector, (nodes, label) => {
      const match = nodes.find(node => node.textContent?.trim() === label) as HTMLElement | undefined;
      if (!match) throw Error(`Missing button ${label}`);
      match.click();
    }, text);
    for (const { width, height } of viewports) {
      for (const locale of ["zh-CN", "en"]) for (const theme of ["light", "dark"]) {
        await page.setViewportSize({ width, height });
        await page.goto(new URL("/settings", server.url).href);
        await page.evaluate(([lang, mode]) => { localStorage.setItem("chrona.web.language", lang); localStorage.setItem("chrona.theme", mode); }, [locale, theme]);
        await page.reload();
        const navigation = width < 768 ? ".shell-mobile" : ".shell-nav";
        const modelsLink = `${navigation} a[href="/settings/providers"]`;
        const settingsLink = `${navigation} a[href="/settings"]`;
        await page.waitForSelector(modelsLink, { state: "visible" });
        assert.equal(await page.$eval(modelsLink, link => link.getAttribute("aria-label")), locale === "en" ? "Models" : "模型");
        assert.equal(await page.$eval(settingsLink, link => link.getAttribute("aria-current")), "page");
        await page.click(modelsLink);
        await page.waitForSelector('[data-provider="remote-staging-pi"]', { state: "attached" });
        if (locale === 'zh-CN' && theme === 'light' && width === 1440) await page.screenshot({ path: info.outputPath('providers.png') });
        assert.equal(page.url(), path);
        assert.equal(await page.$eval(modelsLink, link => link.getAttribute("aria-current")), "page");
        assert.equal(await page.$eval(settingsLink, link => link.getAttribute("aria-current")), null);
        await page.waitForFunction(([lang, mode]) => document.documentElement.lang === lang && document.documentElement.dataset.theme === mode, [locale, theme]).catch(error => { throw new Error(`Locale/theme failed at ${width}×${height} ${locale} ${theme}`, { cause: error }); });
        const expected = locale === "en" ? ["This machine", "Online", "Offline", "Missing credentials", "Disabled", "Restricted directories (1 roots)", "Unrestricted directories"] : ["本机", "在线", "离线", "缺少凭据", "已停用", "目录受限（1 个根目录）", "全盘可访问"];
        const text = await page.$eval("main", main => main.textContent ?? "");
        for (const label of expected) assert(text.includes(label), label);
        await fit(`${width}×${height} ${locale} ${theme}`);
        await page.focus('[data-provider="remote-gpu-pi"] .ui-disclosure');
        await page.keyboard.press("Enter");
        await page.waitForSelector('[data-provider="remote-gpu-pi"] .provider-models-disclosure:has(.ui-disclosure[aria-expanded=true])', { state: "attached" });
        const detail = await page.$eval('[data-provider="remote-gpu-pi"] .provider-models-disclosure:has(.ui-disclosure[aria-expanded=true])', element => element.textContent ?? "");
        assert(detail.includes("Fixture Model") && detail.includes("fixture/model") && detail.includes("high"));
        assert(detail.includes(locale === "en" ? "Thinking effort" : "思考强度"));
        await fit("expanded model list");
        await clickText('[data-provider="pi"] button', locale === "en" ? "Configure" : "配置");
        await page.waitForSelector('[role="dialog"] input[name="profile"]', { state: "attached" });
        assert.equal(page.url(), path);
        assert.equal(await page.$("iframe"), null);
        await fit("settings sheet");
        await page.click(`[role="dialog"] button[aria-label="${locale === "en" ? "Close" : "关闭"}"]`);
        await page.waitForSelector('[role="dialog"]', { state: "hidden" });
      }
    }
    await clickText('[data-provider="remote-gpu-pi"] button', "Set as default");
    await page.waitForFunction(() => document.querySelector('[data-provider="remote-gpu-pi"]')?.textContent?.includes("Default for new conversations")).catch(error => { throw new Error("Setting a default did not update the card", { cause: error }); });
    assert.deepEqual(writes.at(-1), { action: "write", values: { defaultProvider: "remote-gpu-pi" } });
    await clickText('[data-provider="remote-gpu-pi"] button', "Restore automatic selection");
    await page.waitForFunction(() => !document.querySelector('[data-provider="remote-gpu-pi"]')?.textContent?.includes("Default for new conversations")).catch(error => { throw new Error("Resetting the default did not update the card", { cause: error }); });
    assert.deepEqual(writes.at(-1), { action: "write", values: { defaultProvider: "" } });
    await clickText("main button", "Manage remote hosts");
    await page.waitForSelector('[role="dialog"] input[name="profile"]', { state: "attached" });
    const profileInput = page.locator('[role="dialog"] input[name="profile"]');
    await profileInput.press("End");
    await profileInput.pressSequentially("-draft");
    await page.click('[role="dialog"] button[aria-label="Close"]');
    await page.waitForFunction(() => document.querySelector('[role="alertdialog"]')?.textContent?.includes("Discard")).catch(async error => { throw new Error(`No discard confirmation: ${await page.$eval("body", body => body.innerText)}`, { cause: error }); });
    assert.equal(page.url(), path);
    await clickText('[role="alertdialog"] button', "Keep editing");
    assert.equal(await page.$eval('[role="dialog"] input[name="profile"]', input => input.value), "/work/profile-draft");
    await page.click('[role="dialog"] button[aria-label="Close"]');
    await page.waitForSelector('[role="alertdialog"]', { state: "visible" });
    await clickText('[role="alertdialog"] button', "Discard and leave");
    await page.waitForSelector('[role="dialog"]', { state: "hidden" });
    await clickText('[data-provider="pi"] button', "Configure");
    await page.waitForSelector('[role="dialog"] input[name="profile"]', { state: "attached" });
    await profileInput.press("End");
    await profileInput.pressSequentially("-saved");
    const saved = page.waitForResponse(response => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/web/modules/pi-id/settings");
    const refreshed = page.waitForResponse(response => new URL(response.url()).pathname === "/api/web/providers" && response.headers()["x-fixture-profile"] === "/work/profile-saved");
    await page.click('[role="dialog"] button[type="submit"]');
    assert((await saved).ok());
    assert((await refreshed).ok());
    assert.equal(profile, "/work/profile-saved");
    assert(await page.$('[role="dialog"] input[name="profile"]'));
    assert.deepEqual(pageErrors, []);
    console.log("Provider Dashboard passed all 12 viewport, language and theme combinations, plus default writes and guarded settings sheets.");
  } finally {
    await server.stop(true);
  }
});
