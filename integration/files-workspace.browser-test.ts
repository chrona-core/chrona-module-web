import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { moduleInstallResultSchema } from "../../Chrona/packages/contracts/src/steward/module-lifecycle";
import { expect, test, viewports } from "../browser-test.fixture";
import { createInitialInstallationInstance } from "./initial-installation.fixture";

test("[WEB-072] [FILES-010] [FILES-011] [FILES-012] Files browses, edits and moves documents to the trash", async ({ page }, info) => {
  test.skip(process.platform === "win32", "The CLI fixture uses POSIX signals");
  test.setTimeout(120_000);
  const instance = await createInitialInstallationInstance("chrona-files-browser-");
  const api = `${instance.origin}/api/web`;
  const ownerKey = "synthetic-files-owner-key";
  const buttons = (name: string) => page.getByRole("button", { name, exact: true });
  const file = "note.md";
  const initial = "# Original heading";
  const updated = "# Updated heading";
  const rootEntry = { path: file, name: file, kind: "file" };
  const tool = async (name: string, args: Record<string, unknown>) => {
    const response = await page.request.post(`${api}/call`, { data: { target: `files.${name}`, args } });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  try {
    await instance.prepareReleases({ files: resolve(import.meta.dir, "../../release/files") });
    const empty = instance.start();
    await expect.poll(async () => {
      try { return (await instance.get("/ready")).status; } catch { return 0; }
    }, { timeout: 15_000 }).toBe(200);
    expect((await empty.stop()).code).toBe(0);
    for (const name of ["web", "files"]) {
      const pending = moduleInstallResultSchema.parse(await instance.admin("install", name));
      if (pending.status === "pending_approval") await instance.admin("approve", pending.approvalId!);
      const installed = moduleInstallResultSchema.parse(await instance.admin("install", name, "--request-key", pending.requestKey));
      expect(installed.status).toBe("installed");
      if (name === "web") {
        const data = join(instance.dataDir, "platform", "data", installed.moduleId!);
        await mkdir(data, { recursive: true, mode: 0o700 });
        await writeFile(join(data, "web-host.json"), JSON.stringify({ apiKey: ownerKey }), { mode: 0o600 });
      }
    }
    const server = instance.start();
    await expect.poll(async () => {
      try { return (await instance.get("/api/web/auth/status")).status; } catch { return 0; }
    }, { timeout: 15_000 }).toBe(200);
    expect((await page.request.post(`${api}/auth/setup`, { headers: { authorization: `Bearer ${ownerKey}` }, data: { password: "files-fixture-password" } })).ok()).toBe(true);
    await expect.poll(async () => (await page.request.get(`${api}/pages/files/main`)).status(), { timeout: 15_000 }).toBe(200);
    for (const [path, content] of [[file, initial], ["folder/sub/second.txt", "Second file"]] as const) {
      expect(await tool("write", { path, content })).toMatchObject({ ok: true });
    }
    await page.addInitScript(() => { if (!localStorage.getItem("chrona.web.language")) localStorage.setItem("chrona.web.language", "en"); });

    let rejectList = true, rejectRead = true, rejectWrite = false, failDelete = true;
    let simulatedFile: { content?: string; truncated?: boolean } | undefined;
    let listingGate: PromiseWithResolvers<void> | undefined;
    let writeGate: PromiseWithResolvers<void> | undefined;
    let deleteGate: PromiseWithResolvers<void> | undefined;
    const calls: { tool: string; args: Record<string, unknown> }[] = [];
    await page.route("**/api/web/call", async route => {
      const payload = route.request().postDataJSON() as { target: string | { tool: string }; args: Record<string, unknown>; page?: { module: string } };
      if (payload.page?.module !== "files") return route.continue();
      const name = typeof payload.target === "string" ? payload.target.split(".").at(-1)! : payload.target.tool;
      calls.push({ tool: name, args: payload.args });
      if (name === "list") {
        await listingGate?.promise;
        if (rejectList) return route.fulfill({ status: 503, json: { error: "Fixture list unavailable" } });
        if (payload.args.dir === "folder/sub") return route.fulfill({ json: { parent: "folder", entries: [], truncated: true } });
        const response = await route.fetch();
        const body = await response.json();
        if (payload.args.dir === "" && body.entries) body.entries.push({ path: ".trash", name: ".trash", kind: "directory" });
        return route.fulfill({ response, json: body });
      }
      if (name === "read" && payload.args.path === file) {
        if (rejectRead) return route.fulfill({ status: 503, json: { error: "Fixture file unavailable" } });
        if (simulatedFile) return route.fulfill({ json: simulatedFile });
      }
      if (name === "write") {
        await writeGate?.promise;
        if (rejectWrite) return route.fulfill({ status: 503, json: { error: "Fixture write unavailable" } });
      }
      if (name === "delete") {
        await deleteGate?.promise;
        if (failDelete) return route.fulfill({ status: 503, json: { error: "Fixture delete unavailable" } });
      }
      return route.continue();
    });
    const open = (name: string) => buttons(name).click();
    const path = `${instance.origin}/p/files/main`;
    listingGate = Promise.withResolvers<void>();
    await page.goto(path);
    try { await expect(page.getByText("Loading directory…")).toBeVisible(); }
    finally { listingGate.resolve(); listingGate = undefined; }
    await expect(page.getByText("Could not load directory.")).toBeVisible({ timeout: 12_000 });
    rejectList = false;
    await open("Retry");
    await expect(page.getByText("Select a file from the sidebar to view its content.")).toBeVisible();
    await expect(buttons(".trash")).toHaveCount(0);
    const filter = page.getByRole('searchbox', { name: 'Filter this directory' });
    await filter.fill('missing');
    await expect(page.getByText('No matching entries.')).toBeVisible();
    await filter.fill('FOLD');
    await expect(buttons(file)).toHaveCount(0);
    await open("folder");
    await expect(filter).toHaveValue('');
    await open("sub");
    await expect(page.getByText("This directory is empty.")).toBeVisible();
    await expect(page.getByText("Only part of this directory is shown.")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Directory path" }).getByRole("button", { name: "folder" })).toBeVisible();
    await open("Parent directory");
    await expect(buttons("sub")).toBeVisible();
    await open("sub");
    await page.getByRole("navigation", { name: "Directory path" }).getByRole("button", { name: "folder" }).click();
    await expect(buttons("sub")).toBeVisible();
    await open("Root");
    await open(file);
    await expect(page.getByText("Could not load file.")).toBeVisible({ timeout: 12_000 });
    rejectRead = false;
    await open("Retry");
    await expect(page.getByRole("heading", { name: "Original heading" })).toBeVisible();
    await open("View source");
    await expect(page.getByText(initial, { exact: true })).toBeVisible();
    await open("View preview");
    await expect(page.getByRole("heading", { name: "Original heading" })).toBeVisible();
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await expect(page.getByRole("heading", { name: "Original heading" })).toBeVisible();
      await expect(page.locator('.files-directory [aria-current="page"]')).toHaveText(file);
      await page.screenshot({ path: info.outputPath('files-' + viewport.width + '.png') });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    }
    await page.setViewportSize(viewports[0]);

    await open("Edit");
    const editor = page.locator('.cm-content');
    const replaceText = async (value:string) => {
      await editor.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(value);
    };
    await replaceText(updated);
    await open("Cancel editing");
    await expect(page.getByRole("alertdialog", { name: "Discard unsaved changes?" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(editor).toHaveText(updated);
    await open("folder");
    await expect(editor).toHaveCount(0);
    await page.locator('.files-tabs').getByText(file).click();
    await expect(editor).toHaveText(updated);
    const beforeSave = calls.length;
    writeGate = Promise.withResolvers<void>();
    rejectWrite = true;
    try {
      await open("Save");
      await expect(page.locator('[inert] .cm-content')).toHaveCount(1);
      await open("folder");
      await expect(editor).toHaveText(updated);
      await expect.poll(() => calls.slice(beforeSave, beforeSave + 2)).toEqual([
        { tool: "read", args: { path: file } }, { tool: "write", args: { path: file, content: updated, expectedContent: initial } },
      ]);
    } finally { writeGate.resolve(); writeGate = undefined; }
    await expect(page.getByText("The operation failed. Try again.")).toBeVisible();
    rejectWrite = false;
    await open("Save");
    await expect(page.getByRole("heading", { name: "Updated heading" })).toBeVisible();
    expect(await tool("read", { path: file })).toMatchObject({ content: updated });

    for (const changed of [{ content: "External edit" }, { content: updated, truncated: true }, {}]) {
      await open("Edit");
      await replaceText("Keep the conflicting draft");
      const writes = calls.filter(call => call.tool === "write").length;
      simulatedFile = changed;
      await open("Save");
      await expect(page.getByText("This file changed. Copy your draft, cancel editing, and review the current file.")).toBeVisible();
      await expect(editor).toHaveText("Keep the conflicting draft");
      expect(calls.filter(call => call.tool === "write")).toHaveLength(writes);
      await open("Cancel editing");
      await page.getByRole("alertdialog", { name: "Discard unsaved changes?" }).getByRole("button", { name: "Discard changes" }).click();
      if (changed.truncated) await expect(page.getByText("Preview only. Edit loads the full text.")).toBeVisible();
      if (changed.content === undefined) await expect(page.getByText("No text preview is available for this file.")).toBeVisible();
      if (changed.truncated) await expect(buttons("Edit")).toBeVisible();
      if (changed.content === undefined) await expect(buttons("Edit")).toHaveCount(0);
      simulatedFile = undefined;
      await page.reload();
      await page.locator('.files-directory').getByRole('button',{name:file,exact:true}).click();
      await expect(page.getByRole("heading", { name: "Updated heading" })).toBeVisible();
    }

    const long = '文'.repeat(6000) + 'tail';
    await open('Edit');
    await replaceText(long);
    await open('Save');
    await expect(page.getByText('Preview only. Edit loads the full text.')).toBeVisible();
    await open('Edit');
    await replaceText(updated);
    await open('Save');
    await expect(page.getByRole('heading', { name: 'Updated heading' })).toBeVisible();
    expect(calls.findLast(call => call.tool === 'write')?.args).toEqual({ path: file, content: updated, expectedContent: long });

    const openTrash = async () => {
      await open(`More file actions for ${file}`);
      await page.getByRole("menuitem", { name: "Move to trash" }).click();
      return page.getByRole("alertdialog", { name: "Move to trash" });
    };
    await expect(await openTrash()).toBeVisible();
    await page.keyboard.press("Escape");
    expect(calls.filter(call => call.tool === "delete")).toEqual([]);
    deleteGate = Promise.withResolvers<void>();
    try {
      await (await openTrash()).getByRole("button", { name: "Move to trash" }).click();
      await expect.poll(() => calls.filter(call => call.tool === "delete").length).toBe(1);
      await open(`More file actions for ${file}`);
      await expect(page.getByRole("menuitem", { name: "Move to trash" })).toBeDisabled();
      await page.keyboard.press("Escape");
    } finally { deleteGate.resolve(); deleteGate = undefined; }
    await expect(page.getByText("The operation failed. Try again.")).toBeVisible();
    failDelete = false;
    await (await openTrash()).getByRole("button", { name: "Move to trash" }).click();
    await expect(page.getByText("Select a file from the sidebar to view its content.")).toBeVisible();
    await expect(buttons(file)).toHaveCount(0);
    expect((await tool("list", { dir: "" })).entries).not.toContainEqual(rootEntry);

    const binary = Buffer.alloc(2 * 1024 * 1024, 0xa5);
    const upload = page.waitForResponse(response => response.request().method() === "POST" && new URL(response.url()).pathname.endsWith("/file"));
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Upload file", exact: true }).click();
    await (await chooser).setFiles({ name: "binary.bin", mimeType: "application/octet-stream", buffer: binary });
    expect((await upload).status()).toBe(200);
    await open("binary.bin");
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download file" }).click();
    const downloaded = await download;
    expect(downloaded.suggestedFilename()).toBe("binary.bin");
    expect(Buffer.from(await Bun.file((await downloaded.path())!).arrayBuffer())).toEqual(binary);

    const rootUrl = new URL(path, instance.origin);
    await page.goto(rootUrl.href);
    await open("folder");
    const folderUrl = new URL(`${rootUrl.pathname}/folder`, rootUrl);
    await expect(page).toHaveURL(folderUrl.href);
    await open("sub");
    const subUrl = new URL(`${folderUrl.pathname}/sub`, folderUrl);
    await expect(page).toHaveURL(subUrl.href);
    await page.reload();
    await expect(page.getByText("Only part of this directory is shown.")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(folderUrl.href);
    await expect(buttons("sub")).toBeVisible();

    for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) {
      await page.evaluate(({ language, theme }) => {
        localStorage.setItem("chrona.web.language", language);
        localStorage.setItem("chrona.theme", theme);
      }, { language, theme });
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", language);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(buttons("binary.bin")).toBeVisible();
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        await expect(page.getByRole("button", { name: language === "en" ? "Upload file" : "上传文件", exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      }
    }
    expect((await server.stop()).code).toBe(0);
  } finally { await instance.dispose(); }
});
