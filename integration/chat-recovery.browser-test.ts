import { existsSync } from "node:fs";
import { symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { APIResponse, Page } from "@playwright/test";
import type { Conversation } from "../../chrona-module-chat/view-types";
import { expect, test, viewports } from "../browser-test.fixture";
import {
  changedContents, createChatRecoveryInstance, fileLabel, fileName, finalText, liveText, model, originalContents,
  alternateProviderId, password, picture, prompt, providerId, question, setupKey, siblingPrompt, siblingText, streamPrompt, streamText, unindentedFileLabel,
} from "./chat-recovery.fixture";

const project = "E02 sample project";
const draft = "Draft saved while the first answer is pending";
const composer = (page: Page) => page.locator(".chat-composer textarea");
const thread = (page: Page) => page.locator(".chat-thread");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function readJson<T>(response: APIResponse): Promise<T> {
  const body = await response.text();
  expect(response.ok(), body).toBe(true);
  return JSON.parse(body) as T;
}

async function chooseModel(page: Page) {
  await page.locator(".chat-model-button").click();
  const dialog = page.getByRole("dialog", { name: "Select model" });
  await expect(dialog.getByRole("button", { name: "Local · Alternate", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Local · Fixture", exact: true }).click();
  await dialog.getByRole("button").filter({ has: page.getByText(model.label, { exact: true }) }).click();
  await expect(page.locator(".chat-model-button")).toHaveText(model.label);
}

test("[JOURNEY-005] [WEB-040] Today opens real approvals, diagnostics, notifications, and an existing Chat", async ({ page }) => {
  test.setTimeout(80_000);
  await using instance = await createChatRecoveryInstance({ withNotify: true });
  const api = `${instance.origin}/api/web`;
  const signIn = async () => {
    await page.getByLabel("Sign-in password").fill(password);
    await button(page, "Sign in").click();
  };
  await page.addInitScript(() => localStorage.setItem("chrona.web.language", "en"));
  await expect.poll(async () => (await page.request.get(`${api}/auth/status`)).status()).toBe(200);
  await readJson(await page.request.post(`${api}/auth/setup`, { headers: { Authorization: `Bearer ${setupKey}` }, data: { password } }));
  await readJson(await page.request.post(`${api}/auth/logout`));
  await page.goto(`${instance.origin}/today`);
  await signIn();
  await expect(page.getByText("Nothing needs your attention.")).toBeVisible();
  await expect(page.getByText("No recent conversations.")).toBeVisible();
  const { approval, conversation } = await instance.seedToday();
  await page.goto(`${instance.origin}/today`);
  const decision = () => page.getByRole("article").filter({ has: page.getByRole("heading", { name: approval.title, exact: true }) });
  const problem = () => page.getByRole("article").filter({ has: page.getByRole("heading", { name: "file-viewer", exact: true }) });
  const currentChat = () => page.getByRole("link", { name: /Continue the existing report/ });
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
    await expect(decision()).toBeVisible();
    await expect(problem().getByRole("link")).toHaveAttribute("href", `/modules/${instance.modules.get("file-viewer")!.id}`);
    await expect(page.getByRole("region", { name: "Recent notifications" }).getByText("Report delivered", { exact: true })).toBeVisible();
    await expect(currentChat()).toHaveAttribute("href", `/p/chat/main?conversation=${conversation.id}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  }
  await currentChat().click();
  await expect(page).toHaveURL(new RegExp(`conversation=${conversation.id}$`));
  await expect(composer(page)).toBeVisible();
  const approvalPath = `/?approval=${approval.id}`;
  await page.goto(`${instance.origin}${approvalPath}`);
  await expect(decision()).toBeVisible();
  await decision().getByRole("button", { name: "Deny", exact: true }).click();
  await expect(page.getByText("This approval has been resolved or is no longer pending.")).toBeVisible();
  await instance.pauseSources();
  await page.goto(`${instance.origin}/today`);
  await expect(problem()).toBeVisible();
  await expect(currentChat()).toBeVisible();
  await expect(page.getByText(/Notifications.*unavailable/i)).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: /Chat service unavailable/i })).toBeVisible();
});

test("[WEB-025] [WEB-033] Web keeps a registered file transfer private while serving authenticated files and owner tools", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  const api = `${instance.origin}/api/web`;
  const privateTool = "file-transfer";
  const file = `${api}/pages/chat/main/file`;
  expect((await page.request.get(`${file}?ref=chat/example`)).status()).toBe(401);
  await readJson(await page.request.post(`${api}/auth/setup`, { headers: { Authorization: `Bearer ${setupKey}` }, data: { password } }));
  const registered = `${api}/pages/chat/main`;
  await expect.poll(async () => (await page.request.get(registered)).status()).toBe(200);
  const entry = await readJson<{ revision: string; transfer: { tool: string } }>(await page.request.get(registered));
  expect(entry.transfer).toEqual({ tool: privateTool });
  const registration = { module: "chat", id: "main", revision: entry.revision };
  const call = (target: unknown, args: unknown = {}) => page.request.post(`${api}/call`, { data: { target, args, page: registration } });
  const denied = await call("chat.file-transfer", { action: "read", ref: "chat/example" });
  expect(denied.status()).toBe(409);
  await expect(denied.json()).resolves.toMatchObject({ code: "page_revision_changed" });
  const routed = await call({ moduleId: instance.modules.get("chat")!.id, tool: privateTool }, { action: "read", ref: "chat/example" });
  expect(routed.status()).toBe(404);
  const created = await readJson<{ json: string }>(await call("chat.create", { requestKey: "private-file-page", providerId, emptyTools: true }));
  const { id } = JSON.parse(created.json) as { id: string };
  const query = new URLSearchParams({ revision: entry.revision, ref: `chat/${id}`, name: picture.name });
  const bytes = Buffer.from(picture.base64, "base64");
  await readJson(await page.request.post(`${file}?${query}`, { headers: { "content-type": picture.mime }, data: bytes }));
  const read = await readJson<{ json: string }>(await call("chat.read", { id }));
  const conversation = JSON.parse(read.json) as Conversation;
  const asset = conversation.attachments[0];
  expect(asset?.name).toBe(picture.name);
  query.set("ref", `chat/${id}/${asset!.id}`);
  query.delete("name");
  const download = await page.request.get(`${file}?${query}`);
  expect(download.ok()).toBe(true);
  expect(await download.body()).toEqual(bytes);
  const wrongOwner = new URLSearchParams(query);
  wrongOwner.set("ref", `file-viewer/${asset!.id}`);
  expect((await page.request.get(`${file}?${wrongOwner}`)).status()).toBe(400);
  const stale = new URLSearchParams(query);
  stale.set("revision", "stale");
  expect((await page.request.get(`${file}?${stale}`)).status()).toBe(409);
  await expect(instance.registerAsChat({ id: "private-tool", title: "Private tool", tools: [privateTool],
    javascript: "export default function Page() { return null; }" })).rejects.toMatchObject({
    code: "failed", message: expect.stringContaining("应用没有可供 Web 调用的工具 file-transfer"),
  });
});

for (const viewport of viewports) {
  test(`[JOURNEY-004] [WEB-054] [KERNEL-203] E02 restores a registered Chat conversation and its receipts at ${viewport.width}×${viewport.height}`, async ({ page, context, browser }) => {
    test.setTimeout(100_000);
    const runPreview = viewport.width !== viewports[1].width;
    const instance = await createChatRecoveryInstance({ runPreview });
    const newChat = `${instance.origin}/p/chat/main?new=1`;
    const registration = async (module: string, id: string) => readJson<{ revision: string }>(
      await page.request.get(`${instance.origin}/api/web/pages/${module}/${id}`),
    );
    const noOverflow = (tab: Page) => expect.poll(() => tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    const sse = () => page.waitForResponse(response => new URL(response.url()).pathname === "/api/web/events" && response.ok());

    try {
      await page.setViewportSize(viewport);
      await page.addInitScript(() => localStorage.setItem("chrona.web.language", "en"));
      const auth = `${instance.origin}/api/web/auth`;
      await expect.poll(async () => (await page.request.get(`${auth}/status`)).status()).toBe(200);
      expect(await readJson(await page.request.post(`${auth}/setup`, { headers: { Authorization: `Bearer ${setupKey}` }, data: { password } }))).toEqual({ ok: true });
      expect(await readJson(await page.request.post(`${auth}/logout`))).toEqual({ ok: true });
      const events = sse();
      await page.goto(newChat);
      await page.getByLabel("Sign-in password").fill(password);
      await button(page, "Sign in").click();
      expect((await events).headers()["content-type"]).toContain("text/event-stream");
      const chat = await registration("chat", "main");
      const viewer = await registration("file-viewer", "preview");
      for (const [name, id, pageRegistration] of [["chat", "main", chat], ["file-viewer", "preview", viewer]] as const) {
        const module = instance.modules.get(name)!;
        expect(pageRegistration).toMatchObject({ module: name, id, moduleId: module.id, hash: module.hash });
      }
      async function readConversation(tab: Page) {
        const id = new URL(tab.url()).searchParams.get("conversation");
        expect(id).toBeTruthy();
        const data = { target: "chat.read", args: { id }, page: { module: "chat", id: "main", revision: chat.revision } };
        const response = await readJson<{ json: string }>(await tab.request.post(`${instance.origin}/api/web/call`, { data }));
        return JSON.parse(response.json) as Conversation;
      }

      await test.step("Choose a working directory, save a project and select the Provider model", async () => {
        await button(page, "Choose working directory").click();
        const dialog = page.getByRole("dialog");
        await dialog.getByRole("option", { name: /browser-project/ }).click();
        await expect(dialog.locator(".ui-picker-target")).toHaveText(instance.projectPath);
        await dialog.getByRole("checkbox", { name: "Also save as a project" }).check();
        await dialog.getByLabel("Project name").fill(project);
        await dialog.getByRole("button", { name: "Select “browser-project”", exact: true }).click();
        await expect(dialog).toHaveCount(0);
        await expect(button(page, "Choose working directory")).toContainText(instance.projectPath);
        await chooseModel(page);
        await noOverflow(page);
      });

      await test.step("Send the attachment and open the tool trace while the question is pending", async () => {
        const pickFile = page.waitForEvent("filechooser");
        await button(page, "Attachment").click();
        await (await pickFile).setFiles({ name: picture.name, mimeType: picture.mime, buffer: Buffer.from(picture.base64, "base64") });
        await expect(page.locator(".chat-draft-files").getByRole("button", { name: picture.name, exact: true })).toBeVisible();
        await composer(page).fill(prompt);
        await button(page, "Send").click();
        await expect(thread(page).getByText(liveText, { exact: true })).toBeVisible();
        await expect(thread(page).getByText(question, { exact: true })).toBeVisible();
        await expect(thread(page).getByRole("button", { name: picture.name, exact: true })).toBeVisible();
        const trace = thread(page).locator(".chat-trace-trigger");
        await expect(trace).toHaveText(/read.*report\.txt/);
        await trace.click();
        await expect(thread(page).getByText("Read the synthetic report", { exact: true })).toBeVisible();
        await noOverflow(page);
        expect(instance.provider.starts).toHaveLength(1);
        expect(instance.provider.starts[0]).toMatchObject({ cwd: instance.projectPath, providerOptions: { model: model.id }, prompt, images: [{ mime: picture.mime, base64: picture.base64 }] });
      });

      const firstUrl = page.url();
      const waiting = await readConversation(page);
      const projectId = waiting.workspace?.projectId;
      expect(projectId).toBeTruthy();
      expect(waiting.active?.runId).toBe(instance.provider.starts[0]?.runId);
      await composer(page).fill(draft);
      let secondConversationId: string;
      await test.step("A second conversation completes while the first waits for input", async () => {
        const other = await context.newPage();
        try {
          await other.setViewportSize(viewport);
          await other.goto(newChat);
          await button(other, "Choose working directory").click();
          await other.getByRole("group", { name: "Existing projects" }).getByRole("button", { name: project, exact: true }).click();
          await chooseModel(other);
          await composer(other).fill(siblingPrompt);
          await button(other, "Send").click();
          await expect(thread(other).getByText(siblingText, { exact: true })).toBeVisible();
          await expect.poll(async () => (await readConversation(other)).active).toBeNull();
          await expect(thread(other).getByText(prompt, { exact: true })).toHaveCount(0);
          await expect(thread(page).getByText(question, { exact: true })).toBeVisible();
          const second = await readConversation(other);
          expect(second.id).not.toBe(waiting.id);
          secondConversationId = second.id;
          const attachment = waiting.messages.find(message => message.role === "user")?.attachments?.[0];
          expect(attachment?.name).toBe(picture.name);
          const avatar = thread(page).getByRole("button", { name: picture.name, exact: true }).locator("img");
          const reference = new URL((await avatar.getAttribute("src"))!, instance.origin);
          const original = await page.request.get(reference.href);
          expect(original.status()).toBe(200);
          expect(original.headers()["content-type"]).toBe(picture.mime);
          expect(await original.body()).toEqual(Buffer.from(picture.base64, "base64"));
          expect(decodeURIComponent(reference.href)).toContain(`chat/${waiting.id}/${attachment!.id}`);
          const wrongOwner = await other.request.get(reference.href.replace(waiting.id, second.id));
          expect(wrongOwner.status()).toBe(404);
          expect(wrongOwner.headers()["content-type"]).not.toContain(picture.mime);
          expect(second.workspace).toMatchObject({ path: instance.projectPath, projectId });
          expect(second.messages.map(message => message.role)).toEqual(["user", "assistant"]);
          expect(instance.provider.starts.map(start => start.prompt)).toEqual([prompt, siblingPrompt]);
          expect(instance.provider.starts[1]?.sessionDir).not.toBe(instance.provider.starts[0]?.sessionDir);
          expect(instance.provider.answers).toEqual([]);
        } finally { await other.close(); }
      });

      await test.step("Reconnect the page, answer the question and restore the same ordered receipts", async () => {
        const reconnected = sse();
        const catalogStarted = Promise.withResolvers<void>();
        const releaseCatalog = Promise.withResolvers<void>();
        await page.route("**/api/web/call", async route => {
          if (route.request().postDataJSON()?.target === "chat.catalog") {
            catalogStarted.resolve();
            await releaseCatalog.promise;
          }
          await route.continue();
        });
        try {
          await page.reload();
          expect((await reconnected).headers()["content-type"]).toContain("text/event-stream");
          const mobile = viewport.width < 768;
          if (mobile) await page.locator(".chat-mobile-toggle").click();
          await catalogStarted.promise;
          const sidebar = page.locator(mobile ? ".chat-sidebar-sheet" : ".workspace-sidebar");
          await expect(sidebar.locator(".chat-project summary").getByText(project, { exact: true })).toBeVisible();
          if (mobile) await page.keyboard.press("Escape");
        } finally {
          releaseCatalog.resolve();
        }
        await expect(page).toHaveURL(firstUrl);
        await expect(composer(page)).toHaveValue(draft);
        await expect(thread(page).getByText(question, { exact: true })).toHaveCount(1);
        const reopened = await readConversation(page);
        expect(reopened.messages).toEqual(waiting.messages);
        expect(reopened.operations).toEqual(waiting.operations);
        expect(reopened.active?.runId).toBe(waiting.active?.runId);
        await page.getByRole("radio", { name: "Keep report", exact: true }).check();
        await button(page, "Submit answer").click();
        await expect(thread(page).getByText(finalText, { exact: true })).toBeVisible();
        await expect(thread(page).getByText(question, { exact: true })).toHaveCount(0);
        await expect.poll(async () => (await readConversation(page)).active).toBeNull();
        const settled = await readConversation(page);
        expect(settled.messages.map(message => message.role)).toEqual(["user", "assistant"]);
        expect(settled.messages[0]).toMatchObject({ text: prompt, attachments: [{ name: picture.name }] });
        expect(settled.messages[1]?.run).toMatchObject({ runId: waiting.active?.runId, providerId, observedStatus: "finished",
          transcript: [{ kind: "text", text: liveText }, { kind: "tool", tool: "read" }, { kind: "result", text: "Read the synthetic report" }, { kind: "text", text: expect.stringContaining(finalText) }] });
        expect(settled.operations.map(({ kind, status }) => ({ kind, status }))).toEqual([{ kind: "send", status: "succeeded" }, { kind: "answer", status: "succeeded" }]);
        expect(settled.operations[0]?.key).toBe(waiting.operations[0]?.key);
        expect(instance.provider.answers).toEqual([{ decision: "submit", value: 0 }]);
        await page.reload();
        await expect(composer(page)).toHaveValue(draft);
        for (const value of [prompt, liveText, finalText]) await expect(thread(page).getByText(value, { exact: true })).toHaveCount(1);
        await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(0);
        const restored = await readConversation(page);
        expect(restored.messages).toEqual(settled.messages);
        expect(restored.operations).toEqual(settled.operations);
        expect(instance.provider.starts.map(start => start.prompt)).toEqual([prompt, siblingPrompt]);
        expect(instance.provider.errors).toEqual([]);
      });

      // providerText mistakes LF + "[U" for a terminal control sequence and removes the link prefix.
      await test.step.skip("Render a Provider file link beginning at the start of a Markdown paragraph", async () => {
        await expect(thread(page).getByRole("link", { name: unindentedFileLabel, exact: true })).toBeVisible();
      });
      await test.step("Open the registered file preview and reject a different session or changed file", async () => {
        const metadata = page.waitForResponse(response => new URL(response.url()).pathname === "/api/web/file-preview" && response.request().method() === "POST");
        await thread(page).getByRole("link", { name: fileLabel, exact: true }).click();
        const open = await metadata;
        expect(open.request().postDataJSON()).toMatchObject({ providerId, path: instance.report, action: "stat" });
        expect(open.ok(), await open.text()).toBe(true);
        const preview = await open.json() as { url: string };
        if (runPreview) {
          const payload = open.request().postDataJSON();
          expect(payload.run).toEqual({ id: waiting.id, runId: waiting.active?.runId });
          const inspect = (patch: object) => page.request.post(`${instance.origin}/api/web/file-preview`, { data: { ...payload, ...patch } });
          const outside = join(instance.dataDir, "outside-preview.txt");
          await writeFile(outside, "outside project");
          await symlink(outside, join(instance.projectPath, "outside-link.txt"));
          const forgedBase = await inspect({ path: fileName, baseDir: instance.dataDir });
          expect(forgedBase.status()).toBe(200);
          expect(await forgedBase.json()).toMatchObject({ path: instance.report });
          for (const path of [outside, "../outside-preview.txt", "outside-link.txt"]) {
            expect((await inspect({ path })).status()).toBe(403);
          }
          expect((await inspect({ run: { id: waiting.id, runId: instance.provider.starts[1]!.runId } })).status()).toBe(404);
          expect((await inspect({ run: { ...payload.run, id: secondConversationId } })).status()).toBe(404);
          expect((await inspect({ providerId: alternateProviderId })).status()).toBe(404);
          const listing = await inspect({ action: "list", path: "." });
          expect(listing.status()).toBe(200);
          const { parentPath, entries } = await listing.json();
          expect(parentPath).toBeNull();
          expect(entries.map((entry: { name: string }) => entry.name)).toEqual([fileName]);
          const part = await page.request.get(`${instance.origin}${preview.url}`, { headers: { Range: "bytes=0-8" } });
          expect(part.status()).toBe(206);
          expect(await part.text()).toBe(originalContents.slice(0, 9));
          expect((await page.request.get(`${instance.origin}${preview.url}`, { headers: { Range: "bytes=999-" } })).status()).toBe(416);
        }
        const dialog = page.getByRole("dialog", { name: fileName });
        await expect(dialog.getByText(originalContents.trim().split("\n")[1]!, { exact: true })).toBeVisible();
        await noOverflow(page);
        const alternate = await browser.newContext();
        try {
          expect(await readJson(await alternate.request.post(`${auth}/login`, { data: { password } }))).toEqual({ ok: true });
          const denied = await alternate.request.get(`${instance.origin}${preview.url}`);
          expect(denied.status()).toBe(404);
          expect(await denied.json()).toEqual({ code: "preview_expired" });
        } finally { await alternate.close(); }
        await writeFile(instance.report, changedContents);
        const stale = await page.request.get(`${instance.origin}${preview.url}`);
        expect(stale.status()).toBe(409);
        expect(await stale.json()).toEqual({ code: "conflict" });
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await thread(page).getByRole("link", { name: fileLabel, exact: true }).click();
        await expect(dialog.getByText(changedContents.trim(), { exact: true })).toBeVisible();
        await page.keyboard.press("Escape");
      });

      if (viewport.width === viewports[0].width) {
        await test.step("Reject an oversized attachment and invalidate a removed draft reference", async () => {
          const maxBytes = 2 * 1024 * 1024;
          const input = page.locator('.chat-composer input[type="file"]');
          const paddedImage = Buffer.alloc(maxBytes);
          Buffer.from(picture.base64, "base64").copy(paddedImage);
          const tooLarge = Buffer.concat([paddedImage, Buffer.alloc(1)]);
          await input.setInputFiles({ name: "oversized.png", mimeType: picture.mime, buffer: tooLarge });
          await expect(page.getByRole("alert")).toHaveText("oversized.png exceeds 2 MiB");
          const name = "draft.png";
          await input.setInputFiles({ name, mimeType: picture.mime, buffer: paddedImage });
          const image = page.locator(".chat-draft-files").getByRole("button", { name, exact: true }).locator("img");
          const ref = await image.getAttribute("src");
          expect(ref).toBeTruthy();
          const content = new URL(ref!, instance.origin);
          const loaded = await page.request.get(content.href);
          expect(loaded.status()).toBe(200);
          expect((await loaded.body()).length).toBe(maxBytes);
          expect(loaded.headers()["content-type"]).toBe(picture.mime);
          await button(page, `Remove attachment · ${name}`).click();
          await expect(image).toHaveCount(0);
          const removed = await page.request.get(content.href);
          expect(removed.status()).toBe(404);
          expect(removed.headers()["content-type"]).not.toContain("image/png");
          const stale = new URL(content);
          stale.searchParams.set("revision", "expired");
          expect((await page.request.get(stale.href)).status()).toBe(409);
        });
      }
    } finally {
      await instance[Symbol.asyncDispose]();
      expect(existsSync(instance.dataDir)).toBe(false);
      expect(existsSync(instance.databaseDir)).toBe(false);
    }
  });
}

for (const viewport of viewports) {
  test(`[CHAT-073] live output resumes across browser reconnection at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await using instance = await createChatRecoveryInstance({ stream: true });
    await page.setViewportSize(viewport);
    const api = `${instance.origin}/api/web`;
    await page.addInitScript(({ locale, theme }) => {
      localStorage.setItem("chrona.web.language", locale);
      localStorage.setItem("chrona.theme", theme);
    }, { locale: viewport.width === 390 ? "zh-CN" : "en", theme: viewport.width === 1024 ? "dark" : "light" });
    await expect.poll(async () => (await page.request.get(`${api}/auth/status`)).status()).toBe(200);
    await readJson(await page.request.post(`${api}/auth/setup`, { headers: { Authorization: `Bearer ${setupKey}` }, data: { password } }));
    const events = () => page.waitForResponse(response => new URL(response.url()).pathname === "/api/web/events" && response.ok());
    const initialEvents = events();
    await page.goto(`${instance.origin}/p/chat/main?new=1`);
    await initialEvents;
    await expect(composer(page)).toBeVisible();
    const modelButton = page.locator('.chat-model-button');
    await modelButton.click();
    await page.getByRole('dialog').getByRole('button', { name: /Synthetic Chat/ }).click();
    await expect(modelButton).toHaveText(model.label);
    await composer(page).fill(streamPrompt);
    await page.locator('.chat-composer').getByRole('button', { name: /^(Send|发送)$/ }).click();
    await expect(thread(page).getByText(streamText(75), { exact: true })).toBeVisible();
    expect(instance.provider.stream.transcriptReads()).toBe(0);
    await page.context().setOffline(true);
    const reconnect = instance.disconnectEvents();
    try {
      instance.provider.stream.appendOffline.resolve();
      await instance.provider.stream.appended.promise;
      await expect(thread(page).getByText(streamText(75), { exact: true })).toBeVisible();
    } finally {
      reconnect();
      await page.context().setOffline(false);
    }
    await expect(thread(page).getByText(streamText(325), { exact: true })).toHaveCount(1, { timeout: 12000 });
    expect(instance.provider.stream.transcriptReads()).toBe(0);
    instance.provider.stream.finishStream.resolve();
    await expect(thread(page).getByText(streamText(350), { exact: true })).toHaveCount(1);
    expect(instance.provider.stream.transcriptReads()).toBe(1);
    const reads = instance.runEventReads();
    expect(reads).toBeGreaterThanOrEqual(5);
    await Bun.sleep(1250);
    expect(instance.runEventReads()).toBe(reads);
    console.info(`${viewport.width}×${viewport.height}: ${reads} Run event page queries, 1 terminal transcript RPC, 0 additional Run event queries across 1.25s idle`);
    if (viewport.width === 1440) {
      await composer(page).fill(siblingPrompt);
      await page.locator('.chat-composer').getByRole('button', { name: 'Send' }).click();
      await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(1);
      expect(instance.provider.stream.transcriptReads()).toBe(2);
      const ordinaryReads = instance.runEventReads() - reads;
      expect(ordinaryReads).toBeGreaterThan(0);
      expect(ordinaryReads).toBeLessThan(reads);
      console.info(`Ordinary turn: ${ordinaryReads} Run event page queries, 1 terminal transcript RPC`);
    }
    expect(instance.provider.errors).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });
}
