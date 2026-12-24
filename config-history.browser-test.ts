import { expect, test, viewports } from "./browser-test.fixture";
import { webAssets } from "./web-assets";

const previous = { commit: "b".repeat(40), message: "auto: before editing", time: "2026-12-20T12:00:00Z", generationId: "first" };
const blocked = { ...previous, commit: "c".repeat(40), message: "generation: new app" };
const path = "modules.pi.settings.model";
const config = {
  root: "/fixture/config", revision: "draft", entries: [previous, blocked],
  effective: { kernel: { timezone: "UTC" }, modules: { pi: { enabled: true, settings: { model: "active" } } } },
  defaults: { kernel: { timezone: "UTC" }, modules: { pi: { enabled: true, settings: { model: "default" } } } },
  overrides: { kernel: {}, modules: { pi: { enabled: true, settings: { model: "" } } } },
  pending: [{ path, before: "active", after: "" }], changes: [{ path, before: "old", after: "" }],
  sourceDiff: '@@ -1 +1 @@\n-model: "old"\n+model: ""',
};
const assets = webAssets(import.meta.dir);
function settingsServer(history: (request: Request, url: URL) => Response | Promise<Response>) {
  return Bun.serve({ hostname: "127.0.0.1", port: 0, fetch(request) {
    const url = new URL(request.url), route = url.pathname.slice("/api/web".length);
    if (route === "/bootstrap") return Response.json({ authenticated: true, authStatus: { authenticated: true, passwordSet: true }, pages: [], modules: [] });
    if (route === "/pages" || route === "/modules") return Response.json([]);
    if (route === "/events") return new Response(null, { status: 204 });
    if (route === "/settings") return Response.json({ settings: { timezone: "UTC" } });
    if (route === "/generations/current") return Response.json({ generation: { last: null } });
    if (route === "/kernel-update") return Response.json({});
    if (route.startsWith("/config/")) return history(request, url);
    return assets(request);
  } });
}

test("[WEB-080] [WEB-081] Settings separates pending, saved and effective values, previews and confirms a restore", async ({ page }) => {
  const writes: unknown[] = [];
  const loading = Promise.withResolvers<void>(), preview = Promise.withResolvers<void>(), restore = Promise.withResolvers<void>();
  let reads = 0, saved = false, restored = false;
  const server = settingsServer(async (request, url) => {
    if (request.method === "POST") {
      writes.push([url.pathname, await request.json()]);
      if (url.pathname.endsWith("/commit")) {
        if (writes.length === 1) return Response.json({ message: "Save conflict" }, { status: 409 });
        saved = true;
      } else { await restore.promise; restored = true; }
      return Response.json({ commit: restored ? "recovered" : "saved" });
    }
    if (url.searchParams.has("commit")) {
      await preview.promise;
      return Response.json({ config: { ...config, revision: "reviewed", changes: [{ path, before: "", after: "old" }],
        sourceDiff: '@@ -1 +1 @@\n-model: ""\n+model: "old"', impacts: [{ module: "pi", field: "model", apply: "reload" }],
        blockers: url.searchParams.get("commit") === blocked.commit ? ["Incompatible app"] : [] } });
    }
    await loading.promise;
    if (++reads === 1) return Response.json({ message: "History unavailable" }, { status: 503 });
    return Response.json({ config: { ...config, ...(saved && { changes: [], sourceDiff: "" }), ...(restored && { pending: [] }) } });
  });
  try {
    await page.goto(new URL("/settings", server.url).href);
    const panel = page.getByRole("region", { name: "Current configuration" });
    await expect(panel.getByText("Loading…")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Save version" })).toHaveCount(0);
    loading.resolve();
    await expect(panel.getByRole("alert")).toContainText("History unavailable");
    await panel.getByRole("button", { name: "Retry" }).click();
    await expect(panel.getByText(config.root)).toBeVisible();
    await expect(panel.getByText("Pending changes · 1")).toBeVisible();
    await panel.getByText("Configuration fields and sources").click();
    await expect(panel.getByRole("row", { name: /kernel.timezone/ }).getByRole("cell")).toHaveText(["kernel.timezone", "Unset", '"UTC"', '"UTC"']);
    await expect(panel.getByRole("row", { name: /default/ }).getByRole("cell")).toHaveText([path, '""', '"default"', '"active"']);
    await panel.getByText("Changes since last save").click();
    await expect(panel.getByRole("row", { name: /old/ }).getByRole("cell")).toHaveText([path, '"old"', '""']);
    await panel.getByRole("tab", { name: "Source diff" }).click();
    await expect(panel.getByText('-model: "old"', { exact: true })).toBeVisible();
    const note = panel.getByLabel("Version note (optional)"), save = panel.getByRole("button", { name: "Save version" });
    await note.fill("fixture note");
    await save.click();
    await expect(panel.getByRole("alert")).toContainText("Save conflict");
    await expect(note).toHaveValue("fixture note");
    await save.click();
    await expect(panel.getByText("Version saved · saved")).toBeVisible();
    await expect(save).toBeDisabled();
    await expect(panel.getByText("Pending changes · 1")).toBeVisible();
    expect(writes).toEqual(Array(2).fill(["/api/web/config/commit", { message: "fixture note", revision: "draft" }]));
    await panel.getByText("Configuration history").click();
    await expect(panel.getByText(/Autosave.*Generation first/)).toBeVisible();
    const compare = panel.getByRole("button", { name: "Compare" }), dialog = page.getByRole("dialog");
    await compare.last().click();
    await expect(dialog.getByText("Loading…")).toBeVisible();
    await expect(dialog.getByText("Restore configuration")).toHaveCount(0);
    preview.resolve();
    await expect(dialog.getByText("Incompatible app")).toBeVisible();
    await expect(dialog.getByText(/System generations/)).toBeVisible();
    await expect(dialog.getByText("Restore configuration")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Close" }).click();
    await compare.first().click();
    await expect(dialog.getByRole("row", { name: /old/ }).getByRole("cell")).toHaveText([path, '""', '"old"']);
    await expect(dialog.getByText("Reload")).toBeVisible();
    await dialog.getByRole("tab", { name: "Source diff" }).click();
    await expect(dialog.getByText('+model: "old"', { exact: true })).toBeVisible();
    const apply = dialog.getByRole("button", { name: "Restore configuration" });
    await apply.click();
    const confirm = page.getByRole("alertdialog");
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(apply).toBeEnabled();
    expect(writes).toHaveLength(2);
    await apply.click();
    await confirm.getByRole("button", { name: "Confirm restore" }).click();
    await expect.poll(() => writes.length).toBe(3);
    await expect(apply).toBeDisabled();
    await expect(panel.getByText("Configuration restored · recovered")).toHaveCount(0);
    expect(writes.at(-1)).toEqual(["/api/web/config/restore", { commit: previous.commit, revision: "reviewed" }]);
    restore.resolve();
    await expect(panel.getByText("Configuration restored · recovered")).toBeVisible();
    await expect(panel.getByText("Applied", { exact: true })).toBeVisible();
  } finally {
    loading.resolve(); preview.resolve(); restore.resolve(); server.stop(true);
  }
});

test("[WEB-080] [WEB-081] Configuration history fits all Settings viewports in both languages and themes", async ({ page }, info) => {
  const server = settingsServer(() => Response.json({ config: { ...config, entries: [] } }));
  try {
    await page.goto(new URL("/api/web/bootstrap", server.url).href);
    for (const language of ["zh-CN", "en"]) for (const theme of ["light", "dark"]) {
      await page.evaluate(({ language, theme }) => {
        localStorage.setItem("chrona.web.language", language);
        localStorage.setItem("chrona.theme", theme);
      }, { language, theme });
      await page.goto(new URL("/settings", server.url).href);
      const zh = language === "zh-CN", panel = page.getByRole("region", { name: zh ? "当前配置" : "Current configuration" });
      await expect(page.locator("html")).toHaveAttribute("lang", language);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await panel.getByText(zh ? "配置字段与来源" : "Configuration fields and sources").click();
      await panel.getByText(zh ? "配置历史" : "Configuration history").click();
      await expect(panel.getByText(zh ? "还没有版本记录。" : "No versions recorded.")).toBeVisible();
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        const save = panel.getByRole("button", { name: zh ? "保存版本" : "Save version", exact: true });
        await save.scrollIntoViewIfNeeded();
        await expect(save).toBeInViewport();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
        expect(await panel.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
        await panel.screenshot({ path: info.outputPath(`${language}-${theme}-${viewport.width}.png`), animations: "disabled" });
      }
    }
  } finally { server.stop(true); }
});
