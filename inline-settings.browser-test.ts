import { join } from "node:path";
import { expect, test } from "./registered-page-browser.fixture";
import { viewports } from "./browser-test.fixture";

test.use({ workbenchState: "declared-settings" });

test("[WEB-083] [WEB-084] embedded settings keep sources read-only and save independent fields and rows", async ({ page, workbenchOrigin }, info) => {
  const base = { baseline: "first", revision: "original" };
  const writes: unknown[] = [];
  const save = Promise.withResolvers<void>();
  await page.route("**/api/web/modules/workbench-id/settings", async route => {
    if (route.request().method() === "POST") {
      writes.push(route.request().postDataJSON());
      await save.promise;
    }
    await route.continue();
  });
  await page.goto(workbenchOrigin + "/p/workbench/preferences");
  await page.locator('input[name="password"]').fill("workbench-password");
  await page.locator('form button[type="submit"]').click();
  const form = page.getByRole("form", { name: "App settings" });
  await expect(form.getByLabel("Zone")).toBeDisabled();
  await expect(form.getByLabel("Zone")).toHaveValue("UTC");
  await expect(form).toContainText("Expression · modules/workbench.ts sharedZone");
  await expect(form.getByLabel("Hidden")).toHaveCount(0);
  await expect(form.getByRole("button")).toHaveCount(3);
  const tools = page.getByRole("group", { name: "Tools" });
  await expect(tools.getByRole("textbox")).toHaveValue("files.read");
  await tools.getByRole("button", { name: "Add" }).click();
  await tools.getByLabel("Tools 2", { exact: true }).fill("chat.list");
  await tools.getByRole("button", { name: "Delete Tools 1" }).click();
  await expect(tools.getByRole("textbox")).toHaveValue("chat.list");
  const submit = form.getByRole("button", { name: "Save", exact: true });
  try {
    await form.getByLabel("Compact").first().click();
    await submit.click();
    await expect.poll(() => writes).toEqual([{ action: "write", base, values: { compact: true, channelTools: ["chat.list"] } }]);
    await expect(submit).toBeDisabled();
    await expect(tools.getByRole("button", { name: "Add" })).toBeDisabled();
    await expect(page.getByText("Saved.", { exact: true })).toHaveCount(0);
  } finally { save.resolve(); }
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  const row = (name: string) => page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
  await expect(row("one").getByRole("button", { name: "Delete" })).toBeDisabled();
  await expect(row("two").getByRole("button", { name: "Delete" })).toBeEnabled();
  await row("one").getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog", { name: "Rules" });
  await expect(dialog.getByLabel("amount")).toBeDisabled();
  await expect(dialog.getByLabel("amount")).toHaveValue("0");
  await expect(dialog).toContainText("Expression · modules/workbench.ts");
  const senders = dialog.getByRole("group", { name: "senders" });
  await expect(senders.getByRole("textbox")).toBeDisabled();
  await expect(senders.getByRole("button", { name: "Delete senders 1" })).toBeDisabled();
  await expect(senders.getByRole("button", { name: "Add" })).toBeDisabled();
  const keywords = dialog.getByRole("group", { name: "keywords" });
  await expect(keywords.getByRole("textbox")).toHaveValue("hello, world");
  await keywords.getByRole("button", { name: "Delete keywords 1" }).click();
  await expect(keywords.getByRole("textbox")).toHaveCount(0);
  await dialog.getByLabel("note").fill("updated");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  expect(writes[1]).toEqual({ action: "upsert-item", base, collection: "rules", item: { id: "one", amount: 0, note: "updated", senders: ["one@example.test"], keywords: [] } });
  for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) {
    await page.evaluate(({ language, theme }) => {
      localStorage.setItem("chrona.web.language", language);
      localStorage.setItem("chrona.theme", theme);
    }, { language, theme });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(tools.getByRole("textbox")).toHaveValue("chat.list");
    await row("one").getByRole("button", { name: language === "en" ? "Edit" : "编辑" }).click();
    await expect(dialog.getByLabel("note")).toHaveValue("updated");
    await expect(keywords.getByRole("textbox")).toHaveCount(0);
    await expect(dialog).toContainText(language === "en" ? "Expression" : "表达式");
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      if (viewport.width === 390) await page.screenshot({ path: info.outputPath(`row-${language}-${theme}.png`) });
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
  expect(writes).toHaveLength(2);
});

test("[WEB-082] module settings retain drafts and send credentials only to the secrets endpoint", async ({ page }) => {
  const bundle = await Bun.build({ entrypoints: [join(import.meta.dir, "src/settings-inline.browser-test.tsx")], target: "browser", minify: true, define: { "process.env.NODE_ENV": '"production"' } });
  expect(bundle.success).toBe(true);
  const script = await bundle.outputs[0]!.text();
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: request => new URL(request.url).pathname === "/test.js"
    ? new Response(script, { headers: { "content-type": "text/javascript" } })
    : new Response('<!doctype html><html lang="zh"><body><script type="module" src="/test.js"></script></body></html>', { headers: { "content-type": "text/html" } }) });
  try {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(String(error)));
    await page.addInitScript(() => localStorage.setItem("chrona.web.language", "zh-CN"));
    await page.goto(server.url.href);
    await page.waitForFunction(() => "inlineSettingsTest" in window);
    const checks = await page.evaluate(() => (window as unknown as { inlineSettingsTest: { run: () => Promise<string[]> } }).inlineSettingsTest.run());
    expect(checks).toHaveLength(16);
    expect(errors).toEqual([]);
  } finally {
    await server.stop(true);
  }
});
