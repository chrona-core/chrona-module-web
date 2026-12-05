import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { moduleInstallResultSchema } from "../../Chrona/packages/contracts/src/steward/module-lifecycle";
import { expect, test, viewports } from "../browser-test.fixture";
import { createInitialInstallationInstance } from "./initial-installation.fixture";

type Module = { id: string; name: string; activeHash: string | null; status: string };
type Approval = { id: string; moduleId: string; action: string; status: string };
type Note = { note: string; activations: number; pid: number };

test("E01 installs approved applications on a clean CLI instance and restores the published page and user state", async ({ page, context }) => {
  test.skip(process.platform === "win32", "The existing CLI signal checks and offline Bun launcher require POSIX");
  test.setTimeout(120_000);
  const instance = await createInitialInstallationInstance();
  const start = async () => {
    const server = instance.start();
    await expect.poll(async () => {
      try { return await (await instance.get("/ready")).json(); }
      catch (error) { return String(error); }
    }, { timeout: 10_000 }).toEqual({ status: "ready" });
    expect(instance.lock()).toMatchObject({ state: "live", pid: server.pid });
    return server;
  };
  const stop = async (server: Awaited<ReturnType<typeof start>>) => {
    const { code, stdout, stderr } = await server.stop();
    expect(code, `${stdout}\n${stderr}`).toBe(0);
    expect(stdout).toContain('"event":"shutdown complete"');
    expect(instance.lock().state).toBe("missing");
    instance.portReleased();
  };
  const install = async (name: string, key?: string) => moduleInstallResultSchema.parse(
    await instance.admin("install", name, ...(key ? ["--request-key", key] : [])),
  );
  const authStatus = () => instance.get("/api/web/auth/status");
  const readNote = async () => {
    const response = await page.request.post(`${instance.origin}/api/web/call`, { data: { target: "example-notes.read-note" }, timeout: 5_000 });
    expect(response.ok(), await response.text()).toBe(true);
    return await response.json() as Note;
  };
  const pageUrl = `${instance.origin}/p/example-notes/notes`;
  const password = "synthetic-e01-note-password";
  const setViewport = async (viewport: typeof viewports[number]) => {
    await page.setViewportSize(viewport);
    await page.goto(pageUrl);
  };

  try {
    await test.step("Start the CLI in an empty directory", async () => {
      expect(await readdir(instance.root)).toEqual([]);
      const server = await start();
      const health = await instance.get("/health");
      expect(health.status).toBe(200);
      expect(await health.json()).toMatchObject({ status: "ok", server: "chrona-hono", provider: { available: false } });
      expect((await instance.get("/")).status).toBe(404);
      expect(await instance.admin("modules")).toEqual([]);
      await stop(server);
    });

    const { web, example, setupToken } = await test.step("Install fixed Web and example material only after approval", async () => {
      const hashes = await instance.prepareReleases();
      const installed = async (name: keyof typeof hashes) => {
        const pending = await install(name);
        expect(pending).toMatchObject({ package: name, hash: hashes[name], status: "pending_approval", error: null,
          moduleId: expect.any(String), approvalId: expect.any(String) });
        expect(await install(name, pending.requestKey)).toEqual(pending);
        const approvals = await instance.admin<Approval[]>("approvals");
        expect(approvals).toEqual([expect.objectContaining({ id: pending.approvalId, moduleId: pending.moduleId, action: "activate_module", status: "open" })]);
        const modules = await instance.admin<Module[]>("modules");
        expect(modules.find(module => module.name === name)).toMatchObject({ id: pending.moduleId, activeHash: null });
        expect(await instance.admin<Approval>("approve", pending.approvalId!)).toMatchObject({ id: pending.approvalId, status: "approved" });
        const receipt = await install(name, pending.requestKey);
        expect(receipt).toEqual({ ...pending, status: "installed", approvalId: null });
        expect(await install(name, pending.requestKey)).toEqual(receipt);
        expect(await instance.admin("approvals")).toEqual([]);
        return receipt;
      };
      const web = await installed("web"), example = await installed("example-notes");
      // Supply the same one-time grant as the browser-auth fixture, for the approved Web instance only.
      const data = join(instance.dataDir, "platform", "data", web.moduleId!);
      const setupToken = randomBytes(32).toString("base64url");
      await mkdir(data, { recursive: true, mode: 0o700 });
      await writeFile(join(data, "web-host.json"), JSON.stringify({ publicUrl: instance.origin, requireSetupLink: true }), { mode: 0o600 });
      await writeFile(join(data, "web-setup.json"), JSON.stringify({ digest: createHash("sha256").update(setupToken).digest("hex"),
        expiresAt: Date.now() + 15 * 60_000 }), { mode: 0o600 });
      return { web, example, setupToken };
    });

    const running = await start();
    const saved = await test.step("Open the registered page and save the note at all three viewports", async () => {
      await expect.poll(async () => (await authStatus()).status, { timeout: 10_000 }).toBe(200);
      expect(await (await authStatus()).json()).toMatchObject({ passwordSet: false, authenticated: false, requiresSetupLink: true });
      expect((await instance.get("/api/web/pages")).status).toBe(503);
      await page.setViewportSize(viewports[0]);
      await page.goto(`${instance.origin}/#setup=${setupToken}`);
      await expect(page.getByRole("heading", { name: "Set sign-in password" })).toBeVisible();
      await page.getByLabel("New password", { exact: true }).fill(password);
      await page.getByLabel("Confirm new password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Set password and sign in" }).click();
      await expect.poll(async () => (await page.request.get(`${instance.origin}/api/web/auth/status`)).json()).toMatchObject({ authenticated: true });
      const registration = await page.request.get(`${instance.origin}/api/web/pages/example-notes/notes`);
      expect(registration.ok(), await registration.text()).toBe(true);
      expect(await registration.json()).toMatchObject({ module: "example-notes", moduleId: example.moduleId, hash: example.hash, title: "Example notes" });
      for (const viewport of viewports) {
        await setViewport(viewport);
        await expect(page.getByRole("heading", { name: "Personal note" })).toBeVisible();
        const note = `Offline note at ${viewport.width}×${viewport.height}`;
        await page.getByRole("textbox", { name: "Note" }).fill(note);
        await page.getByRole("button", { name: "Save note" }).click();
        await expect(page.getByRole("status").filter({ hasText: "Saved note:" })).toHaveText(`Saved note: ${note}`);
        await expect(page.getByText("Activations: 1", { exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      }
      const saved = await readNote();
      expect(saved).toMatchObject({ note: "Offline note at 390×844", activations: 1, pid: expect.any(Number) });
      return saved;
    });
    await stop(running);
    expect(() => process.kill(saved.pid, 0)).toThrow();

    const restarted = await start();
    await test.step("Reopen the registered page after an independent restart", async () => {
      expect(restarted.pid).not.toBe(running.pid);
      await expect.poll(async () => (await authStatus()).status, { timeout: 10_000 }).toBe(200);
      await setViewport(viewports[2]);
      await expect(page.getByRole("status").filter({ hasText: "Saved note:" })).toHaveText(`Saved note: ${saved.note}`);
      await expect(page.getByText("Activations: 1", { exact: true })).toBeVisible();
      const restored = await readNote();
      expect(restored).toEqual({ ...saved, pid: expect.any(Number) });
      expect(restored.pid).not.toBe(saved.pid);
      const modules = await instance.admin<Module[]>("modules");
      expect(modules).toHaveLength(2);
      for (const application of [web, example]) {
        expect(modules).toContainEqual(expect.objectContaining({ name: application.package, id: application.moduleId, activeHash: application.hash, status: "active" }));
      }
      await context.clearCookies();
      await setViewport(viewports[2]);
      await expect(page.getByRole("heading", { name: "Sign in to Chrona" })).toBeVisible();
      await page.getByLabel("Sign-in password").fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: "Saved note:" })).toHaveText(`Saved note: ${saved.note}`);
      await stop(restarted);
      expect(() => process.kill(restored.pid, 0)).toThrow();
      expect(await install(example.package, example.requestKey)).toEqual(example);
    });
  } finally {
    await instance.dispose();
    expect(existsSync(instance.root)).toBe(false);
  }
});
