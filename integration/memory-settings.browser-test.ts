import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { moduleInstallResultSchema } from "../../Chrona/packages/contracts/src/steward/module-lifecycle";
import { expect, test, viewports } from "../browser-test.fixture";
import { createInitialInstallationInstance } from "./initial-installation.fixture";

test("[MEM-011] Web settings apply and clear the Memory embedding credential without losing full-text recall", async ({ page }) => {
  test.skip(process.platform === "win32", "The existing offline CLI launcher requires POSIX");
  test.setTimeout(90_000);
  const instance = await createInitialInstallationInstance("chrona-memory-settings-");
  const credential = "fixture-embedding-key";
  let requests = 0;
  const embeddings = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(request) {
    const { input, model } = await request.json() as { input: string | string[]; model: string };
    if (request.headers.get("authorization") !== `Bearer ${credential}` || model !== "fixture-model") return new Response(null, { status: 400 });
    requests++;
    return Response.json({ data: (Array.isArray(input) ? input : [input]).map(() => ({ embedding: [1, 0, 0] })) });
  } });
  async function ready() {
    const host = instance.start();
    await expect.poll(async () => {
      try { return (await instance.get("/ready")).status; }
      catch { return 0; }
    }, { timeout: 15_000 }).toBe(200);
    return host;
  }
  async function install(name: string) {
    let result = moduleInstallResultSchema.parse(await instance.admin("install", name));
    if (result.status === "pending_approval" && result.approvalId) {
      await instance.admin("approve", result.approvalId);
      result = moduleInstallResultSchema.parse(await instance.admin("install", name, "--request-key", result.requestKey));
    }
    expect(result.status, JSON.stringify(result)).toBe("installed");
    return result.moduleId!;
  }
  const loading = Promise.withResolvers<void>();
  const applying = Promise.withResolvers<void>();
  const interceptedWrite = Promise.withResolvers<void>();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  try {
    await instance.prepareReleases({ "memory-local": resolve(import.meta.dir, "../../chrona-module-memory-local") });
    const bootstrap = await ready();
    expect((await bootstrap.stop()).code).toBe(0);
    const web = await install("web");
    const memory = await install("memory-local");
    const webData = join(instance.dataDir, "platform/data", web);
    await mkdir(webData, { recursive: true, mode: 0o700 });
    const setupToken = randomBytes(32).toString("base64url");
    await writeFile(join(webData, "web-host.json"), JSON.stringify({ publicUrl: instance.origin, requireSetupLink: true }), { mode: 0o600 });
    await writeFile(join(webData, "web-setup.json"), JSON.stringify({ digest: createHash("sha256").update(setupToken).digest("hex"), expiresAt: Date.now() + 900_000 }), { mode: 0o600 });
    await ready();
    await page.addInitScript(() => localStorage.setItem("chrona.web.language", "en"));
    const pathname = `/modules/${memory}?tab=settings`;
    const settingsPath = `/api/web/modules/${memory}/settings`;
    let holdRead = true, holdWrite = false;
    await page.route(`**${settingsPath}`, async route => {
      if (holdRead && route.request().method() === "GET") await loading.promise;
      if (holdWrite && route.request().method() === "POST" && route.request().postDataJSON().action === "write") {
        interceptedWrite.resolve();
        await applying.promise;
      }
      await route.continue();
    });
    await page.goto(`${instance.origin}${pathname}#setup=${setupToken}`);
    await page.getByLabel("New password", { exact: true }).fill("synthetic-memory-settings-password");
    await page.getByLabel("Confirm new password", { exact: true }).fill("synthetic-memory-settings-password");
    await button("Set password and sign in").click();
    await expect(page.getByText("Loading…", { exact: true }).first()).toBeVisible();
    holdRead = false;
    loading.resolve();
    const local = page.getByText("Local full-text search is enabled.", { exact: true });
    const remote = page.getByText("Remote semantic search is enabled.", { exact: true });
    await expect(local).toBeVisible();
    const enabled = page.getByRole("checkbox", { name: "Enable remote embeddings" });
    const endpoint = page.getByLabel("API URL", { exact: true });
    const model = page.getByLabel("Model", { exact: true });
    const key = page.getByLabel("API key", { exact: true });
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      for (const control of [enabled, endpoint, model, key, button("Save")]) await expect(control).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    }
    await enabled.check();
    await endpoint.fill("file:///invalid-embedding-endpoint");
    await model.fill("fixture-model");
    await key.fill(credential);
    await button("Save").click();
    await expect(page.getByText(/Enter an HTTP or HTTPS embedding endpoint/)).toBeVisible();
    await expect(key).toHaveValue(credential);
    await endpoint.fill(`${embeddings.url.origin}/v1`);
    holdWrite = true;
    await button("Save").click();
    await interceptedWrite.promise;
    await expect(button("Save")).toBeDisabled();
    await expect(key).toHaveValue("");
    holdWrite = false;
    applying.resolve();
    await expect(remote).toBeVisible();
    await page.reload();
    await expect(remote).toBeVisible();
    await expect(button("Clear")).toBeVisible();
    await expect(key).toHaveValue("");
    const metadata = await page.request.get(`${instance.origin}${settingsPath}`);
    expect(metadata.ok()).toBe(true);
    expect(await metadata.text()).not.toContain(credential);
    async function call(target: string, args: object) {
      const response = await page.request.post(`${instance.origin}/api/web/call`, { data: { target: `memory-local.${target}`, args } });
      expect(response.ok(), await response.text()).toBe(true);
      return response.json();
    }
    await call("retain", { content: "zirconium fixture memory" });
    expect(await call("recall", { query: "zirconium" })).toMatchObject({ items: [{ content: "zirconium fixture memory" }] });
    expect(requests).toBeGreaterThan(0);
    const replacement = await page.request.post(`${instance.origin}/api/web/secrets/memory_embedding`, { data: { value: { settingsApiKey: "fixture-unapplied-key" } } });
    expect(replacement.ok(), await replacement.text()).toBe(true);
    await page.reload();
    await expect(page.getByText("Save settings to apply the saved embedding credential.", { exact: true })).toBeVisible();
    await expect(key).toHaveValue("");
    await button("Clear").click();
    await expect(local).toBeVisible();
    await expect(button("Clear")).toHaveCount(0);
    const before = requests;
    expect(await call("recall", { query: "zirconium" })).toMatchObject({ items: [{ content: "zirconium fixture memory" }] });
    expect(requests).toBe(before);
  } finally {
    loading.resolve();
    applying.resolve();
    try { await instance.dispose(); }
    finally { embeddings.stop(true); }
  }
});
