import { existsSync } from "node:fs";
import { symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { button, chooseModel, composer, openFreshChat, readJson, thread } from "./chat-page.fixture";
import { piTranscript } from "../../chrona-provider-kit/src/drivers/pi/adapter/pi-transcript";
import type { Conversation } from "../../chrona-module-chat/view-types";
import { expect, test, viewports } from "../browser-test.fixture";
import {
  changedContents, createChatRecoveryInstance, delayedPrompt, fileLabel, fileName, finalText, liveText, model, originalContents,
  alternateProviderId, password, picture, prompt, providerId, question, setupKey, siblingPrompt, siblingText, streamPrompt, streamText, stopPrompt, failurePrompt, liveTracePrompt, tracePrompt, unindentedFileLabel,
} from "./chat-recovery.fixture";

const project = "E02 sample project";
const draft = "Draft saved while the first answer is pending";


test('[CHAT-050] [WEB-023] [WEB-037] acknowledged send shows a waiting indicator until first output', async ({ page }, testInfo) => {
  await using instance = await createChatRecoveryInstance({ stream: true });
  await openFreshChat(page, instance.origin);
  const waiting = thread(page).getByRole('status').filter({ hasText: 'Preparing a reply…' });
  try {
    await composer(page).fill(delayedPrompt);
    await button(page, 'Send').click();
    await expect(waiting).toBeInViewport();
    await expect(thread(page).getByText('Sending…')).toHaveCount(0);
    await expect(button(page, 'Stop run')).toBeEnabled();
    await expect(waiting.locator('.chat-pulse')).toHaveCSS('animation-name', 'chat-working');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(waiting.locator('.chat-pulse')).toHaveCSS('animation-name', 'none');
    await page.screenshot({ path: testInfo.outputPath('waiting.png') });
  } finally { instance.provider.stream.finishStream.resolve(); }
  await expect(thread(page).getByText(siblingText)).toBeVisible();
  await expect(waiting).toHaveCount(0);
  expect(await instance.pageInvocationCount()).toBe(0);
});

for (const target of ["chat.create", "chat.execute"]) {
  test(`[CHAT-050] editing during ${target} keeps the next draft and starts only one Run`, async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    await openFreshChat(page, instance.origin);
    const release = Promise.withResolvers<void>();
    let requests = 0;
    await page.route("**/api/web/call", async route => {
      const call = route.request().postDataJSON();
      if (call.target === target) {
        requests++;
        await release.promise;
      }
      await route.continue();
    });
    try {
      await composer(page).fill(siblingPrompt);
      await composer(page).press("Enter");
      await expect.poll(() => requests).toBe(1);
      await expect(thread(page).getByText(siblingPrompt, { exact: true })).toHaveCount(1);
      await expect(thread(page).getByRole('article', { name: 'Assistant' }).getByRole('status').filter({ hasText: 'Sending…' })).toBeInViewport();
      await expect(button(page, 'Stop run')).toHaveCount(0);
      await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(0);
      await composer(page).fill(draft);
      await expect(button(page, "Send")).toBeDisabled();
      await expect(composer(page)).toHaveValue(draft);
    } finally { release.resolve(); }
    await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(1);
    await page.reload();
    await expect(thread(page).getByText(siblingPrompt, { exact: true })).toHaveCount(1);
    await expect(composer(page)).toHaveValue(draft);
    expect(requests).toBe(1);
    expect(instance.provider.starts.map(start => start.prompt)).toEqual([siblingPrompt]);
  });
}

test("[CHAT-050] lost create response recovers the original conversation and draft without sending", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  let created: string | undefined;
  await page.route("**/api/web/call", async route => {
    if (created || route.request().postDataJSON().target !== "chat.create") return route.continue();
    const response = await readJson<{ json: string }>(await route.fetch());
    created = JSON.parse(response.json).id;
    await route.abort("failed");
  });
  await composer(page).fill(siblingPrompt);
  await composer(page).press("Enter");
  await expect(button(page, "Check original request")).toBeVisible();
  await page.reload();
  await button(page, "Check original request").click();
  expect(created).toBeTruthy();
  await expect(page).toHaveURL(new RegExp(`conversation=${created}$`));
  await expect(composer(page)).toHaveValue(siblingPrompt);
  expect(instance.provider.starts).toHaveLength(0);
});

test("[CHAT-049] [CHAT-050] a late send receipt cannot take over another conversation or its draft", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const release = Promise.withResolvers<void>();
  let pending = false;
  await page.route("**/api/web/call", async route => {
    if (route.request().postDataJSON().target === "chat.execute") {
      pending = true;
      await release.promise;
    }
    await route.continue();
  });
  const receipt = page.waitForResponse(response => response.url().endsWith("/api/web/call") && response.request().postDataJSON().target === "chat.execute");
  let original: string;
  try {
    await composer(page).fill(siblingPrompt);
    await composer(page).press("Enter");
    await expect.poll(() => pending).toBe(true);
    original = page.url();
    await button(page, "New conversation").click();
    await expect(page).not.toHaveURL(original);
    await composer(page).fill(draft);
  } finally { release.resolve(); }
  expect((await receipt).ok()).toBe(true);
  await expect.poll(() => instance.provider.starts.length).toBe(1);
  await expect(composer(page)).toHaveValue(draft);
  await expect(thread(page).getByText(siblingPrompt, { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(composer(page)).toHaveValue(draft);
  await page.goto(original);
  await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(1);
  await expect(composer(page)).toHaveValue("");
});

test("[CHAT-050] rejected send restores the text, removes the preview and allows one retry", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  let attempts = 0;
  await page.route("**/api/web/call", async route => {
    if (route.request().postDataJSON().target === "chat.execute" && ++attempts === 1) {
      return route.fulfill({ status: 400, json: { message: "Rejected by fixture" } });
    }
    await route.continue();
  });
  await composer(page).fill(siblingPrompt);
  await composer(page).press("Enter");
  await expect(page.getByRole("alert")).toContainText("Rejected by fixture");
  await expect(composer(page)).toHaveValue(siblingPrompt);
  await expect(thread(page).getByText(siblingPrompt, { exact: true })).toHaveCount(0);
  expect(instance.provider.starts).toHaveLength(0);
  await button(page, "Send").click();
  await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(1);
  await expect(thread(page).getByText(siblingPrompt, { exact: true })).toHaveCount(1);
  await expect(composer(page)).toHaveValue("");
  expect(attempts).toBe(2);
  expect(instance.provider.starts).toHaveLength(1);
});

test("[CHAT-049] [CHAT-050] switching away during streaming isolates drafts and resumes the original output", async ({ page }) => {
  await using instance = await createChatRecoveryInstance({ stream: true });
  const stream = instance.provider.stream;
  try {
    await openFreshChat(page, instance.origin);
    await composer(page).fill(streamPrompt);
    await composer(page).press("Enter");
    await stream.initialOutput.promise;
    await expect(thread(page).getByText(streamText(75), { exact: true })).toBeVisible();
    const original = page.url();
    await composer(page).fill(draft);
    await button(page, "New conversation").click();
    await expect(composer(page)).toHaveValue("");
    await composer(page).fill("Only in the new conversation");
    stream.appendOffline.resolve();
    await stream.appended.promise;
    await expect(thread(page).getByText(/word1 /)).toHaveCount(0);
    await expect(composer(page)).toHaveValue("Only in the new conversation");
    await page.locator(".workspace-sidebar").getByText(streamPrompt, { exact: true }).click();
    await expect(page).toHaveURL(original);
    const resumed = thread(page).getByText(streamText(325), { exact: true });
    await expect.soft(resumed, "catch up without reloading").toHaveCount(1, { timeout: 12_000 });
    await expect(composer(page)).toHaveValue(draft);
    await page.reload();
    await expect(resumed).toHaveCount(1, { timeout: 12_000 });
    await expect(composer(page)).toHaveValue(draft);
    stream.finishStream.resolve();
    await expect(thread(page).getByText(streamText(350), { exact: true })).toHaveCount(1, { timeout: 12_000 });
    await expect(composer(page)).toHaveValue(draft);
    await button(page, "New conversation").click();
    await expect(composer(page)).toHaveValue("Only in the new conversation");
    expect(instance.provider.starts).toHaveLength(1);
  } finally {
    stream.appendOffline.resolve();
    stream.finishStream.resolve();
  }
});

test("[CHAT-050] composing Enter and Shift+Enter do not create a conversation", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const calls: string[] = [];
  page.on("request", request => {
    if (request.url().endsWith("/api/web/call")) calls.push(request.postDataJSON().target);
  });
  await composer(page).fill("输入法");
  await composer(page).dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await composer(page).press("Shift+Enter");
  await composer(page).pressSequentially("second line");
  await expect(composer(page)).toHaveValue("输入法\nsecond line");
  await page.reload();
  await expect(composer(page)).toHaveValue("输入法\nsecond line");
  expect(calls).not.toContain("chat.create");
  expect(calls).not.toContain("chat.execute");
});

for (const [edit, next] of [["unchanged", ""], ["different", draft], ["identical", siblingPrompt]] as const) {
  test(`[CHAT-049] [CHAT-050] lost send response: reload restores the ${edit} draft correctly`, async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    await openFreshChat(page, instance.origin);
    const release = Promise.withResolvers<void>();
    let sends = 0;
    let blockReads = false;
    const lost = Promise.withResolvers<void>();
    await page.route("**/api/web/call", async route => {
      const { target } = route.request().postDataJSON();
      if (blockReads && target === "chat.read") return route.abort("failed");
      if (target !== "chat.execute") return route.continue();
      sends++;
      await release.promise;
      blockReads = true;
      await readJson(await route.fetch());
      await route.abort("failed");
      lost.resolve();
    });
    try {
      await composer(page).fill(siblingPrompt);
      await composer(page).press("Enter");
      await expect.poll(() => sends).toBe(1);
      await expect(composer(page)).toHaveValue("");
      if (next) await composer(page).fill(next);
      await expect(composer(page)).toHaveValue(next);
    } finally { release.resolve(); }
    await lost.promise;
    await expect(page.getByRole("alert").filter({ hasText: /^Failed to fetch$/ })).toBeVisible();
    page.once("framenavigated", () => { blockReads = false; });
    await page.reload();
    await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(1);
    await expect(thread(page).getByText(siblingPrompt, { exact: true })).toHaveCount(1);
    expect(sends).toBe(1);
    expect(instance.provider.starts).toHaveLength(1);
    await expect(composer(page)).toHaveValue(next);
  });
}

async function sendText(page: Page, text: string) {
  await composer(page).fill(text);
  await button(page, "Send").click();
}

for (const [change, before, after] of [["type", "", draft], ["replace", prompt, draft], ["clear", prompt, ""]] as const) {
  test(`[CHAT-050] ${change} text while the first attachment creates a conversation`, async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    await openFreshChat(page, instance.origin);
    const release = Promise.withResolvers<void>();
    let creating = false;
    await page.route("**/api/web/call", async route => {
      if (route.request().postDataJSON().target === "chat.create") {
        creating = true;
        await release.promise;
      }
      await route.continue();
    });
    try {
      await composer(page).fill(before);
      const chooser = page.waitForEvent("filechooser");
      await button(page, "Attachment").click();
      await (await chooser).setFiles({ name: picture.name, mimeType: picture.mime, buffer: Buffer.from(picture.base64, "base64") });
      await expect.poll(() => creating).toBe(true);
      await composer(page).fill(after);
      await expect(composer(page)).toHaveValue(after);
    } finally { release.resolve(); }
    const preview = page.locator(".chat-draft-files").getByRole("button", { name: picture.name, exact: true });
    await expect(preview).toBeVisible();
    await expect.soft(composer(page), "latest text belongs with the attachment").toHaveValue(after);
    await page.reload();
    await expect(preview).toBeVisible();
    await expect.soft(composer(page), "reload keeps the latest text").toHaveValue(after);
    await button(page, "New conversation").click();
    await expect(composer(page), "no leftover text in the next conversation").toHaveValue("");
    expect(instance.provider.starts).toHaveLength(0);
  });
}

test.describe("[CHAT-020] attachment lifecycle", () => {
  const pending = (page: Page, name: string) => page.locator(".chat-draft-files").getByRole("button", { name, exact: true });
  async function attach(page: Page, ...names: string[]) {
    const chooser = page.waitForEvent("filechooser");
    await button(page, "Attachment").click();
    await (await chooser).setFiles(names.map(name => ({ name, mimeType: picture.mime, buffer: Buffer.from(picture.base64, "base64") })));
  }

  test("[CHAT-016] second upload rejected: keep the first image and edits, retry only the second", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    await openFreshChat(page, instance.origin);
    const release = Promise.withResolvers<void>();
    const uploads: string[] = [];
    await page.route(url => url.searchParams.has("name") && url.searchParams.get("ref")?.startsWith("chat/") === true, async route => {
      uploads.push(new URL(route.request().url()).searchParams.get("name")!);
      if (uploads.length !== 2) return route.continue();
      await release.promise;
      await route.fulfill({ status: 400, json: { message: "Second upload rejected" } });
    });
    try {
      await attach(page, "first.png", "second.png");
      await expect.poll(() => uploads).toEqual(["first.png", "second.png"]);
      await expect(pending(page, "first.png")).toBeVisible();
      await expect(pending(page, "second.png")).toHaveCount(0);
      await composer(page).fill(siblingPrompt);
      await expect(button(page, "Attachment")).toBeDisabled();
      await expect(button(page, "Send")).toBeDisabled();
      expect(instance.provider.starts).toHaveLength(0);
    } finally { release.resolve(); }
    await expect(page.getByRole("alert")).toContainText("Second upload rejected");
    await expect(pending(page, "first.png")).toBeVisible();
    await expect(pending(page, "second.png")).toHaveCount(0);
    await expect(composer(page)).toHaveValue(siblingPrompt);
    await attach(page, "second.png");
    await expect(pending(page, "second.png")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(uploads).toEqual(["first.png", "second.png", "second.png"]);
    await button(page, "Send").click();
    await expect(thread(page).getByText(siblingText, { exact: true })).toBeVisible();
    expect(instance.provider.starts).toHaveLength(1);
    expect(instance.provider.starts[0].images).toHaveLength(2);
    for (const name of ["first.png", "second.png"]) {
      await expect(thread(page).getByRole("button", { name, exact: true })).toHaveCount(1);
      await expect(pending(page, name)).toHaveCount(0);
    }
  });

  for (const accepted of [false, true]) {
    test(`[CHAT-019] [CHAT-022] check unknown image send with accepted=${accepted}`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream: true });
      await openFreshChat(page, instance.origin);
      await attach(page, picture.name);
      await expect(pending(page, picture.name)).toBeVisible();
      const requests: { key: string; input: { snapshot: { draft: string; attachmentIds: string[] } } }[] = [];
      const release = Promise.withResolvers<void>();
      const retry = Promise.withResolvers<void>();
      await page.route("**/api/web/call", async route => {
        const { target, args } = route.request().postDataJSON();
        if (requests.length && target === "chat.read") await retry.promise;
        if (target !== "chat.execute") return route.continue();
        requests.push(args);
        if (requests.length === 1) {
          await release.promise;
          if (accepted) await readJson(await route.fetch());
          return route.abort("failed");
        }
        await retry.promise;
        await route.continue();
      });
      const check = button(page, "Check original request");
      const original = thread(page).getByText(siblingPrompt, { exact: true });
      try {
        await sendText(page, siblingPrompt);
        await expect.poll(() => requests.length).toBe(1);
        await expect(original).toHaveCount(1);
        await expect(composer(page)).toHaveValue("");
        await composer(page).fill(draft);
        await expect(button(page, "Send")).toBeDisabled();
        expect(instance.provider.starts).toHaveLength(0);
        release.resolve();
        await expect(check).toBeVisible();
        await expect(page.getByText('Checking may resume the original request.')).toBeVisible();
        await expect(original).toHaveCount(1);
        await expect(composer(page)).toHaveValue(draft);
        await expect(button(page, "Send")).toBeDisabled();
        await expect.poll(() => instance.provider.starts.length).toBe(accepted ? 1 : 0);
        await check.click();
        await expect.poll(() => requests.length).toBe(2);
        expect(requests[0].key).toBeTruthy();
        expect(requests[0].input.snapshot.draft).toBe(siblingPrompt);
        expect(requests[0].input.snapshot.attachmentIds).toHaveLength(1);
        expect(requests[1]).toEqual(requests[0]);
        await expect(check).toBeDisabled();
        await expect(original).toHaveCount(1);
      } finally { release.resolve(); retry.resolve(); }
      await expect(thread(page).getByText(siblingText, { exact: true })).toBeVisible();
      await expect(check).toHaveCount(0);
      await expect(original).toHaveCount(1);
      await expect(thread(page).getByRole("button", { name: picture.name, exact: true })).toHaveCount(1);
      await expect(pending(page, picture.name)).toHaveCount(0);
      await expect(composer(page)).toHaveValue(draft);
      expect(instance.provider.starts).toHaveLength(1);
      expect(instance.provider.starts[0]).toMatchObject({ prompt: siblingPrompt, images: [{ base64: picture.base64 }] });
    });
  }

  test("[CHAT-018] failed detach remains retryable and a successful retry excludes the image from send", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    await openFreshChat(page, instance.origin);
    await attach(page, picture.name);
    const image = pending(page, picture.name);
    await expect(image).toBeVisible();
    const remove = button(page, "Remove attachment · " + picture.name);
    const release = Promise.withResolvers<void>();
    let attempts = 0;
    await page.route("**/api/web/call", async route => {
      if (route.request().postDataJSON().target === "chat.detach" && ++attempts === 1) {
        await release.promise;
        return route.fulfill({ status: 409, json: { message: "Detach rejected" } });
      }
      await route.continue();
    });
    try {
      await remove.click();
      await expect.poll(() => attempts).toBe(1);
      await expect(remove).toBeDisabled();
      await expect(image).toBeVisible();
      await composer(page).fill(siblingPrompt);
    } finally { release.resolve(); }
    await expect(page.getByRole("alert")).toContainText("Detach rejected");
    await expect(image).toBeVisible();
    await expect(remove).toBeEnabled();
    await remove.click();
    await expect(image).toHaveCount(0);
    await expect(composer(page)).toHaveValue(siblingPrompt);
    await button(page, "Send").click();
    await expect(thread(page).getByText(siblingText, { exact: true })).toBeVisible();
    expect(attempts).toBe(2);
    expect(instance.provider.starts).toHaveLength(1);
    expect(instance.provider.starts[0].images ?? []).toHaveLength(0);
  });
});

test('[CHAT-081] queued message starts once after completion without an open Chat page', async ({ page }) => {
  await using instance = await createChatRecoveryInstance({ stream: true });
  const stream = instance.provider.stream;
  try {
    await openFreshChat(page, instance.origin);
    await sendText(page, streamPrompt);
    await stream.initialOutput.promise;
    await expect(thread(page).getByText(streamText(75), { exact: true })).toBeVisible();
    const original = page.url();
    await composer(page).fill('initial queue text');
    await button(page, 'Queue for next turn').click();
    await expect(composer(page)).toHaveValue('');
    await button(page, 'Pause queue').click();
    await expect(button(page, 'Resume queue')).toBeVisible();
    const attention = button(page, 'Needs attention (1)');
    await attention.click();
    await expect(page.locator('.workspace-sidebar .chat-row-meta').filter({ hasText: 'Queue paused' })).toBeVisible();
    await button(page, 'Edit queued message').click();
    await page.locator('.chat-queue textarea').fill(siblingPrompt);
    await button(page, 'Save').click();
    await expect(page.locator('.chat-queue-text')).toContainText(siblingPrompt);
    await button(page, 'Resume queue').click();
    await expect(attention).toHaveCount(0);
    await expect(button(page, 'Pause queue')).toBeVisible();
    await composer(page).fill(draft);
    await page.goto('about:blank');
    expect(instance.provider.starts).toHaveLength(1);
    stream.appendOffline.resolve();
    // The fixture persists another 250 output events before it can finish the first Run.
    await stream.appended.promise;
    expect(instance.provider.starts).toHaveLength(1);
    stream.finishStream.resolve();
    await expect.poll(() => instance.provider.starts.map(item => item.prompt), { timeout: 15000 }).toEqual([streamPrompt, siblingPrompt]);
    await page.goto(original);
    await expect(thread(page).getByText(siblingText, { exact: true })).toBeVisible();
    await expect(composer(page)).toHaveValue(draft);
    await expect(page.locator('.chat-queue')).toHaveCount(0);
    expect(instance.provider.starts).toHaveLength(2);
  } finally { stream.appendOffline.resolve(); stream.finishStream.resolve(); }
});

test('[CHAT-081] send a queued message now without consuming the draft or starting another turn', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  await sendText(page, prompt);
  await expect(thread(page).getByText(question, { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await composer(page).fill('queued follow-up');
  await button(page, 'Queue for next turn').click();
  await expect(composer(page)).toHaveValue('');
  await composer(page).fill(draft);
  await expect(button(page, 'Send now')).toBeInViewport();
  const actionRows = await page.locator('.chat-queue-text ~ button').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
  expect(actionRows).toHaveLength(3);
  expect(new Set(actionRows).size).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button(page, 'Send now').click();
  await expect(page.locator('.chat-queue')).toHaveCount(0);
  await expect.poll(() => instance.provider.injections.map(item => item.message)).toEqual(['queued follow-up']);
  await expect(composer(page)).toHaveValue(draft);
  await button(page, 'Cancel question').click();
  await expect(thread(page).getByText(finalText, { exact: true })).toHaveCount(1);
  expect(instance.provider.starts).toHaveLength(1);
});

test("[CHAT-023] two supplements reach the same live Run before the first receipt returns", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  await sendText(page, prompt);
  await expect(thread(page).getByText(question, { exact: true })).toBeVisible();
  const release = Promise.withResolvers<void>();
  const keys: string[] = [];
  await page.route("**/api/web/call", async route => {
    const { target, args } = route.request().postDataJSON();
    if (target !== "chat.execute" || args.kind !== "message") return route.continue();
    keys.push(args.key);
    const first = keys.length === 1;
    const response = await route.fetch();
    if (first) await release.promise;
    await route.fulfill({ response });
  });
  await composer(page).evaluate(input => {
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File(['test'], 'image.png', { type: 'image/png' }));
    clipboardData.setData('text/plain', 'preserve this text');
    if (!input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))) throw new Error('Mixed paste was suppressed');
  });
  await expect(page.getByText(/Images can’t be added during a run/)).toBeVisible();
  const text = "  Keep both lines\nunchanged  ";
  try {
    for (const count of [1, 2]) {
      await composer(page).fill(text);
      await button(page, 'Send follow-up').click();
      await expect(composer(page)).toHaveValue("");
      await expect.poll(() => instance.provider.injections.length).toBe(count);
    }
    await composer(page).fill(draft);
  } finally { release.resolve(); }
  expect(new Set(keys).size).toBe(2);
  expect(instance.provider.injections.map(item => item.message)).toEqual([text, text]);
  expect(new Set(instance.provider.injections.map(item => item.operationId)).size).toBe(1);
  await button(page, "Cancel question").click();
  await expect(thread(page).getByText(finalText, { exact: true })).toHaveCount(1);
  await page.reload();
  await expect(thread(page).getByText(finalText, { exact: true })).toHaveCount(1);
  await expect(composer(page)).toHaveValue(draft);
  expect(instance.provider.starts).toHaveLength(1);
});

test.describe("[CHAT-052] tool display", () => {
  const at = "2026-11-10T05:00:00Z";
  const call = (callId: string, tool: string, args: unknown) => ({
    kind: "tool" as const, id: `call-${callId}`, at, callId, tool, args: JSON.stringify(args),
  });
  const result = (callId: string, tool: string, text: string, error = false) => ({
    kind: "result" as const, id: `result-${callId}`, at, callId, tool, text, error,
  });
  const rows = (page: Page) => thread(page).locator(".chat-trace-trigger");
  const group = (page: Page) => thread(page).locator(".chat-tool-group > .chat-tool-summary");
  async function finished(page: Page) {
    await expect(thread(page).getByText(siblingText, { exact: true })).toBeVisible();
    await expect(button(page, "Stop run")).toHaveCount(0);
  }
  async function show(page: Page, instance: Awaited<ReturnType<typeof createChatRecoveryInstance>>) {
    await openFreshChat(page, instance.origin);
    await sendText(page, tracePrompt);
    if (!instance.provider.toolResults.length && !instance.provider.intermediateResults.length) await finished(page);
  }

  for (const parallel of [true, false]) {
    test(`[CHAT-059] Pi ${parallel ? "parallel" : "sequential"} tool-only messages form one collapsible group`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance();
      const calls = ["first.ts", "second.ts", "third.ts"].map((path, index) => ({
        type: "toolCall", name: "read", id: `read-${index}`, arguments: { path },
      }));
      const results = calls.map(item => ({ role: "toolResult", toolCallId: item.id, toolName: item.name,
        content: [{ type: "text", text: `contents of ${item.arguments.path}` }], isError: false }));
      const messages = parallel ? [{ role: "assistant", content: calls }, ...results] :
        calls.flatMap((item, i) => [{ role: "assistant", content: [item] }, results[i]]);
      const sessionDir = instance.projectPath;
      await writeFile(join(sessionDir, "tools.jsonl"), messages.map(message => JSON.stringify({ type: "message", timestamp: at, message })).join("\n") + "\n");
      const items = await piTranscript({ sessionDir, limit: 30 });
      expect(items).toHaveLength(6);
      instance.provider.toolItems.push(...items);
      await show(page, instance);
      await expect.soft(group(page), "consecutive tools with no intervening prose").toHaveCount(1);
      if (await group(page).count() === 1) await group(page).click();
      await expect(rows(page).locator("code")).toHaveText(calls.map(item => item.arguments.path));
      for (const row of await rows(page).all()) await row.click();
      await expect(thread(page).locator("pre")).toHaveText(results.map(item => item.content[0].text));
    });
  }

  test("[CHAT-028] thinking, tool arguments, intermediate prose and final answer stay in provider order", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    instance.provider.toolItems.push(
      { kind: "text", id: "reason", at, thinking: true, text: "Choose the first file", messageId: "m1" },
      { ...call("one", "read", { path: "first.ts" }), messageId: "m1" }, result("one", "read", "line one"),
      { kind: "text", id: "comment", at, text: "Now checking the directory.", messageId: "m2" },
      { ...call("two", "bash", { command: "ls src" }), messageId: "m2" }, result("two", "bash", "second.ts"));
    await show(page, instance);
    const timeline = thread(page).locator(".chat-trace-trigger, p");
    await expect(timeline).toHaveText([tracePrompt, "Reasoning", /read.*first\.ts/, "Now checking the directory.", /bash.*ls src/, siblingText]);
    await rows(page).first().click();
    await expect(thread(page).getByText("Choose the first file", { exact: true })).toBeVisible();
    await expect(thread(page).locator('.chat-model-output-footer button')).toHaveCount(0);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: instance.origin });
    await button(page, 'Copy by section').click();
    await page.getByRole('menuitem', { name: /Now checking the directory/ }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('Now checking the directory.');
  });

  for (const [stream, remote] of [[false, false], [true, false], [true, true]] as const) {
    test('[CHAT-059] next prose closes only automatic tool groups ' + stream + '/' + remote, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream, remote });
      const { nextTool, finishStream } = instance.provider.stream;
      const pair = (key: string) => [call(key, 'read', { path: key }), result(key, 'read', key)];
      const prose = (text: string) => ({ kind: 'text' as const, id: text, at, text });
      instance.provider.toolItems.push(...pair('a'), ...pair('b'));
      instance.provider.intermediateResults.push(...pair('c'), prose('New paragraph'), ...pair('d'), ...pair('e'));
      try {
        await show(page, instance);
        await expect(group(page)).toContainText('2 completed');
        await expect(rows(page).last()).toBeVisible();
        nextTool.resolve();
        await expect(thread(page).getByText('New paragraph', { exact: true })).toBeVisible();
        await expect(button(page, 'Stop run')).toBeEnabled();
        await expect(group(page).first()).toContainText('3 completed');
        await expect(rows(page).first()).toBeHidden();
        await expect(rows(page).last()).toBeVisible();
        await group(page).first().click();
        await group(page).last().click();
        await expect(rows(page).first()).toBeVisible();
        await expect(rows(page).last()).toBeHidden();
      } finally { nextTool.resolve(); finishStream.resolve(); }
      await finished(page);
      await expect(rows(page).first()).toBeVisible();
      await expect(rows(page).last()).toBeHidden();
    });

    test(`[CHAT-028] [CHAT-059] codemode previews and completed rows stay visible until turn end ` + stream + '/' + remote, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream, remote, argumentsLive: true });
      const { generateTool, startTool, nextTool, finishStream } = instance.provider.stream;
      const ids = ['one', 'two', 'three'];
      instance.provider.toolItems.push(...ids.map(id => call(id, 'codemode', { code: 'const data = await tools.read(' + id + ')' })));
      instance.provider.intermediateResults.push(...ids.map(id => result(id, 'codemode', 'done')));
      try {
        await show(page, instance);
        await expect(rows(page)).toHaveText([/codemode.*code=const data =.*Generating arguments.*22/]);
        generateTool.resolve();
        await expect(rows(page)).toHaveText([/codemode.*await tools.read.*Generating arguments.*39/]);
        startTool.resolve();
        await expect(group(page)).toContainText('3 running');
        await expect(rows(page).last()).toBeVisible();
        nextTool.resolve();
        await expect(group(page)).toContainText('3 completed');
        await expect(rows(page)).toHaveText(ids.map(id => new RegExp('codemode.*' + id + '.*Completed')));
        await expect(rows(page).last()).toBeVisible();
        await expect(thread(page).locator('pre:visible')).toHaveCount(0);
      } finally { generateTool.resolve(); startTool.resolve(); nextTool.resolve(); finishStream.resolve(); }
      await finished(page);
      await expect(rows(page).first()).toBeHidden();
    });

    test(`[CHAT-028] [CHAT-059] live tools between replies with incrementalOutput=${stream}${remote ? ' remote without progress' : ''}`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream, remote, argumentsLive: true });
      const { generateTool, startTool, updateTool, nextTool, failTool, finishStream } = instance.provider.stream;
      const first = rows(page).filter({ hasText: "sample.ts" });
      const second = rows(page).filter({ hasText: "build" });
      const output = (text: string) => thread(page).getByText(text, { exact: true });
      const intro = output("Inspecting the file.");
      const middle = output("Checking the build.");
      const timeline = intro.or(rows(page)).or(middle);
      const progress = thread(page).locator('.chat-reply-status');
      const stillRunning = async () => {
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect(output(siblingText)).toHaveCount(0);
        expect(instance.provider.errors).toEqual([]);
      };
      try {
        await openFreshChat(page, instance.origin);
        await sendText(page, liveTracePrompt);
        await test.step("first text and call, no output yet", async () => {
          await expect(intro).toBeVisible();
          await stillRunning();
          if (remote) {
            await expect(rows(page)).toHaveCount(0);
            instance.provider.stream.appendOffline.resolve();
          }
          await expect(rows(page)).toHaveText([/read.*sam.*Generating arguments.*12/]);
          await expect(progress).toContainText('Generating arguments');
          generateTool.resolve();
          await expect(rows(page)).toHaveText([/read.*sample\.ts.*Generating arguments.*20/]);
          await stillRunning();
          startTool.resolve();
          await expect(first, "read appears before it produces output").toBeVisible();
          await expect(timeline).toHaveText(["Inspecting the file.", /read.*sample\.ts.*Running/]);
          await expect(progress).toContainText(/Reading.*sample\.ts/);
          await expect(progress.locator('.chat-pulse')).toHaveCSS('animation-name', 'chat-working');
          await first.click();
          await expect(output("Waiting for tool output…")).toBeVisible();
          await expect(progress).toBeInViewport();
        });
        updateTool.resolve();
        await test.step("partial output replaces the placeholder in the same open panel", async () => {
          await expect(output("partial file contents")).toBeVisible();
          await expect(progress).toContainText(/Reading.*sample\.ts/);
          await expect(output("Waiting for tool output…")).toHaveCount(0);
          await expect(output("complete file contents")).toHaveCount(0);
          await expect(first).toContainText("Running");
          await expect(rows(page)).toHaveCount(1);
          await expect(middle).toHaveCount(0);
          await stillRunning();
        });
        nextTool.resolve();
        await test.step("read finished, bash running after the second paragraph", async () => {
          await expect(middle).toBeVisible();
          await expect(timeline).toHaveText(["Inspecting the file.", /read.*sample\.ts.*Completed/, "Checking the build.", /bash.*build.*Running/]);
          await expect(output("complete file contents")).toBeVisible();
          await expect(output("partial file contents")).toHaveCount(0);
          await second.click();
          await expect(progress).toContainText(/Running.*build/);
          await expect(output("Waiting for tool output…")).toBeVisible();
          await expect(output("build error")).toHaveCount(0);
          await stillRunning();
        });
        failTool.resolve();
        await test.step("tool failure is visible before the final reply", async () => {
          await expect(second).toContainText("Failed");
          await expect(progress).not.toContainText('build');
          await expect(output("build error")).toBeVisible();
          await expect(first).toContainText("Completed");
          await expect(rows(page)).toHaveCount(2);
          await stillRunning();
        });
      } finally {
        updateTool.resolve(); nextTool.resolve(); failTool.resolve(); finishStream.resolve();
      }
      await finished(page);
      await expect(progress).toHaveCount(0);
      await expect(timeline).toHaveText(["Inspecting the file.", /read.*sample\.ts.*Completed/, "Checking the build.", /bash.*build.*Failed/]);
      if (await second.getAttribute("aria-expanded") !== "true") await second.click();
      await expect(output("build error")).toBeVisible();
      expect(instance.provider.errors).toEqual([]);
    });
  }

  for (const stream of [false, true]) {
    test(`[CHAT-028] [CHAT-059] completed tools before and after the final reply with incrementalOutput=${stream}`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream });
      const { updateTool, nextTool, failTool, finishStream } = instance.provider.stream;
      const intro = thread(page).getByText("Inspecting the file.", { exact: true });
      const middle = thread(page).getByText("Checking the build.", { exact: true });
      const timeline = intro.or(rows(page)).or(middle);
      const ordered = ["Inspecting the file.", /read.*sample\.ts.*Completed/, "Checking the build.", /bash.*build.*Failed/];
      try {
        await openFreshChat(page, instance.origin);
        await sendText(page, liveTracePrompt);
        await expect(intro).toBeVisible();
        updateTool.resolve();
        nextTool.resolve();
        await expect(middle).toBeVisible();
        await expect.soft(timeline, "second paragraph must not displace the first tool").toHaveText([
          "Inspecting the file.", /read.*sample\.ts.*Completed/, "Checking the build.", /bash.*build.*Running/]);
        failTool.resolve();
        await expect.soft(timeline, "failure must not wait for the final answer").toHaveText(ordered);
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(0);
      } finally {
        updateTool.resolve(); nextTool.resolve(); failTool.resolve(); finishStream.resolve();
      }
      await finished(page);
      await expect(timeline).toHaveText(ordered);
      await rows(page).last().click();
      await expect(thread(page).getByText("build error", { exact: true })).toBeVisible();
      expect(instance.provider.errors).toEqual([]);
    });

    test(`[CHAT-059] parallel tools settle independently with incrementalOutput=${stream}`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream });
      const { nextTool, finishStream } = instance.provider.stream;
      instance.provider.toolItems.push({ ...call("a", "bash", { command: "compile" }), output: "compiling" },
        call("b", "read", { path: "version.txt" }));
      instance.provider.intermediateResults.push(result("b", "read", "version two"));
      instance.provider.toolResults.push(result("a", "bash", "compile failed", true));
      try {
        await show(page, instance);
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect(group(page)).toContainText("2 running");
        await expect(thread(page).locator('.chat-reply-status')).toContainText(/compile.*2 running/);
        await expect(rows(page).first()).toBeVisible();
        await expect(rows(page).last()).toBeVisible();
        await group(page).click();
        await expect(group(page).locator('.chat-tool-preview:visible')).toHaveText([/Running.*compile/, /Reading.*version.txt/]);
        await group(page).click();
        await expect(rows(page)).toHaveCount(2);
        await rows(page).first().click();
        await rows(page).last().click();
        await expect(thread(page).getByText("compiling", { exact: true })).toBeVisible();
        await expect(thread(page).getByText("Waiting for tool output…")).toBeVisible();
        nextTool.resolve();
        await expect(group(page)).toContainText("1 completed");
        await expect(group(page)).toContainText("1 running");
        await expect(rows(page)).toHaveText([/bash.*compile.*Running/, /read.*version\.txt.*Completed/]);
        await expect(thread(page).locator("pre:visible")).toHaveText(["compiling", "version two"]);
        await expect(thread(page).locator('.chat-reply-status')).toHaveText(/Running.*compile$/);
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect(thread(page).getByText(siblingText)).toHaveCount(0);
      } finally { nextTool.resolve(); finishStream.resolve(); }
      await finished(page);
      await expect(group(page)).toContainText("1 failed during execution");
      await expect(group(page)).toContainText("1 completed");
      await expect(rows(page).first(), 'explicit expansion wins over turn completion').toBeVisible();
      await expect(rows(page)).toHaveCount(2);
    });

    test(`[CHAT-028] long live tool output replaces the old tail before completion with incrementalOutput=${stream}`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream });
      const { nextTool, finishStream } = instance.provider.stream;
      const command = { ...call("long", "bash", { command: "check logs" }), output: "initial lines" };
      const body = "line 1234\n".repeat(2399) + "last line!";
      instance.provider.toolItems.push(command);
      instance.provider.intermediateResults.push(result("long", "bash", "final report"));
      try {
        await show(page, instance);
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect(rows(page)).toHaveText([/bash.*check logs.*Running/]);
        await rows(page).click();
        const code = thread(page).locator(".chat-trace pre");
        await expect(code).toHaveText("initial lines");
        command.output = body;
        await expect.poll(() => code.textContent().then(text => text === body), { timeout: 12_000 }).toBe(true);
        await expect(rows(page)).toHaveCount(1);
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect(thread(page).getByText("final report", { exact: true })).toHaveCount(0);
        nextTool.resolve();
        await expect(rows(page)).toHaveText([/bash.*check logs.*Completed/]);
        await expect(code).toHaveText("final report");
        await expect(thread(page)).not.toContainText("last line!");
        await expect(button(page, "Stop run")).toBeEnabled();
      } finally { nextTool.resolve(); finishStream.resolve(); }
      await finished(page);
      await expect(rows(page)).toHaveCount(1);
    });

    test(`[CHAT-059] live batch breakdown before final reply with incrementalOutput=${stream}`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream });
      const { nextTool, finishStream } = instance.provider.stream;
      instance.provider.toolItems.push(call("batch", "tool_batch", { calls: [{ tool: "read" }, { tool: "bash" }] }));
      instance.provider.intermediateResults.push({ ...result("batch", "tool_batch", "batch fallback", true), batchDetails: {
        total: 2, succeeded: 1, failed: 1, items: [
          { index: 0, toolName: "read", isError: false, truncated: true, resultText: "file excerpt" },
          { index: 1, toolName: "bash", isError: true, truncated: false, resultText: "check failed" },
        ],
      } });
      const parent = rows(page).filter({ hasText: "tool_batch" });
      const batch = thread(page).locator(".chat-tool-batch");
      try {
        await show(page, instance);
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect.soft(parent, "batch starts before its children return").toContainText("Running");
        await expect(batch).toHaveCount(0);
        nextTool.resolve();
        await expect(parent, "batch status updates before the final answer").toContainText("Failed");
        await parent.click();
        await expect(batch).toContainText("Batch: 1/2 succeeded");
        const children = batch.locator(".chat-trace-trigger");
        await expect(children).toHaveText([/1\. read.*Completed.*Output truncated/, /2\. bash.*Failed/]);
        await children.last().click();
        await expect(batch.locator("pre:visible")).toHaveText(["check failed"]);
        await children.first().click();
        await expect(batch.locator("pre:visible")).toHaveText(["file excerpt", "check failed"]);
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect(thread(page).getByText(siblingText)).toHaveCount(0);
      } finally { nextTool.resolve(); finishStream.resolve(); }
      await finished(page);
      await expect(parent).toHaveCount(1);
      await expect(parent).toContainText("Failed");
    });

    test(`[CHAT-067] [CHAT-068] live subagent inspector updates before parent finishes with incrementalOutput=${stream}`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream });
      const { nextTool, finishStream } = instance.provider.stream;
      const step = { kind: "tool" as const, tool: "read", callId: "child-read", argsSummary: "notes.md" };
      const child = { version: 1 as const, execution: "provider" as const, id: "worker", title: "Check notes", depth: 1, runtimeLabel: "Pi" };
      instance.provider.toolItems.push({ ...call("worker", "subagent", { task: "Check notes" }),
        subagent: { ...child, status: "running", steps: [step] } });
      instance.provider.intermediateResults.push({ ...result("worker", "subagent", "Notes checked"),
        subagent: { ...child, status: "completed", summary: "Notes checked", steps: [step,
          { kind: "result", tool: "read", callId: step.callId, text: "child file contents" }] } });
      const card = thread(page).locator(".chat-subagent-card");
      const inspector = page.locator(".chat-task-inspector");
      try {
        await show(page, instance);
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect(card).toHaveText([/Check notes.*Running/]);
        await card.getByRole("button", { name: /Check notes/ }).click();
        await expect(inspector.locator(".chat-trace-line")).toHaveText([/read.*notes\.md.*Running/]);
        await expect(inspector.getByText("Notes checked")).toHaveCount(0);
        nextTool.resolve();
        await expect(card).toHaveText([/Check notes.*Completed/]);
        await expect(inspector.getByText("Notes checked", { exact: true })).toBeVisible();
        const trace = inspector.locator(".chat-trace-trigger");
        await expect(trace).toHaveText([/read.*notes\.md.*Completed/]);
        await trace.click();
        await expect(inspector.locator("pre")).toHaveText("child file contents");
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect(thread(page).getByText(siblingText)).toHaveCount(0);
      } finally { nextTool.resolve(); finishStream.resolve(); }
      await finished(page);
      await expect(card).toHaveCount(1);
    });

    for (const interruption of ["switch", "reconnect"]) {
      test(`[CHAT-049] [CHAT-073] live tools catch up after ${interruption} with incrementalOutput=${stream}`, async ({ page }) => {
        await using instance = await createChatRecoveryInstance({ stream });
        const { updateTool, nextTool, secondToolStarted, failTool, finishStream } = instance.provider.stream;
        const intro = thread(page).getByText("Inspecting the file.", { exact: true });
        const middle = thread(page).getByText("Checking the build.", { exact: true });
        const timeline = intro.or(rows(page)).or(middle);
        try {
          await openFreshChat(page, instance.origin);
          await sendText(page, liveTracePrompt);
          await expect(intro).toBeVisible();
          await expect(button(page, "Stop run")).toBeEnabled();
          const original = page.url();
          if (interruption === "switch") {
            await button(page, "New conversation").click();
            await expect(page).not.toHaveURL(original);
            await composer(page).fill(draft);
          } else {
            await page.context().setOffline(true);
          }
          const reconnect = interruption === "reconnect" ? instance.disconnectEvents() : undefined;
          try {
            updateTool.resolve(); nextTool.resolve();
            await expect.poll(secondToolStarted, { message: "provider started bash while the view was away", timeout: 10_000 }).toBe(true);
            await expect(middle).toHaveCount(0);
            if (interruption === "switch") {
              await expect(rows(page)).toHaveCount(0);
              await expect(composer(page)).toHaveValue(draft);
            }
          } finally {
            if (reconnect) { reconnect(); await page.context().setOffline(false); }
          }
          if (interruption === "switch") {
            await page.locator(".workspace-sidebar").getByText(liveTracePrompt, { exact: true }).click();
            await expect(page).toHaveURL(original);
          }
          await expect(middle).toBeVisible({ timeout: 12_000 });
          await expect(timeline).toHaveText(["Inspecting the file.", /read.*sample\.ts.*Completed/, "Checking the build.", /bash.*build.*Running/]);
          await rows(page).first().click();
          await expect(thread(page).getByText("complete file contents", { exact: true })).toBeVisible();
          await expect(thread(page).getByText("partial file contents", { exact: true })).toHaveCount(0);
          await expect(button(page, "Stop run")).toBeEnabled();
          failTool.resolve();
          await expect(rows(page).last()).toContainText("Failed");
          await expect(thread(page).getByText(siblingText)).toHaveCount(0);
        } finally { updateTool.resolve(); nextTool.resolve(); failTool.resolve(); finishStream.resolve(); }
        await finished(page);
        await expect(rows(page)).toHaveCount(2);
        expect(instance.provider.starts).toHaveLength(1);
      });
    }

    test(`[CHAT-024] tool result while waiting for an answer with incrementalOutput=${stream}`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream });
      await openFreshChat(page, instance.origin);
      await sendText(page, prompt);
      await expect(thread(page).getByText(question, { exact: true })).toBeVisible();
      try {
        await expect(thread(page).getByText(liveText, { exact: true })).toBeVisible();
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect(thread(page).getByText(finalText, { exact: true })).toHaveCount(0);
        await expect(rows(page), "user can inspect evidence before answering").toHaveText([/read.*report\.txt.*Completed/]);
        await rows(page).click();
        await expect(thread(page).getByText("Read the synthetic report", { exact: true })).toBeVisible();
        expect(instance.provider.answers).toEqual([]);
      } finally { await button(page, "Cancel question").click(); }
      await expect(thread(page).getByText(finalText, { exact: true })).toBeVisible();
      await expect(rows(page)).toHaveCount(1);
      expect(instance.provider.answers).toEqual([{ decision: "cancel" }]);
    });
  }

  test("[CHAT-028] first live output is replaced before the Run ends, not only when archived", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    const live = { ...call("progress", "bash", { command: "compile" }), output: "stage one" };
    instance.provider.toolItems.push(live);
    instance.provider.toolResults.push(result("progress", "bash", "done"));
    try {
      await show(page, instance);
      await rows(page).click();
      await expect(thread(page).locator("pre")).toHaveText("stage one");
      live.output = "stage two";
      await expect(thread(page).locator("pre")).toHaveText("stage two", { timeout: 12_000 });
      await expect(rows(page)).toHaveCount(1);
      await expect(rows(page)).toContainText("Running");
    } finally { instance.provider.stream.finishStream.resolve(); }
    await finished(page);
    await expect(rows(page)).toHaveCount(1);
    if (await rows(page).getAttribute("aria-expanded") !== "true") await rows(page).click();
    await expect(thread(page).locator("pre")).toHaveText("done");
  });

  test("a long write payload keeps the file path in the header, not the file contents", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    const content = "example source line\n".repeat(1800);
    instance.provider.toolItems.push(call("write", "write", { path: "src/example.ts", content }), result("write", "write", "File saved"));
    await show(page, instance);
    await expect(rows(page).locator('[data-slot="trace-title"]')).toHaveText("write");
    await expect.soft(rows(page).locator("code"), "the path survives long serialized arguments").toHaveText("src/example.ts");
    await rows(page).click();
    await expect(thread(page).locator("pre")).toHaveText("File saved");
    await expect(thread(page)).not.toContainText("example source line");
  });

  test("[CHAT-028] a result arriving before its call stays separate from the next same-name call", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    instance.provider.toolItems.push(result("early", "read", "first body"), call("early", "read", { path: "first.md" }),
      call("later", "read", { path: "second.md" }), result("later", "read", "second body"));
    await show(page, instance);
    await group(page).click();
    await expect(rows(page).locator("code")).toHaveText(["first.md", "second.md"]);
    for (const row of await rows(page).all()) await row.click();
    await expect(thread(page).locator("pre")).toHaveText(["first body", "second body"]);
  });

  test("[CHAT-028] repeated identical output in separate calls is not deduplicated across turns", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    instance.provider.toolItems.push(call("first", "bash", { command: "check" }), result("first", "bash", "all passed"));
    await show(page, instance);
    instance.provider.toolItems.splice(0, 2, call("second", "bash", { command: "check" }), result("second", "bash", "all passed"));
    await sendText(page, tracePrompt);
    await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(2);
    await expect(button(page, "Stop run")).toHaveCount(0);
    await page.reload();
    await expect(rows(page)).toHaveCount(2);
    for (const row of await rows(page).all()) await row.click();
    await expect(thread(page).locator("pre")).toHaveText(["all passed", "all passed"]);
  });

  test("[CHAT-028] reverse results for parallel reads stay attached to their paths after reload", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    instance.provider.toolItems.push(call("a", "read", { path: "first.txt" }), call("b", "read", { path: "second.txt" }),
      result("b", "read", "second file missing", true), result("a", "read", "first file body"));
    await show(page, instance);
    for (const reload of [false, true]) {
      if (reload) { await page.reload(); await finished(page); }
      await expect(group(page)).toContainText("Tool calls (2)");
      await expect(group(page)).toContainText("1 completed");
      await expect(group(page)).toContainText("1 failed");
      if (!reload) await group(page).click();
      await expect(rows(page).first()).toBeVisible();
      await expect(rows(page)).toHaveCount(2);
      await expect(rows(page).locator("code")).toHaveText(["first.txt", "second.txt"]);
      await expect(rows(page).first()).toContainText("Completed");
      await expect(rows(page).last()).toContainText("Failed");
      await rows(page).first().click();
      await expect(thread(page).getByText("first file body", { exact: true })).toBeVisible();
      await expect(thread(page).getByText("second file missing", { exact: true })).not.toBeVisible();
      await rows(page).last().click();
      await expect(thread(page).getByText("second file missing", { exact: true })).toBeVisible();
    }
  });

  test("[CHAT-059] final results replace intermediate output without duplicating the calls", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    instance.provider.toolItems.push({ ...call("a", "bash", { command: "check build" }), output: "building now" },
      call("b", "read", { path: "later.txt" }));
    instance.provider.toolResults.push(result("b", "read", ""), result("a", "bash", "build failed", true));
    try {
      await show(page, instance);
      await expect(group(page)).toContainText("2 running", { timeout: 12_000 });
      await expect(rows(page).first()).toBeVisible();
      await rows(page).first().click();
      await rows(page).last().click();
      await expect(thread(page).getByText("building now", { exact: true })).toBeVisible();
      await expect(thread(page).getByText("Waiting for tool output…")).toBeVisible();
    } finally { instance.provider.stream.finishStream.resolve(); }
    await finished(page);
    await expect(group(page)).toContainText("1 failed");
    await expect(group(page)).toContainText("1 completed");
    await expect(rows(page).first()).toBeHidden();
    await group(page).click();
    await expect(thread(page).getByText("build failed", { exact: true })).toBeVisible();
    await expect(rows(page)).toHaveCount(2);
    for (const row of await rows(page).all()) if (await row.getAttribute("aria-expanded") !== "true") await row.click();
    await expect(thread(page).getByText("building now", { exact: true })).toHaveCount(0);
    await expect(thread(page).getByText("build failed", { exact: true })).toBeVisible();
    await expect(thread(page).getByText("No output", { exact: true })).toBeVisible();
  });

  test("successful multi-edit shows the changes, rejected edit shows only its error", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    const edits = [{ oldText: "before", newText: "after" }, { oldText: "", newText: "added" }];
    instance.provider.toolItems.push(call("ok", "edit", { path: "saved.ts", edits }), result("ok", "edit", "Updated saved.ts"),
      call("bad", "edit", { path: "rejected.ts", oldText: "old", newText: "not applied" }), result("bad", "edit", "No match", true));
    await show(page, instance);
    await group(page).click();
    await expect(rows(page).locator("code")).toHaveText(["saved.ts", "rejected.ts"]);
    await rows(page).last().click();
    await expect(thread(page).getByText("No match", { exact: true })).toBeVisible();
    await expect(thread(page)).not.toContainText("not applied");
    await rows(page).first().click();
    await expect(thread(page).getByText("Updated saved.ts", { exact: true })).toBeVisible();
    await expect(thread(page).locator("pre").filter({ hasText: "- before" })).toContainText("- before\n+ after\n\n+ added");
    await expect(thread(page)).not.toContainText("oldText");
  });

  test("tool_batch exposes each child status, truncation and output independently", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    instance.provider.toolItems.push(call("batch", "tool_batch", { calls: [{ tool: "read" }, { tool: "bash" }] }),
      { ...result("batch", "tool_batch", "raw batch fallback", true), batchDetails: { total: 2, succeeded: 1, failed: 1, items: [
        { index: 0, toolName: "read", resultText: "first excerpt", isError: false, truncated: true },
        { index: 1, toolName: "bash", resultText: "second failure", isError: true, truncated: false },
      ] } });
    await show(page, instance);
    await rows(page).first().click();
    const batch = thread(page).locator(".chat-tool-batch");
    await expect(batch).toContainText("Batch: 1/2 succeeded");
    const children = batch.locator(".chat-trace-trigger");
    await expect(children).toHaveCount(2);
    await expect(children.first()).toContainText("Output truncated");
    await expect(children.last()).toContainText("Failed");
    await children.last().click();
    await expect(batch.getByText("second failure")).toBeVisible();
    await expect(batch.getByText("first excerpt")).not.toBeVisible();
    await children.first().click();
    await expect(batch.getByText("first excerpt")).toBeVisible();
    await expect(thread(page)).not.toContainText("raw batch fallback");
  });

  test("[CHAT-054] a long provider tool name leaves the status and disclosure visible on mobile", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    const tool = "m_project_workspace_search_registered_documents";
    instance.provider.toolItems.push(call("search", tool, { query: "project notes" }), result("search", tool, "No matching document", true));
    await show(page, instance);
    await page.setViewportSize({ width: 390, height: 844 });
    const row = rows(page);
    await row.scrollIntoViewIfNeeded();
    await expect(row.locator('[data-slot="trace-title"]')).toHaveText(tool);
    await expect.soft(row.getByText(/Failed/)).toBeInViewport({ ratio: 1 });
    await expect.soft(row.locator(":scope > svg")).toBeInViewport({ ratio: 1 });
    await row.click();
    await expect(thread(page).getByText("No matching document", { exact: true })).toBeVisible();
  });

  test("[CHAT-059] a single expanded tool remains readable when the provider finishes", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    instance.provider.toolItems.push({ ...call("live", "bash", { command: "check" }), output: "partial report" });
    instance.provider.toolResults.push(result("live", "bash", "complete report"));
    try {
      await show(page, instance);
      await rows(page).click();
      await expect(thread(page).getByText("partial report", { exact: true })).toBeVisible();
    } finally { instance.provider.stream.finishStream.resolve(); }
    await finished(page);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).toContainText("Completed");
    await expect.soft(rows(page), "keep the user's expanded tool open").toHaveAttribute("aria-expanded", "true");
    if (await rows(page).getAttribute("aria-expanded") !== "true") await rows(page).click();
    await expect(thread(page).getByText("complete report", { exact: true })).toBeVisible();
    await expect(thread(page).getByText("partial report", { exact: true })).toHaveCount(0);
  });

  test("[CHAT-028] text between calls keeps its position even if results arrive later and repeat", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    instance.provider.toolItems.push(
      { ...call("one", "read", { path: "one.md" }), messageId: "turn-a" },
      { kind: "text", at, id: "between", text: "Checking the other file.", messageId: "turn-b" },
      { ...call("two", "read", { path: "two.md" }), messageId: "turn-b" },
      result("two", "read", "body B"), result("one", "read", "body A"),
      { ...result("one", "read", "body A"), id: "replayed" });
    await show(page, instance);
    await expect(rows(page)).toHaveCount(2);
    const lines = rows(page).locator("code").or(thread(page).getByText("Checking the other file.", { exact: true }));
    await expect(lines).toHaveText(["one.md", "Checking the other file.", "two.md"]);
    await rows(page).first().click();
    await rows(page).last().click();
    await expect(thread(page).locator("pre")).toHaveText(["body A", "body B"]);
  });

  test("text-only tool_batch separates repeated child tools and preserves their exact output", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    const raw = "batch_succeeded=3 batch_total=3\nBatch: 3/3 succeeded\n\n" +
      "## 1. read\nStatus: completed\nfirst body\n\n## 2. read\nStatus: completed\n  indented\nStatus: failed\n\n## 3. bash\nStatus: completed\nthird body";
    instance.provider.toolItems.push(call("batch", "tool_batch", { calls: [{ tool: "read" }, { tool: "read" }, { tool: "bash" }] }),
      result("batch", "tool_batch", raw));
    await show(page, instance);
    await rows(page).click();
    const batch = thread(page).locator(".chat-tool-batch");
    const children = batch.locator(".chat-trace-trigger");
    await expect(children.locator("strong")).toHaveText(["1. read", "2. read", "3. bash"]);
    await expect(batch).not.toContainText("batch_succeeded");
    await children.nth(1).click();
    await expect(batch.locator("pre")).toHaveCount(1);
    expect(await batch.locator("pre").textContent()).toBe("  indented\nStatus: failed");
    await children.first().click();
    await children.last().click();
    await expect(batch.locator("pre")).toHaveText(["first body", "  indented\nStatus: failed", "third body"]);
  });

  test("a malformed batch falls back to the full original output", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    const raw = "batch_succeeded=2 batch_total=2\nBatch: 2/2 succeeded\n\n## 1. read\nStatus: completed\nonly one record";
    instance.provider.toolItems.push(call("batch", "tool_batch", {}), result("batch", "tool_batch", raw));
    await show(page, instance);
    await rows(page).click();
    await expect(thread(page).locator(".chat-tool-batch")).toHaveCount(0);
    await expect(thread(page).locator("pre")).toHaveText(raw);
  });

  test("[CHAT-059] repeated commands in a group keep independent outputs through collapse and reopen", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    for (let i = 1; i <= 12; i++) {
      instance.provider.toolItems.push(call(String(i), "bash", { command: "check" }), result(String(i), "bash", `report ${i}`, i === 7));
    }
    await show(page, instance);
    await expect(group(page)).toContainText("Tool calls (12)");
    await expect(group(page)).toContainText("11 completed");
    await expect(group(page)).toContainText("1 failed");
    await group(page).click();
    await expect(rows(page)).toHaveCount(12);
    await rows(page).nth(6).click();
    await rows(page).nth(11).click();
    await group(page).click();
    await expect(rows(page).first()).not.toBeVisible();
    await group(page).click();
    await expect(thread(page).locator("pre:visible")).toHaveText(["report 7", "report 12"]);
    await expect(rows(page).nth(6)).toContainText("Failed");
    await expect(rows(page).nth(11)).toContainText("Completed");
  });

  test("missing result and orphan result remain distinct from a completed empty result", async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    instance.provider.toolItems.push(call("missing", "read", { path: "lost.txt" }), result("orphan", "read", "unpaired body"),
      call("empty", "bash", { command: "quiet" }), result("empty", "bash", ""));
    await show(page, instance);
    await group(page).click();
    await expect(rows(page)).toHaveCount(3);
    await expect(group(page)).toContainText("1 without results");
    await expect(group(page)).not.toContainText("failed");
    await expect(rows(page).first()).toContainText("No tool result received");
    for (const row of await rows(page).all()) await row.click();
    await expect(thread(page).locator("pre")).toHaveText(["No tool result received", "unpaired body", "No output"]);
  });

  for (const viewport of viewports) {
    test(`[CHAT-054] long multiline command and unbroken output at ${viewport.width}`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance();
      const command = `check\n  ${"segment/".repeat(90)}end`;
      const output = "日志".repeat(800);
      instance.provider.toolItems.push(call("long", "bash", { command, timeout: 30 }), result("long", "bash", output));
      await show(page, instance);
      await page.setViewportSize(viewport);
      const row = rows(page);
      await expect(row).toHaveCount(1);
      await expect(row.locator("code")).toHaveText(command.replace(/\s+/g, " "));
      await expect(row.locator("code")).toHaveAttribute("title", command);
      await expect(row).not.toContainText("timeout");
      await expect(row.locator("code")).toHaveCSS("text-overflow", "ellipsis");
      const status = row.getByText("Completed", { exact: true });
      await row.scrollIntoViewIfNeeded();
      await expect(status).toBeInViewport({ ratio: 1 });
      await row.click();
      await expect(thread(page).locator("pre")).toHaveText(output);
      await row.scrollIntoViewIfNeeded();
      expect(await status.evaluate(el => el.getBoundingClientRect().right <= el.closest(".chat-trace")!.getBoundingClientRect().right)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });
  }
});

test("[CHAT-028] identical consecutive turns remain separate and ordered after reload", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const turns = thread(page).getByText(siblingPrompt, { exact: true }).or(thread(page).getByText(siblingText, { exact: true }));
  const expected: string[] = [];
  for (let turn = 1; turn <= 3; turn++) {
    await sendText(page, siblingPrompt);
    expected.push(siblingPrompt, siblingText);
    await expect(turns).toHaveText(expected);
    await expect(button(page, "Stop run")).toHaveCount(0);
    await expect(composer(page)).toHaveValue("");
    expect(instance.provider.starts).toHaveLength(turn);
  }
  await page.reload();
  await expect(turns).toHaveText(expected);
  expect(new Set(instance.provider.starts.map(start => start.sessionDir)).size).toBe(1);
});

test.describe("[CHAT-024] stop lifecycle", () => {
  for (const stream of [false, true]) {
    for (const switchAway of [false, true]) {
      test(`[CHAT-026] delayed confirmation, switch=${switchAway}, incrementalOutput=${stream}`, async ({ page }) => {
        await using instance = await createChatRecoveryInstance({ stream });
        const { aborts, lateOutput, lateDelivered } = instance.provider.stop;
        const { finishStream } = instance.provider.stream;
        const releaseRequest = Promise.withResolvers<void>();
        const keys: string[] = [];
        const stop = button(page, "Stop run");
        const stopped = thread(page).getByText("Stopped", { exact: true });
        const partial = thread(page).getByText(liveText, { exact: true });
        await openFreshChat(page, instance.origin);
        await page.route("**/api/web/call", async route => {
          const { target, args } = route.request().postDataJSON();
          if (target === "chat.execute" && args.kind === "stop") {
            keys.push(args.key);
            await releaseRequest.promise;
          }
          await route.continue();
        });
        try {
          await sendText(page, stopPrompt);
          await expect(partial).toBeVisible();
          const original = page.url();
          await composer(page).fill(draft);
          await stop.click();
          await expect.poll(() => keys.length).toBe(1);
          await expect(stop).toBeDisabled();
          await expect(button(page, 'Send follow-up')).toBeDisabled();
          await composer(page).press('Enter');
          await expect(composer(page)).toHaveValue(draft);
          expect(instance.provider.injections).toHaveLength(0);
          await stop.evaluate(el => (el as HTMLButtonElement).click());
          await expect(stopped).toHaveCount(0);
          expect(aborts).toHaveLength(0);
          releaseRequest.resolve();
          await expect.poll(() => aborts.length).toBe(1);
          await expect(stop).toBeDisabled();
          await expect(stopped).toHaveCount(0);
          await expect(composer(page)).toHaveValue(draft);
          if (switchAway) {
            await button(page, "New conversation").click();
            await expect(page).not.toHaveURL(original);
            await composer(page).fill("Separate draft");
          }
          lateOutput.resolve();
          await expect.poll(lateDelivered).toBe(true);
          await expect(stopped).toHaveCount(0);
          if (switchAway) {
            await expect(partial).toHaveCount(0);
            await expect(page.getByText("Late fragment", { exact: true })).toHaveCount(0);
            await expect(composer(page)).toHaveValue("Separate draft");
            await page.locator(".workspace-sidebar").getByText(stopPrompt, { exact: true }).click();
            await expect(page).toHaveURL(original);
          }
          await expect(stop).toBeDisabled();
          await expect(stopped).toHaveCount(0);
          expect(instance.provider.starts).toHaveLength(1);
          await expect(button(page, "Check original request")).toBeEnabled();
          expect(keys).toHaveLength(1);
        } finally { releaseRequest.resolve(); lateOutput.resolve(); finishStream.resolve(); }
        await expect(stop).toHaveCount(0, { timeout: 12_000 });
        await expect(stopped).toHaveCount(0);
        await button(page, "Check original request").click();
        await expect(stopped).toBeVisible({ timeout: 12_000 });
        expect(keys).toEqual([keys[0], keys[0]]);
        await expect(composer(page)).toHaveValue(draft);
        await expect(partial).toHaveCount(1);
        await expect(thread(page).getByText("Late fragment", { exact: true })).toHaveCount(1);
        await sendText(page, siblingPrompt);
        await expect(thread(page).getByText(siblingText, { exact: true })).toBeVisible();
        await expect(stopped).toHaveCount(1);
        await expect(thread(page).getByText("Late fragment", { exact: true })).toHaveCount(1);
        expect(instance.provider.starts.map(start => start.prompt)).toEqual([stopPrompt, siblingPrompt]);
        expect(instance.provider.errors).toEqual([]);
      });
    }

    test(`[CHAT-028] provider interruption preserves partial output and draft with incrementalOutput=${stream}`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream });
      const interrupted = thread(page).getByText("Execution interrupted", { exact: true });
      const partial = thread(page).getByText(liveText, { exact: true });
      await openFreshChat(page, instance.origin);
      try {
        await sendText(page, failurePrompt);
        await expect(partial).toBeVisible();
        await expect(button(page, "Stop run")).toBeEnabled();
        await expect(interrupted).toHaveCount(0);
        await composer(page).fill(draft);
      } finally { instance.provider.stream.finishStream.resolve(); }
      await expect(interrupted).toBeVisible();
      await expect(thread(page).getByText(/The task may have made changes/)).toBeVisible();
      await expect(thread(page).getByRole('button', { name: 'View execution history' })).toBeEnabled();
      await expect(button(page, "Stop run")).toHaveCount(0);
      await expect(thread(page).getByText("Stopped", { exact: true })).toHaveCount(0);
      await expect(partial).toHaveCount(1);
      await page.reload();
      await expect(interrupted).toHaveCount(1);
      const tools = thread(page).locator('.chat-tool-group');
      await expect(tools.locator('.chat-tool-summary')).toContainText('2 interrupted');
      await expect(tools.locator('.chat-tool-summary')).toContainText('1 without results');
      await tools.locator('.chat-tool-summary').click();
      await expect(tools.locator('.chat-trace-trigger')).toHaveText([/Argument generation interrupted/, /Tool execution interrupted/, /No tool result received/]);
      await expect(partial).toHaveCount(1);
      await expect(composer(page)).toHaveValue(draft);
      await sendText(page, siblingPrompt);
      await expect(thread(page).getByText(siblingText, { exact: true })).toBeVisible();
      expect(instance.provider.stop.aborts).toHaveLength(0);
      expect(instance.provider.starts.map(start => start.prompt)).toEqual([failurePrompt, siblingPrompt]);
    });
  }
});

for (const action of ["Discard report", "Cancel question", "Stop run"]) {
  test(`[CHAT-024] [CHAT-052] ${action} resolves the pending question and permits the next turn`, async ({ page }) => {
    await using instance = await createChatRecoveryInstance();
    await openFreshChat(page, instance.origin);
    await sendText(page, prompt);
    const pending = thread(page).getByText(question, { exact: true });
    await expect(pending).toBeVisible();
    await composer(page).fill(draft);
    if (action === "Discard report") {
      await page.getByRole("radio", { name: action }).check();
      await button(page, "Submit answer").click();
    } else {
      await button(page, action).click();
    }
    await expect(pending).toHaveCount(0);
    await expect(button(page, "Stop run")).toHaveCount(0, { timeout: 12_000 });
    if (action === "Stop run") {
      await expect(thread(page).getByText("Stopped", { exact: true })).toBeVisible();
    } else {
      expect(instance.provider.answers).toEqual([action === "Discard report" ? { decision: "submit", value: 1 } : { decision: "cancel" }]);
      await expect(thread(page).getByText(finalText, { exact: true })).toHaveCount(1);
    }
    await expect(composer(page)).toHaveValue(draft);
    await sendText(page, siblingPrompt);
    await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(1);
    await page.reload();
    await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(1);
    await expect(pending).toHaveCount(0);
    await expect(thread(page).getByText(prompt, { exact: true })).toHaveCount(1);
    await expect(thread(page).getByText(liveText, { exact: true })).toHaveCount(1);
    await expect(thread(page).locator(".chat-trace-trigger")).toHaveCount(1);
    expect(instance.provider.starts.map(start => start.prompt)).toEqual([prompt, siblingPrompt]);
  });
}

test("[CHAT-024] [CHAT-052] losing an answer response does not repeat the decision or tool trace", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  await sendText(page, prompt);
  await page.getByRole("radio", { name: "Keep report" }).check();
  let answers = 0;
  await page.route("**/api/web/call", async route => {
    const { target, args } = route.request().postDataJSON();
    if (target !== "chat.execute" || args.kind !== "answer") return route.continue();
    answers++;
    await readJson(await route.fetch());
    await route.abort("failed");
  });
  await button(page, "Submit answer").click();
  await expect(thread(page).getByText(finalText, { exact: true })).toHaveCount(1);
  await page.reload();
  await expect(thread(page).getByText(finalText, { exact: true })).toHaveCount(1);
  await expect(thread(page).getByText(question, { exact: true })).toHaveCount(0);
  const trace = thread(page).locator(".chat-trace-trigger");
  await expect(trace).toHaveCount(1);
  await trace.click();
  await expect(thread(page).getByText("Read the synthetic report", { exact: true })).toBeVisible();
  expect(answers).toBe(1);
  expect(instance.provider.answers).toEqual([{ decision: "submit", value: 0 }]);
});

for (const viewport of viewports) {
  test(`[CHAT-050] [CHAT-054] streaming follows the bottom but preserves manual scroll at ${viewport.width}`, async ({ page }) => {
    await using instance = await createChatRecoveryInstance({ stream: true });
    const stream = instance.provider.stream;
    try {
      await openFreshChat(page, instance.origin);
      await page.setViewportSize(viewport);
      if (viewport.width === 1440) {
        await sendText(page, siblingPrompt);
        await expect(thread(page).getByText(siblingText, { exact: true })).toBeVisible();
        await expect(button(page, "Stop run")).toHaveCount(0);
      }
      await sendText(page, streamPrompt);
      await stream.initialOutput.promise;
      await expect(thread(page).getByText(streamText(75), { exact: true })).toBeVisible();
      const scroller = page.locator(".chat-scroller .renderer-scroll-area");
      const gap = () => scroller.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop);
      // The initial 75 words may fit on desktop. Constrain the reading area until the next chunk.
      await scroller.evaluate(el => { el.style.maxHeight = '100px'; });
      await expect.poll(() => scroller.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(50);
      await expect.poll(gap).toBeLessThanOrEqual(2);
      await scroller.evaluate(el => { el.scrollTop = 10; });
      await expect(page.locator('.chat-progress-jump')).toBeVisible();
      await scroller.evaluate(el => { el.scrollTop = el.scrollHeight; });
      await expect(page.locator('.chat-progress-jump')).toBeHidden();
      stream.appendOffline.resolve();
      await stream.appended.promise;
      await expect(thread(page).getByText(streamText(325), { exact: true })).toHaveCount(1, { timeout: 12_000 });
      await expect.poll(gap).toBeLessThanOrEqual(2);
      await scroller.evaluate(el => { el.style.maxHeight = ''; });
      await expect.poll(() => scroller.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(50);
      await expect.poll(gap).toBeLessThanOrEqual(2);
      await scroller.evaluate(el => { el.scrollTop = 10; });
      await expect.poll(gap).toBeGreaterThan(30);
      stream.finishStream.resolve();
      await expect(thread(page).getByText(streamText(350), { exact: true })).toHaveCount(1);
      await expect(button(page, "Stop run")).toHaveCount(0);
      await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBeLessThanOrEqual(12);
      await page.locator(".chat-scroller .scroll-new-content").click();
      await expect.poll(gap).toBeLessThanOrEqual(2);
      await expect(composer(page)).toBeInViewport();
    } finally {
      stream.appendOffline.resolve();
      stream.finishStream.resolve();
    }
  });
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
  const problem = () => page.getByRole("article").filter({ has: page.getByRole("heading", { name: "files", exact: true }) });
  const currentChat = () => page.getByRole("link", { name: /Continue the existing report/ });
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
    await expect(decision()).toBeVisible();
    await expect(problem().getByRole("link")).toHaveAttribute("href", `/modules/${instance.modules.get("files")!.id}`);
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

test("[WEB-077] stopped transfer keeps messages, attachment bytes and Files without replaying login or work", async ({ page }) => {
  test.setTimeout(100_000);
  await using source = await createChatRecoveryInstance();
  await openFreshChat(page, source.origin);
  const bytes = Buffer.from(picture.base64, "base64");
  await page.locator('.chat-composer input[type="file"]').setInputFiles({ name: picture.name, mimeType: picture.mime, buffer: bytes });
  await expect(page.locator(".chat-draft-files").getByRole("button", { name: picture.name, exact: true })).toBeVisible();
  await composer(page).fill(siblingPrompt);
  await button(page, "Send").click();
  await expect(thread(page).getByText(siblingText, { exact: true })).toBeVisible({ timeout: 15000 });
  const conversation = new URL(page.url()).searchParams.get("conversation");
  expect(conversation).toBeTruthy();
  const file = "reports/迁移测试.txt";
  expect(await source.document(file, "before transfer")).toMatchObject({ ok: true });
  const backup = join(source.dataDir, "transfer.db");
  await page.goto("about:blank");
  await source.exportStopped(backup);
  await using target = await createChatRecoveryInstance({ restore: backup });
  const api = target.origin + "/api/web";
  expect((await page.request.get(api + "/pages/chat/main")).status()).toBe(401);
  await readJson(await page.request.post(api + "/auth/setup", { headers: { Authorization: "Bearer " + setupKey }, data: { password } }));
  await page.context().clearCookies();
  await readJson(await page.request.post(api + "/auth/login", { data: { password } }));
  await expect.poll(async () => (await page.request.get(api + "/pages/chat/main")).status()).toBe(200);
  const current = await readJson<{ generation: { last: { observations: { name: string }[] } } }>(await page.request.get(api + "/generations/current"));
  expect(current.generation.last.observations.map(item => item.name)).toEqual(expect.arrayContaining(["web", "chat", "files"]));
  const { revision } = await readJson<{ revision: string }>(await page.request.get(api + "/pages/chat/main"));
  const data = { target: "chat.read", args: { id: conversation }, page: { module: "chat", id: "main", revision } };
  const read = await readJson<{ json: string }>(await page.request.post(api + "/call", { data }));
  const saved = JSON.parse(read.json) as Conversation;
  expect(saved.messages[0]).toMatchObject({ text: siblingPrompt, attachments: [{ name: picture.name }] });
  const ref = "chat/" + conversation + "/" + saved.messages[0]!.attachments![0]!.id;
  const download = await page.request.get(api + "/pages/chat/main/file?" + new URLSearchParams({ ref, revision }));
  expect(download.ok()).toBe(true);
  expect(await download.body()).toEqual(bytes);
  await page.goto(target.origin + "/p/chat/main?conversation=" + conversation);
  await expect(thread(page).getByText(siblingText, { exact: true })).toHaveCount(1);
  expect(await target.document(file)).toMatchObject({ content: "before transfer" });
  expect(await target.document(file, "after transfer")).toMatchObject({ ok: true });
  expect(await target.document(file)).toMatchObject({ content: "after transfer" });
  expect(target.provider.starts).toHaveLength(0);
  await page.goto(target.origin + "/p/chat/main?new=1");
  await chooseModel(page);
  await composer(page).fill(siblingPrompt);
  await button(page, "Send").click();
  await expect(thread(page).getByText(siblingText, { exact: true })).toBeVisible({ timeout: 15000 });
  expect(target.provider.starts).toHaveLength(1);
  await page.goto("about:blank");
  await target.stopDrained();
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
  wrongOwner.set("ref", `files/${asset!.id}`);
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
      await expect.poll(async () => (await page.request.get(instance.origin + '/api/web/pages/files/workspace')).status()).toBe(200);
      const viewer = await registration("files", "workspace");
      for (const [name, id, pageRegistration] of [["chat", "main", chat], ["files", "workspace", viewer]] as const) {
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
          else if (viewport.width < 1280) await page.locator(".chat-sidebar-toggle").click();
          await catalogStarted.promise;
          const sidebar = page.locator(mobile ? ".chat-sidebar-sheet" : ".workspace-sidebar");
          await expect(sidebar.locator(".chat-project .chat-folder-trigger").getByText(project, { exact: true })).toBeVisible();
          if (viewport.width < 1280) await page.keyboard.press("Escape");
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

      await test.step("[FOUND-021] Render a Provider file link beginning at the start of a Markdown paragraph", async () => {
        await expect(thread(page).getByRole("link", { name: unindentedFileLabel, exact: true })).toBeVisible();
      });
      if (viewport.width === 1440) await test.step('Open the bound workspace tree', async () => {
        await page.evaluate(() => document.addEventListener('click', () => performance.mark('open-tree'), { capture:true, once:true }));
        await page.getByRole('button', {name:'Extensions',exact:true}).click();
        await page.waitForFunction(() => document.querySelector('.files-tree-row [title="report.txt"]')?.getClientRects().length);
        console.log('tree-visible-ms', Math.round(await page.evaluate(() => performance.measure('tree','open-tree').duration)));
        await page.locator('.workspace-panel-actions button').last().click();
      });
      await test.step("Open the registered file preview and reject a different session or changed file", async () => {
        const metadata = page.waitForResponse(response => new URL(response.url()).pathname === "/api/web/file-preview" && response.request().method() === "POST");
        await page.evaluate(() => document.addEventListener('click', () => performance.mark('open-file'), { capture:true, once:true }));
        await thread(page).getByRole("link", { name: fileLabel, exact: true }).click();
        const open = await metadata;
        expect(open.request().postDataJSON()).toMatchObject({ providerId, path: instance.report, action: "stat" });
        expect(open.ok(), await open.text()).toBe(true);
        const preview = await open.json() as { url: string };
        const dialog = page.locator('.chat-file-pane');
        const closePreview = () => dialog.getByRole('button', { name: /^(Close |关闭 )report\.txt$/ }).click();
        await page.waitForFunction(line => {
          if (!document.querySelector<HTMLElement>('.chat-file-pane')?.innerText?.includes(line)) return false;
          performance.mark('file-visible');
          return true;
        }, originalContents.trim().split('\n')[1]!);
        console.log('file-visible-ms', viewport.width, await page.evaluate(() => {
          const { startTime, duration } = performance.measure('preview','open-file','file-visible');
          return JSON.stringify({ total:Math.round(duration), requests:performance.getEntriesByType('resource')
            .filter(r => r.startTime >= startTime && /file-preview|pages\/files|page-vendors/.test(r.name))
            .map(r => [r.name.includes('file-preview') ? 'preview' : 'asset', Math.round(r.startTime-startTime), Math.round(r.duration)]) });
        }));
        await expect(dialog.getByText(originalContents.trim().split("\n")[1]!, { exact: true })).toBeVisible();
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
        await closePreview();
        await expect(dialog).toHaveCount(0);
        await thread(page).getByRole("link", { name: fileLabel, exact: true }).click();
        await expect(dialog.getByText(changedContents.trim(), { exact: true })).toBeVisible();
        await closePreview();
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
    await instance.provider.stream.initialOutput.promise;
    await expect(thread(page).getByText(streamText(75), { exact: true })).toBeVisible();
    expect(instance.provider.stream.transcriptReads()).toBe(0);
    await page.context().setOffline(true);
    const reconnect = instance.disconnectEvents();
    try {
      await expect(page.getByText(/Disconnected\. The task was running|连接中断，最后确认时正在执行/)).toBeVisible();
      instance.provider.stream.appendOffline.resolve();
      await instance.provider.stream.appended.promise;
      await expect(thread(page).getByText(streamText(75), { exact: true })).toBeVisible();
    } finally {
      reconnect();
      await page.context().setOffline(false);
    }
    await expect(thread(page).getByText(streamText(325), { exact: true })).toHaveCount(1, { timeout: 12000 });
    await expect(page.getByText(/Disconnected\. The task was running|连接中断，最后确认时正在执行/)).toHaveCount(0);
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
