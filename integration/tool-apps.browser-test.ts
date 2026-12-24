import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { APIResponse } from "@playwright/test";
import { moduleInstallResultSchema } from "../../Chrona/packages/contracts/src/steward/module-lifecycle";
import { expect, test, viewports } from "../browser-test.fixture";
import { applications, contents, createToolAppsInstance, diagram, invalidDiagram, password, prompt, providerId, setupKey, toolDiagram } from "./tool-apps.fixture";

type Module = { id: string; name: string; activeHash: string | null; status: string };
type Registration = { module: string; moduleId: string; id: string; hash: string; revision: string };
const pages = [
  { module: "mermaid", id: "markdown", surface: "inline", match: { slot: "chat.markdown-code", language: "mermaid" } },
  { module: "mermaid", id: "tool-result", surface: "inline", match: { slot: "chat.tool-result", tool: "m_mermaid_preview" } },
  { module: "files", id: "preview", surface: "modal", match: { slot: "chat.file-preview" } },
] as const;

async function readJson<T = unknown>(response: APIResponse): Promise<T> {
  const body = await response.text();
  expect(response.ok(), body).toBe(true);
  return JSON.parse(body) as T;
}

const resourcePath = ({ module, id, revision }: Registration) => `/pages/${module}/${id}/${encodeURIComponent(revision)}/source`;

test("[WEB-026] [HOST-042] I11 opens, restarts and upgrades registered Mermaid and Files applications", async ({ page }) => {
  test.skip(process.platform === "win32", "The shared CLI fixture uses POSIX signals and an offline Bun launcher");
  test.setTimeout(180_000);
  const instance = await createToolAppsInstance();
  const api = `${instance.origin}/api/web`;
  const chatUrl = `${instance.origin}/p/chat/main?new=1`;
  const thread = page.locator(".chat-thread");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const modules = () => instance.admin<Module[]>("modules");
  const catalog = () => instance.admin<{ name: string; releaseHash: string; error: string | null }[]>("catalog");
  const get = async <T,>(path: string) => readJson<T>(await page.request.get(`${api}${path}`));
  const previewTool = (source: unknown) => page.request.post(`${api}/call`, { data: { target: "mermaid.preview", args: { source } } });
  let running: ReturnType<typeof instance.start> | undefined;

  const start = async () => {
    const server = running = instance.start();
    await expect.poll(async () => {
      try { return await (await instance.get("/ready")).json(); }
      catch (error) { return String(error); }
    }, { timeout: 15_000 }).toEqual({ status: "ready" });
    expect(instance.lock()).toMatchObject({ state: "live", pid: server.pid });
  };
  const stop = async () => {
    const { code, stdout, stderr } = await running!.stop();
    running = undefined;
    expect(code, `${stdout}\n${stderr}`).toBe(0);
    expect(stdout).toContain('"event":"shutdown complete"');
    expect(instance.lock().state).toBe("missing");
    instance.portReleased();
  };
  const install = async (name: string, hash: string, before?: Module) => {
    const request = async (key?: string) => moduleInstallResultSchema.parse(await instance.admin("install", name,
      ...(before ? ["--update"] : []), ...(key ? ["--request-key", key] : [])));
    const first = await request();
    expect(first).toMatchObject({ package: name, hash, moduleId: before?.id ?? expect.any(String), error: null });
    if (name === "web" || first.status === "pending_approval") {
      expect(first).toMatchObject({ status: "pending_approval", approvalId: expect.any(String) });
      expect(await request(first.requestKey)).toEqual(first);
      expect((await modules()).find(module => module.name === name)).toMatchObject({ id: first.moduleId, activeHash: null });
      expect(await instance.admin("approve", first.approvalId!)).toMatchObject({ id: first.approvalId, status: "approved" });
    } else {
      expect(first).toMatchObject({ status: "installed", approvalId: null });
    }
    expect(await request(first.requestKey)).toEqual({ ...first, status: "installed", approvalId: null });
    const active = (await modules()).find(module => module.name === name)!;
    expect(active).toMatchObject({ id: first.moduleId, activeHash: hash, status: "active" });
    return active;
  };
  const inventory = async (active: Module[]) => {
    const registered: Registration[] = [];
    expect((await get<Registration[]>("/pages")).filter(row => row.module === "mermaid" || (row.module === "files" && row.id === "preview"))).toEqual([]);
    for (const surface of ["inline", "modal"]) {
      const expected = pages.filter(row => row.surface === surface).map(row => {
        const module = active.find(module => module.name === row.module)!;
        return expect.objectContaining({ ...row, moduleId: module.id, hash: module.activeHash, revision: expect.any(String), hasVendorJavascript: true });
      });
      const registrations = async () => (await get<Registration[]>(`/pages?surface=${surface}`))
        .filter(row => row.module === "mermaid" || (row.module === "files" && row.id === "preview")).sort((a, b) => a.id.localeCompare(b.id));
      await expect.poll(registrations, { timeout: 15_000 }).toEqual(expected);
      registered.push(...await registrations());
    }
    return registered;
  };
  const noOverflow = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const openPreview = async (link: string, file: string) => {
    const url = page.url();
    await thread.getByRole("link", { name: link, exact: true }).click();
    const pane = page.getByRole("region", { name: file, exact: true });
    await expect(pane).toBeVisible();
    await expect(page).toHaveURL(url);
    return pane;
  };
  const closePreview = async () => {
    const tabs = page.getByRole("group", { name: "File tabs" });
    await tabs.getByRole("button", { name: /^Close / }).click();
    await expect(tabs).toHaveCount(0);
  };

  try {
    const active = await test.step("Install approved fixed local applications on a clean CLI/SQLite instance", async () => {
      await instance.prepare();
      await start();
      await stop();
      const releases = await catalog();
      expect(releases.map(release => release.name).sort()).toEqual(["chat", "example-notes", "files", "mermaid", instance.providerName, "web"].sort());
      const installed = [];
      for (const name of ["web", "chat", instance.providerName, "mermaid", "files"]) {
        const release = releases.find(release => release.name === name);
        expect(release, `Installable release for ${name}: ${release?.error ?? "no catalog error"}`).toMatchObject({ available: true, releaseHash: expect.stringMatching(/^[a-f0-9]{64}$/) });
        const hash = release?.releaseHash;
        installed.push(await install(name, hash!));
      }
      expect((await modules()).map(module => module.name).sort()).toEqual(installed.map(module => module.name).sort());
      const data = join(instance.dataDir, "platform", "data", installed[0]!.id);
      await mkdir(data, { recursive: true, mode: 0o700 });
      await writeFile(join(data, "web-host.json"), JSON.stringify({ apiKey: setupKey }), { mode: 0o600 });
      return installed;
    });

    await start();
    await expect.poll(async () => (await instance.get("/api/web/auth/status")).status, { timeout: 15_000 }).toBe(200);
    await page.addInitScript(() => localStorage.setItem("chrona.web.language", "en"));
    expect(await readJson(await page.request.post(`${api}/auth/setup`, { headers: { Authorization: `Bearer ${setupKey}` }, data: { password } }))).toEqual({ ok: true });
    const original = await inventory(active);
    const revisions = async (registered: Registration[], old?: Registration[]) => {
      for (const row of registered) {
        const prior = old?.find(previous => previous.module === row.module && previous.id === row.id);
        const current = await page.request.get(`${api}${resourcePath(row)}`);
        expect(current.status()).toBe(200);
        expect(current.headers()["content-type"]).toContain("text/javascript");
        if (prior) {
          expect(row).toMatchObject({ moduleId: prior.moduleId });
          expect(row.hash).not.toBe(prior.hash);
          expect(row.revision).not.toBe(prior.revision);
          const stale = await page.request.get(`${api}${resourcePath(prior)}`);
          expect(stale.status()).toBe(409);
          expect(await stale.json()).toMatchObject({ code: "conflict" });
        }
      }
    };
    await revisions(original);

    await test.step("Use the native Mermaid tool and start one real Chat conversation", async () => {
      expect(await readJson(await previewTool(toolDiagram))).toEqual({ source: toolDiagram });
      for (const source of ["  ", "a".repeat(10_001)]) {
        const rejected = await previewTool(source);
        expect(rejected.status()).toBe(400);
        expect(await rejected.json()).toMatchObject({ code: "invalid" });
      }
      await page.setViewportSize(viewports[0]);
      await page.goto(chatUrl);
      const composer = page.locator(".chat-composer textarea");
      await composer.fill(prompt);
      await button("Send").click();
      await expect(thread.getByRole("link", { name: "Open report", exact: true })).toBeVisible({ timeout: 15_000 });
      expect(instance.reports).toEqual([{ runId: expect.any(String), prompt }]);
    });
    const conversationUrl = page.url();
    expect(new URL(conversationUrl).searchParams.get("conversation")).toBeTruthy();

    const checkBrowser = async (upgraded: boolean) => {
      const marker = (name: keyof typeof applications) => upgraded ? applications[name].after : applications[name].before;
      for (const viewport of viewports) {
        await test.step(`Open ${upgraded ? "upgraded" : "original"} tools at ${viewport.width}×${viewport.height}`, async () => {
          await page.setViewportSize(viewport);
          await page.goto(conversationUrl);
          const mermaid = thread.locator('[data-chrona-app="mermaid"]');
          const images = mermaid.getByRole("img", { name: "Mermaid diagram", exact: true });
          await expect(images).toHaveCount(1);
          await expect(mermaid.getByRole("status").filter({ hasText: "Could not render this diagram." })).toBeVisible();
          await expect(mermaid.locator("pre").filter({ hasText: invalidDiagram })).toBeVisible();
          await thread.locator(".chat-trace-trigger").click();
          await expect(images).toHaveCount(2);
          await expect.poll(() => images.evaluateAll(elements => elements.every(element => (element as HTMLImageElement).naturalWidth > 0))).toBe(true);
          const inline = mermaid.filter({ has: page.getByRole("img", { name: "Mermaid diagram", exact: true }) }).first();
          const source = inline.getByRole("button", { name: marker("mermaid"), exact: true });
          await source.click();
          await expect(inline.locator("pre")).toHaveText(diagram);
          await inline.getByRole("button", { name: "Zoom in", exact: true }).click();
          const reset = inline.getByRole("button", { name: "Reset zoom", exact: true });
          await expect(reset).toHaveText("125%");
          await reset.click();
          await expect(reset).toHaveText("100%");
          await source.click();
          await expect(inline.locator("pre")).toHaveCount(0);
          const toolSource = mermaid.getByRole("button", { name: marker("mermaid"), exact: true }).nth(1);
          await toolSource.click();
          await expect(mermaid.locator("pre").filter({ hasText: toolDiagram })).toBeVisible();
          await noOverflow();

          const loading = page.waitForResponse(response => new URL(response.url()).pathname === "/api/web/file-preview" && response.request().method() === "POST");
          const report = await openPreview("Open report", "report.txt");
          const metadata = await loading;
          expect(metadata.request().postDataJSON()).toMatchObject({ providerId, action: "stat", path: join(instance.project, "sample-files", "report.txt") });
          expect(metadata.status()).toBe(200);
          expect(await metadata.json()).toMatchObject({ kind: "text", url: expect.stringMatching(/^\/api\/web\/file-preview\/[a-f0-9-]+$/) });
          for (const line of contents.trim().split("\n")) await expect(report.getByText(line, { exact: true })).toBeVisible();
          await expect(report.getByRole("button", { name: marker("files"), exact: true })).toBeVisible();
          await noOverflow();
          await closePreview();

          const directory = await openPreview("Sample files", "sample-files");
          const entry = (name: string) => directory.getByRole("option", { name, exact: true });
          const emptyContent = page.waitForResponse(response => /\/api\/web\/file-preview\/[a-f0-9-]+$/.test(response.url()) && response.request().method() === "GET");
          await entry("empty.txt").click();
          const empty = await emptyContent;
          expect(empty.status()).toBe(200);
          expect(await empty.text()).toBe("");
          await expect(directory.locator("pre code")).toHaveCount(1);
          await expect(directory.locator("pre code")).toHaveText("");
          await directory.getByRole("button", { name: "Back", exact: true }).click();
          await entry("raw.bin").click();
          await expect(directory.getByText("Preview unavailable for this file type.", { exact: true })).toBeVisible();
          await noOverflow();
          await closePreview();

          const missingPath = join(instance.project, "recover.txt");
          try {
            const missing = await openPreview("Open missing file", "recover.txt");
            await expect(missing.getByRole("alert")).toContainText("File or folder not found on this host.");
            await writeFile(missingPath, "Recovered local file");
            await missing.getByRole("button", { name: "Retry", exact: true }).click();
            await expect(missing.getByText("Recovered local file", { exact: true })).toBeVisible();
            await expect(missing.getByRole("alert")).toHaveCount(0);
            await noOverflow();
            await closePreview();
          } finally { await rm(missingPath, { force: true }); }

          const urls = await images.evaluateAll(elements => elements.map(element => (element as HTMLImageElement).src));
          expect(urls).toHaveLength(2);
          expect(urls.every(url => url.startsWith("blob:"))).toBe(true);
          const documentStart = await page.evaluate(() => performance.timeOrigin);
          await page.getByRole("link", { name: "Today", exact: true }).filter({ visible: true }).first().click();
          await expect(page).toHaveURL(`${instance.origin}/`);
          expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
          await expect(images).toHaveCount(0);
          await expect.poll(() => page.evaluate(async refs => Promise.all(refs.map(async ref => {
            try { const response = await fetch(ref); return response.ok; }
            catch (error) { if (error instanceof TypeError) return false; throw error; }
          })), urls)).toEqual([false, false]);
        });
      }
    };
    await checkBrowser(false);

    await test.step("Restart the host and serve the same revisions without starting extra processes", async () => {
      await stop();
      await start();
      await expect.poll(async () => (await instance.get("/api/web/auth/status")).status, { timeout: 15_000 }).toBe(200);
      expect(await inventory(active)).toEqual(original);
      await revisions(original);
      const status = async () => (await get<Array<Module & {health:{registration?:{state:string};runtime:unknown}}>>('/modules'))
        .filter(m=>m.name==='files'||m.name==='mermaid').sort((a,b)=>a.name.localeCompare(b.name));
      // Both apps refresh their registration on startup. Opening static resources must not start another process.
      await expect.poll(async()=> (await status()).map(m=>m.health.registration?.state),{timeout:15000}).toEqual(['ready','ready']);
      const runtimes = async () => (await status()).map(m=>m.health.runtime);
      const beforePreview = await runtimes();
      await page.goto(conversationUrl);
      await expect(thread.getByRole("img", { name: "Mermaid diagram" })).toBeVisible();
      const preview = await openPreview("Open report", "report.txt");
      await expect(preview.getByText("Read this line", { exact: true })).toBeVisible();
      await closePreview();
      expect(await runtimes()).toEqual(beforePreview);
      expect(await readJson(await previewTool(toolDiagram))).toEqual({ source: toolDiagram });
      expect((await runtimes())[1]).toEqual({ state: "running", pid: expect.any(Number) });
    });

    const upgraded = await test.step("Update both native releases and bind the same routes to the new revisions", async () => {
      await stop();
      const versions = [];
      for (const name of ["mermaid", "files"] as const) {
        const previous = active.find(module => module.name === name)!;
        const hash = await instance.stageUpgrade(name);
        expect(hash).not.toBe(previous.activeHash);
        versions.push(await install(name, hash, previous));
      }
      await start();
      await expect.poll(async () => (await instance.get("/api/web/auth/status")).status, { timeout: 15_000 }).toBe(200);
      expect(await get("/auth/status")).toMatchObject({ authenticated: true });
      return inventory(versions);
    });
    await revisions(upgraded, original);
    await checkBrowser(true);
    expect(instance.reports).toEqual([{ runId: expect.any(String), prompt }]);
    await stop();
  } catch (error) {
    if (running) {
      const { stdout, stderr } = await running.stop();
      await test.info().attach("Chrona I11 host logs", { body: `${stdout}\n${stderr}`, contentType: "text/plain" });
    }
    throw error;
  } finally {
    await instance.dispose();
    expect(existsSync(instance.root)).toBe(false);
  }
});
