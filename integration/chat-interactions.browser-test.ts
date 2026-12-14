import { buildChronaPage } from '../sdk/build-page';
import type { Page } from "@playwright/test";
import { expect, test, viewports } from "../browser-test.fixture";
import { button, chooseModel, composer, openFreshChat, thread } from "./chat-page.fixture";
import { createChatRecoveryInstance, picture, tracePrompt, alternateProviderId, markdownPrompt, reportParts, model, siblingPrompt, siblingText, prompt, question, finalText } from "./chat-recovery.fixture";

const draft = "下一轮的输入 🙂";
const item = (page: Page, name: string) => page.getByRole("menuitem", { name, exact: true });
const sidebar = (page: Page) => page.locator(".workspace-sidebar");
const more = (page: Page, title = siblingPrompt) => button(page, `${title} · More actions`);
const reply = (page: Page) => thread(page).getByText(siblingText, { exact: true });
async function send(page: Page, text = siblingPrompt) {
  await composer(page).fill(text);
  await button(page, "Send").click();
}
async function existing(page: Page, origin: string) {
  await openFreshChat(page, origin);
  await send(page);
  await expect(reply(page)).toBeVisible();
  await expect(button(page, "Stop run")).toHaveCount(0);
  await composer(page).fill(draft);
}
async function action(page: Page, name: string) {
  await button(page, "Conversation actions").click();
  await item(page, name).click();
}

for (const stream of [false, true]) {
  for (const viewport of viewports) {
    test(`[CHAT-028] [CHAT-054] staged Markdown and copy ${viewport.width} incrementalOutput=${stream}`, async ({ page }) => {
      await using instance = await createChatRecoveryInstance({ stream });
      const { updateTool, nextTool, finishStream } = instance.provider.stream;
      await openFreshChat(page, instance.origin);
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: instance.origin });
      await page.setViewportSize(viewport);
      const content = thread(page);
      const code = content.locator("pre");
      const cells = content.getByRole("cell");
      const stop = button(page, "Stop run");
      const done = content.getByText("Report complete.", { exact: true });
      const copy = async (name: string, value: string) => {
        await button(page, name).click();
        await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(value);
      };
      try {
        await send(page, markdownPrompt);
        await expect(content.locator("strong").filter({ hasText: "进度" })).toHaveCount(1);
        await expect(code).toHaveText("const value =");
        await expect(stop).toBeEnabled();
        await expect(cells).toHaveCount(0);
        await copy("Copy message", reportParts[0]);
        updateTool.resolve();
        await expect(code).toHaveText("const value = 42;");
        await expect(cells).toHaveText(["Alpha", "Ready"]);
        await expect(stop).toBeEnabled();
        await expect(done).toHaveCount(0);
        await composer(page).fill(draft);
        nextTool.resolve();
        await expect(cells).toHaveText(["Alpha", "Ready", "Beta", "Done"]);
        await expect(content).toContainText("长行abc".repeat(500));
        await expect(code).toHaveCount(1);
        await expect(done).toHaveCount(0);
        await expect(stop).toBeEnabled();
        await expect(composer(page)).toBeInViewport();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
        await copy("Copy message", reportParts.slice(0, 3).join(""));
      } finally { updateTool.resolve(); nextTool.resolve(); finishStream.resolve(); }
      await expect(done).toHaveCount(1);
      await expect(stop).toHaveCount(0);
      await expect(composer(page)).toHaveValue(draft);
      await copy("Copy this output", reportParts.join(""));
      await page.reload();
      await expect(done).toHaveCount(1);
      await expect(code).toHaveText("const value = 42;");
      await expect(cells).toHaveText(["Alpha", "Ready", "Beta", "Done"]);
    });
  }
}

test("[CHAT-013] [CHAT-014] [CHAT-057] rename, search, pin and archive a conversation without losing its draft", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  const title = "Project 搜索 42";
  await more(page).click();
  await item(page, "Rename").click();
  await page.getByRole("dialog").locator('input[name="title"]').fill(title);
  await button(page, "Save").click();
  await expect(more(page, title)).toBeVisible();
  const search = page.getByRole("textbox", { name: "Search conversations" });
  await search.fill(siblingText);
  await expect(sidebar(page).locator('[data-group="results"]')).toContainText(title);
  const filter = page.getByRole('combobox', { name: 'Filter conversations' });
  await filter.click();
  await page.getByRole('option', { name: 'Needs your reply' }).click();
  await expect(sidebar(page).getByText('No matching conversations')).toBeVisible();
  await filter.click();
  await page.getByRole('option', { name: 'Conversations', exact: true }).click();
  await expect(more(page, title)).toBeVisible();
  await search.fill("not a matching title");
  await expect(sidebar(page).getByText('No matching conversations')).toBeVisible();
  await expect(more(page, title)).toHaveCount(0);
  await search.fill("project 搜索");
  await expect(more(page, title)).toBeVisible();
  await search.clear();
  await more(page, title).click();
  await item(page, "Pin").click();
  await expect(sidebar(page).locator('[data-group="pinned"]')).toContainText(title);
  await page.reload();
  await expect(sidebar(page).locator('[data-group="pinned"]')).toContainText(title);
  await more(page, title).click();
  await item(page, "Archive").click();
  await expect(more(page, title)).toHaveCount(0);
  await button(page, "Archived").click();
  await more(page, title).click();
  await item(page, "Unarchive").click();
  await expect(more(page, title)).toHaveCount(0);
  await button(page, "Back to all chats").click();
  await sidebar(page).getByText(title, { exact: true }).click();
  await expect(reply(page)).toHaveCount(1);
  await expect(composer(page)).toHaveValue(draft);
});

test("[CHAT-074] paged results ignore a late query and preserve the selected draft", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  const search = page.getByRole('textbox', { name: 'Search conversations' });
  const results = sidebar(page).locator('[data-group="results"]');
  const release = Promise.withResolvers<void>();
  let held = false;
  const staleDelivered = Promise.withResolvers<void>();
  await page.route('**/api/web/call', async route => {
    const { target, args } = route.request().postDataJSON();
    if (target !== 'chat.list' || !args.query) return route.continue();
    const stale = args.query === 'old';
    if (stale) { held = true; await release.promise; }
    const title = stale ? 'Stale row' : args.cursor === 'page2' ? 'Second result' : 'First result';
    const items = [{ id: title, title, archived: false }];
    await route.fulfill({ json: { json: JSON.stringify({ items, nextCursor: args.cursor || stale ? null : 'page2' }) } });
    if (stale) staleDelivered.resolve();
  });
  try {
    await search.fill('old');
    await expect.poll(() => held).toBe(true);
    await search.fill('current');
    await expect(results).toContainText('First result');
    await button(page, 'Show more conversations').click();
    await expect(results).toContainText('Second result');
  } finally { release.resolve(); }
  await staleDelivered.promise;
  await expect(results.locator('li')).toHaveCount(2);
  await expect(results).not.toContainText('Stale row');
  await search.clear();
  await expect(more(page)).toBeVisible();
  await expect(composer(page)).toHaveValue(draft);
});

test("[CHAT-074] waiting filter tracks an active question in another tab", async ({ page, context }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const other = await context.newPage();
  try {
    await other.setViewportSize({ width: 1440, height: 900 });
    await other.goto(page.url());
    await other.getByRole('combobox', { name: 'Filter conversations' }).click();
    await other.getByRole('option', { name: 'Needs your reply' }).click();
    await expect(sidebar(other).getByText('No matching conversations')).toBeVisible();
    await send(page, prompt);
    await button(page, 'Go to questions (1)').click();
    await expect(page.getByRole('radio').first()).toBeFocused();
    await expect(sidebar(other).getByText(prompt, { exact: true })).toBeVisible();
    await button(page, 'Cancel question').click();
    await expect(thread(page).getByText(finalText, { exact: true })).toBeVisible();
    await expect(sidebar(other).getByText('No matching conversations')).toBeVisible();
  } finally { await other.close(); }
});

test("[CHAT-075] local commands respect composition, paths and draft editing without a run", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const input = composer(page);
  const menu = page.getByRole('group', { name: 'Command list' });
  const executionRequests: string[] = [];
  await page.route('**/api/web/call', async route => {
    const { target } = route.request().postDataJSON();
    if (target !== 'chat.create' && target !== 'chat.execute') return route.continue();
    executionRequests.push(target);
    await route.abort();
  });
  for (const literal of ['/home/saya', '/model\nkeep this text', '/unknown']) {
    await input.fill(literal);
    await expect(menu).toHaveCount(0);
  }
  await input.fill('/help');
  await input.press('Enter');
  await expect(menu.getByRole('button')).toHaveCount(8);
  await input.press('ArrowDown');
  await input.press('Tab');
  await expect(input).toHaveValue('/new');
  await input.fill('/mo');
  await expect(menu).toBeVisible();
  await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(input).toHaveValue('/mo');
  await input.press('Tab');
  await expect(input).toHaveValue('/model');
  await input.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(input).toHaveValue('/model');
  await input.evaluate(el => {
    const textarea = el as HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, '/mo');
    textarea.dispatchEvent(new InputEvent('input', { bubbles: true }));
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  });
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await input.fill('/status');
  await menu.getByRole('button').click();
  await expect(page.getByRole('button', { name: 'Dismiss status' })).toBeVisible();
  await expect(input).toHaveValue('');
  expect(executionRequests).toEqual([]);
  expect(instance.provider.starts).toHaveLength(0);
});

test("[CHAT-075] conversation commands open settings, tools, history and a new draft", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  for (const command of ['settings', 'tools', 'history']) {
    await composer(page).fill('/' + command);
    await composer(page).press('Enter');
    const dialog = page.getByRole('dialog', { name: command === 'history' ? 'Run history' : 'Conversation settings' });
    await expect(dialog).toBeVisible();
    if (command === 'tools') await expect(dialog.locator('#chat-tool-search')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
  await composer(page).fill('/new');
  await composer(page).press('Enter');
  await expect(page).not.toHaveURL(/conversation=/);
  await expect(composer(page)).toHaveValue('');
  expect(instance.provider.starts).toHaveLength(1);
});

test('[CHAT-079] quote selection, edit a long draft, search and inspect a turn without sending', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  await reply(page).evaluate(el => {
    const selected = document.createRange();
    selected.setStart(el.firstChild!, 4);
    selected.setEnd(el.firstChild!, 10);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(selected);
  });
  await thread(page).getByRole('button', { name: 'Quote message' }).last().click();
  await expect(composer(page)).toHaveValue(draft + '\n\n> second\n\n');
  await action(page, 'Expand editor');
  const editor = page.getByRole('dialog').locator('textarea');
  const long = 'long line\n'.repeat(80);
  await editor.fill(long);
  await button(page, 'Collapse editor').click();
  await expect(composer(page)).toHaveValue(long);
  await action(page, 'Search messages');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox').fill('is complete');
  await dialog.getByText(siblingText).click();
  await expect(dialog).toHaveCount(0);
  await expect(reply(page)).toBeInViewport();
  await action(page, 'Run history');
  await expect(dialog.getByRole('button').filter({ hasText: 'Completed' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(composer(page)).toHaveValue(long);
  expect(instance.provider.starts).toHaveLength(1);
});

test('[CHAT-078] resource suggestions are scoped to the active context and never auto-send', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const input = composer(page);
  const menu = page.locator('.chat-command-list');
  await send(page, prompt);
  await button(page, 'Cancel question').click();
  await expect(thread(page).getByText(finalText, { exact: true })).toBeVisible();
  await input.fill('$wee');
  await expect(menu.getByText('$weekly-note')).toBeVisible();
  await input.press('Tab');
  await expect(input).toHaveValue('/skill:weekly-note ');
  await input.fill('test@example.com');
  await expect(menu).toHaveCount(0);
  await input.fill('Look at @report');
  await expect(menu.getByText(/report\.txt/)).toBeVisible();
  await input.press('Enter');
  await expect(input).toHaveValue('Look at ' + JSON.stringify(instance.report) + ' ');
  await button(page, 'New tab').click();
  await input.fill('$wee');
  await expect(menu).toHaveCount(0);
  expect(instance.provider.starts).toHaveLength(1);
});

test('[CHAT-077] actions on a different conversation offer copy only and never change the active draft', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  const artifact = await buildChronaPage({ entry: import.meta.dir + '/draft-action.fixture.tsx', module: 'file-viewer' });
  await instance.registerViewerAction({ ...artifact, id: 'note', title: 'Note', surface: 'modal', match: { slot: 'chat.conversation-actions' } });
  await existing(page, instance.origin);
  await button(page, 'New tab').click();
  await composer(page).fill('keep this draft');
  const original = page.url();
  await more(page).click();
  await item(page, 'Note · file-viewer').click();
  await button(page, 'Use in conversation').click();
  await expect(page.getByText(/Copy the text you need/)).toBeVisible();
  await expect(button(page, 'Insert into draft')).toHaveCount(0);
  await button(page, 'Cancel').click();
  await expect(page).toHaveURL(original);
  await expect(composer(page)).toHaveValue('keep this draft');
  expect(instance.provider.starts).toHaveLength(1);
});

test('[CHAT-077] app commands and menu offer text only after confirmation and version check', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  const artifact = await buildChronaPage({ entry: import.meta.dir + '/draft-action.fixture.tsx', module: 'file-viewer' });
  const definition = { ...artifact, id: 'weekly', title: 'Weekly', surface: 'modal',
    match: { slot: 'chat.commands', command: 'weekly', conversationAction: true } };
  await instance.registerViewerAction(definition);
  await instance.registerViewerAction({ ...definition, id: 'second', title: 'Other model', match: { slot: 'chat.commands', command: 'model' } });
  await openFreshChat(page, instance.origin);
  const input = composer(page);
  await input.fill('/model');
  await expect(page.locator('.chat-command-list button')).toHaveCount(2);
  await input.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Select model' })).toBeVisible();
  await page.keyboard.press('Escape');
  await input.fill('/weekly');
  await page.locator('.chat-command-list button').click();
  await button(page, 'Use in new draft').click();
  await expect(input).toHaveValue('/weekly');
  await button(page, 'Insert into draft').click();
  await expect(input).toHaveValue('Weekly summary');
  expect(instance.provider.starts).toHaveLength(0);
  await input.fill(siblingPrompt);
  await expect(input).toHaveValue(siblingPrompt);
  await input.press('Enter');
  await expect(reply(page)).toBeVisible();
  await input.fill('left right');
  await input.evaluate(el => (el as HTMLTextAreaElement).setSelectionRange(5, 5));
  await action(page, 'Weekly · file-viewer');
  await button(page, 'Use in conversation').click();
  await button(page, 'Insert into draft').click();
  await expect(input).toHaveValue('left Weekly summaryright');
  await more(page).click();
  await item(page, 'Weekly · file-viewer').click();
  await button(page, 'Use in conversation').click();
  await instance.registerViewerAction({ ...definition, title: 'New version' });
  await button(page, 'Insert into draft').click();
  await expect(page.getByText(/Copy the text you need/)).toBeVisible();
  await expect(input).toHaveValue('left Weekly summaryright');
  expect(instance.provider.starts).toHaveLength(1);
});

test('[CHAT-076] desktop tabs preserve independent unsent drafts through reload and reopen', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const tabs = page.getByRole('navigation', { name: 'Open conversations' });
  await composer(page).fill('Alpha draft');
  await button(page, 'New tab').click();
  await expect(composer(page)).toHaveValue('');
  await composer(page).fill('Beta draft');
  await composer(page).evaluate(el => (el as HTMLTextAreaElement).setSelectionRange(3, 3));
  await page.reload();
  await expect(composer(page)).toHaveValue('Beta draft');
  await expect.poll(() => composer(page).evaluate(el => (el as HTMLTextAreaElement).selectionStart)).toBe(3);
  await tabs.getByText('New draft 1', { exact: true }).click();
  await expect(composer(page)).toHaveValue('Alpha draft');
  await button(page, 'Close tab New draft 1').click();
  await expect(composer(page)).toHaveValue('Beta draft');
  await button(page, 'Reopen closed tab').click();
  await expect(composer(page)).toHaveValue('Alpha draft');
  expect(instance.provider.starts).toHaveLength(0);
});

test('[CHAT-076] ten tabs share one editor and closing others respects pinned drafts', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const tabs = page.locator('.chat-tab');
  await composer(page).fill('pinned draft');
  await button(page, 'Pin tab').click();
  for (let index = 1; index < 10; index++) {
    await button(page, 'New tab').click();
    await expect(tabs).toHaveCount(index + 1);
  }
  await expect(composer(page)).toHaveCount(1);
  await composer(page).fill('working draft');
  await button(page, 'Tab actions').click();
  await item(page, 'Close other tabs').click();
  await expect(tabs).toHaveCount(2);
  await tabs.last().dragTo(tabs.first());
  await expect(tabs.first().locator('[aria-current="page"]')).toHaveCount(1);
  await tabs.last().locator('.chat-tab-title').click();
  await expect(composer(page)).toHaveValue('pinned draft');
  await tabs.first().locator('.chat-tab-title').click();
  await expect(composer(page)).toHaveValue('working draft');
  expect(instance.provider.starts).toHaveLength(0);
});

test('[CHAT-076] late creation does not reopen a closed draft or steal focus', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const release = Promise.withResolvers<void>();
  let held = false;
  await page.route('**/api/web/call', async route => {
    if (route.request().postDataJSON().target === 'chat.create') {
      held = true;
      await release.promise;
    }
    await route.continue();
  });
  try {
    await send(page);
    await expect.poll(() => held).toBe(true);
    await button(page, 'Close tab New draft 1').click();
    await composer(page).fill(draft);
  } finally { release.resolve(); }
  await expect(more(page)).toBeVisible();
  await expect(composer(page)).toHaveValue(draft);
  await expect(page.locator('.chat-tab')).toHaveCount(1);
  await button(page, 'Reopen closed tab').click();
  await expect(reply(page)).toBeVisible();
  expect(instance.provider.starts).toHaveLength(1);
});

test('[CHAT-076] creating two conversations in reverse order keeps the right tab and run', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const release = Promise.withResolvers<void>();
  let held = false;
  await page.route('**/api/web/call', async route => {
    if (!held && route.request().postDataJSON().target === 'chat.create') {
      held = true;
      await release.promise;
    }
    await route.continue();
  });
  const tabs = page.getByRole('navigation', { name: 'Open conversations' });
  try {
    await send(page, siblingPrompt);
    await expect.poll(() => held).toBe(true);
    await button(page, 'New tab').click();
    await chooseModel(page);
    await send(page, prompt);
    await expect(thread(page).getByText(question)).toBeVisible();
    await composer(page).fill(draft);
  } finally { release.resolve(); }
  await expect(tabs.getByText(siblingPrompt, { exact: true })).toBeVisible();
  await expect(composer(page)).toHaveValue(draft);
  await button(page, 'Close tab ' + prompt).click();
  await expect(reply(page)).toBeVisible();
  await expect(composer(page)).toHaveValue('');
  await button(page, 'Reopen closed tab').click();
  await expect(thread(page).getByText(question)).toBeVisible();
  await expect(composer(page)).toHaveValue(draft);
  await button(page, 'Cancel question').click();
  await expect(thread(page).getByText(finalText, { exact: true })).toBeVisible();
  expect(instance.provider.starts).toHaveLength(2);
});

test("[CHAT-015] cancel delete, then delete and reload without reviving the chat", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  const original = page.url();
  for (const decision of ["Cancel", "Delete conversation"]) {
    await more(page).click();
    await item(page, "Delete conversation").click();
    await page.getByRole("alertdialog").getByRole("button", { name: decision, exact: true }).click();
    if (decision === "Cancel") {
      await expect(composer(page)).toHaveValue(draft);
      await expect(reply(page)).toBeVisible();
    }
  }
  await expect(page).not.toHaveURL(original);
  await expect(more(page)).toHaveCount(0);
  await page.reload();
  await expect(composer(page)).toHaveValue("");
  await expect(more(page)).toHaveCount(0);
  await expect(reply(page)).toHaveCount(0);
});

test("[CHAT-014] reset confirmation preserves history and only changes the next execution context", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  const title = "Start a new context";
  const { starts } = instance.provider;
  for (const decision of ["Cancel", title]) {
    await action(page, title);
    await page.getByRole("alertdialog").getByRole("button", { name: decision, exact: true }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(composer(page)).toHaveValue(draft);
    const count = starts.length;
    await expect(reply(page)).toHaveCount(count);
    await send(page);
    await expect(reply(page)).toHaveCount(count + 1);
    await expect(button(page, "Stop run")).toHaveCount(0);
    await composer(page).fill(draft);
  }
  expect(starts[1].sessionDir).toBe(starts[0].sessionDir);
  expect(starts[2].sessionDir).not.toBe(starts[1].sessionDir);
  await page.reload();
  await expect(reply(page)).toHaveCount(3);
});

test("[CHAT-011] [CHAT-051] switching providers requires a new context and preserves the rejected draft", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  const selected = page.locator(".chat-model-button");
  await expect(selected).toHaveText(model.label);
  await selected.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Local · Alternate", exact: true }).click();
  await dialog.getByText("Alternate Chat", { exact: true }).click();
  await expect(selected).toHaveText("Alternate Chat");
  await page.reload();
  await expect(selected).toHaveText("Alternate Chat");
  await expect(composer(page)).toHaveValue(draft);
  await expect(reply(page)).toHaveCount(1);
  await send(page);
  await expect(page.getByRole("alert")).toContainText("提供方已改变");
  await expect(composer(page)).toHaveValue(siblingPrompt);
  expect(instance.provider.starts).toHaveLength(1);
  await action(page, "Start a new context");
  await page.getByRole("alertdialog").getByRole("button", { name: "Start a new context" }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await button(page, "Send").click();
  await expect(reply(page)).toHaveCount(2);
  expect(instance.provider.starts.map(start => start.providerOptions?.model)).toEqual([model.id, "fixture/alternate"]);
});

test("[CHAT-012] [CHAT-051] tool filter, validation and saved settings survive reload", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  await action(page, "Conversation settings");
  const dialog = page.getByRole("dialog");
  const filter = dialog.getByLabel("Search tools");
  const timeout = dialog.getByLabel("Tool confirmation timeout (minutes)");
  await filter.fill("nonexistent-xyz-123");
  await expect(dialog.getByText("No matching tools")).toBeVisible();
  await filter.clear();
  await expect(dialog.locator(".chat-tool-group-trigger").first()).toBeVisible();
  await button(page, "Disable all").click();
  await expect(dialog.locator(".chat-selected-count")).toHaveText("0 selected");
  await timeout.fill("0");
  await button(page, "Save settings").click();
  await expect(timeout).toHaveValue("0");
  await timeout.fill("7");
  await button(page, "Save settings").click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(composer(page)).toHaveValue(draft);
  await action(page, "Conversation settings");
  await expect(timeout).toHaveValue("7");
  await expect(dialog.locator(".chat-selected-count")).toHaveText("0 selected");
});

test("[CHAT-011] [CHAT-051] failed model save can be retried without losing the draft", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  let saves = 0;
  const release = Promise.withResolvers<void>();
  await page.route("**/api/web/call", async route => {
    if (route.request().postDataJSON().target === "chat.draft" && ++saves === 1) {
      await release.promise;
      return route.fulfill({ status: 409, json: { message: "Model save rejected" } });
    }
    await route.continue();
  });
  const selected = page.locator(".chat-model-button");
  const dialog = page.getByRole("dialog");
  const option = dialog.getByText("Second model", { exact: true });
  try {
    await selected.click();
    const search = dialog.getByRole("textbox");
    await search.fill("no-such-model");
    await expect(dialog.getByText("No matching models")).toBeVisible();
    await search.fill("second");
    await option.click();
    await expect.poll(() => saves).toBe(1);
    await expect(selected).toHaveText(model.label);
    await expect(composer(page)).toHaveValue(draft);
  } finally { release.resolve(); }
  await expect(dialog.getByRole("alert")).toContainText("Model save rejected");
  await option.click();
  await expect(selected).toHaveText("Second model");
  await expect(composer(page)).toHaveValue(draft);
  await send(page);
  await expect(reply(page)).toHaveCount(2);
  expect(instance.provider.starts.map(start => start.providerOptions?.model)).toEqual([model.id, "fixture/second"]);
  expect(saves).toBe(2);
});

test("[CHAT-049] [CHAT-053] a failed conversation read can be retried without sending or losing input", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  let reject = true;
  await page.route("**/api/web/call", async route => {
    if (reject && route.request().postDataJSON().target === "chat.read") {
      return route.fulfill({ status: 503, json: { message: "Cannot load history" } });
    }
    await route.continue();
  });
  await page.reload();
  const retry = button(page, "Retry");
  await expect(retry).toBeVisible({ timeout: 12_000 });
  await expect(reply(page)).toHaveCount(0);
  reject = false;
  await retry.click();
  await expect(reply(page)).toHaveCount(1);
  await expect(retry).toHaveCount(0);
  await expect(composer(page)).toHaveValue(draft);
  expect(instance.provider.starts).toHaveLength(1);
});

test("[CHAT-049] [CHAT-050] a delayed history response cannot replace another selection or its draft", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  const original = page.url();
  const id = new URL(original).searchParams.get("conversation");
  const release = Promise.withResolvers<void>();
  let held = false;
  await page.route("**/api/web/call", async route => {
    const { target, args } = route.request().postDataJSON();
    if (target !== "chat.read" || args.id !== id || held) return route.continue();
    const response = await route.fetch();
    held = true;
    await release.promise;
    await route.fulfill({ response });
  });
  try {
    await page.reload();
    await expect.poll(() => held).toBe(true);
    await button(page, "New conversation").click();
    await expect(page).not.toHaveURL(original);
    await composer(page).fill("independent input");
  } finally { release.resolve(); }
  await chooseModel(page);
  await expect(composer(page)).toHaveValue("independent input");
  await send(page, prompt);
  await expect(thread(page).getByText(question)).toBeVisible();
  await expect(reply(page)).toHaveCount(0);
  await composer(page).fill("independent input");
  await sidebar(page).getByText(siblingPrompt, { exact: true }).click();
  await expect(composer(page)).toHaveValue(draft);
  await expect(reply(page)).toHaveCount(1);
  await sidebar(page).getByText(prompt, { exact: true }).click();
  await expect(composer(page)).toHaveValue("independent input");
  await button(page, "Cancel question").click();
  await expect(thread(page).getByText(finalText, { exact: true })).toBeVisible();
});

test("[CHAT-050] typing and navigating a 1000-message history keeps scroll and message nodes stable", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  // Exercise the browser with a large read response without executing 500 model turns.
  await page.route("**/api/web/call", async route => {
    if (route.request().postDataJSON().target !== "chat.read") return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    const conversation = JSON.parse(body.json);
    conversation.messages = Array.from({ length: 1000 }, (_, index) => ({ id: `history-${index}`,
      role: index % 2 ? "assistant" : "user", text: `History line ${index}`, at: conversation.updatedAt }));
    await route.fulfill({ response, json: { ...body, json: JSON.stringify(conversation) } });
  });
  await page.reload();
  const last = thread(page).getByText("History line 999", { exact: true });
  await expect(last).toBeInViewport({ timeout: 15_000 });
  const scroller = page.locator(".chat-scroller .renderer-scroll-area");
  await scroller.evaluate(el => { el.scrollTop = 450; });
  await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBe(450);
  const node = await last.elementHandle();
  await composer(page).pressSequentially("1234567890");
  expect(await node.evaluate(el => el.isConnected)).toBe(true);
  await expect(thread(page).getByText(/^History line \d+$/)).toHaveCount(1000);
  expect(await scroller.evaluate(el => el.scrollTop)).toBe(450);
  const edited = await composer(page).inputValue();
  expect(edited).toContain("1234567890");
  await button(page, "New conversation").click();
  await expect(last).toHaveCount(0);
  await sidebar(page).getByText(siblingPrompt, { exact: true }).click();
  await expect(last).toHaveCount(1);
  await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBe(450);
  await expect(composer(page)).toHaveValue(edited);
});

test("[CHAT-016] [CHAT-050] paste an image alongside a long text draft and keep both after reload", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const text = "多行文本 🙂\n".repeat(512);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: instance.origin });
  await composer(page).focus();
  await page.evaluate(value => navigator.clipboard.writeText(value), text);
  await composer(page).press("Control+v");
  await expect(composer(page)).toHaveValue(text);
  await composer(page).evaluate((el, image) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(atob(image.base64), c => c.charCodeAt(0))], image.name, { type: image.mime }));
    el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
  }, picture);
  const image = page.locator(".chat-draft-files").getByRole("button", { name: picture.name, exact: true });
  await expect(image).toBeVisible();
  await expect(composer(page)).toHaveValue(text);
  await page.reload();
  await expect(image).toBeVisible();
  await expect(composer(page)).toHaveValue(text);
  expect(instance.provider.starts).toHaveLength(0);
});

test("[CHAT-021] [CHAT-050] double click while submission is pending creates one conversation and one Run", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const calls: string[] = [];
  const release = Promise.withResolvers<void>();
  await page.route("**/api/web/call", async route => {
    const { target } = route.request().postDataJSON();
    if (target === "chat.create" || target === "chat.execute") calls.push(target);
    if (target === "chat.execute") await release.promise;
    await route.continue();
  });
  try {
    await composer(page).fill(siblingPrompt);
    await button(page, "Send").dblclick();
    await expect.poll(() => calls).toEqual(["chat.create", "chat.execute"]);
    await expect(thread(page).getByText(siblingPrompt, { exact: true })).toHaveCount(1);
    await expect(button(page, "Send")).toBeDisabled();
  } finally { release.resolve(); }
  await expect(reply(page)).toHaveCount(1);
  await expect(button(page, "Stop run")).toHaveCount(0);
  expect(calls).toEqual(["chat.create", "chat.execute"]);
  expect(instance.provider.starts).toHaveLength(1);
});

test("[CHAT-050] storage quota failure leaves the editor usable and reports unsaved input", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  await composer(page).fill("saved text");
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === sessionStorage && value === "unsaved edit") throw new DOMException("Draft quota exceeded", "QuotaExceededError");
      write.call(this, key, value);
    };
  });
  await composer(page).fill("unsaved edit");
  await expect.soft(composer(page)).toHaveValue("unsaved edit");
  await expect.soft(page.getByRole("alert")).toBeVisible();
  await composer(page).fill("recovered draft");
  await page.reload();
  await expect(composer(page)).toHaveValue("recovered draft");
});

test("[CHAT-050] independent tabs do not overwrite each other's pending input", async ({ page, context }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  const other = await context.newPage();
  try {
    await other.goto(page.url());
    await expect(reply(other)).toBeVisible();
    await composer(other).fill("second tab draft");
    await send(page);
    await expect(reply(page)).toHaveCount(2);
    await expect(reply(other)).toHaveCount(2, { timeout: 12_000 });
    await expect(composer(other)).toHaveValue("second tab draft");
    await other.reload();
    await expect(composer(other)).toHaveValue("second tab draft");
    await expect(composer(page)).toHaveValue("");
    expect(instance.provider.starts).toHaveLength(2);
  } finally { await other.close(); }
});

for (const stream of [false, true]) {
  test(`[CHAT-050] long reply preserves scroll through completion with incrementalOutput=${stream}`, async ({ page }) => {
    await using instance = await createChatRecoveryInstance({ stream });
    const { updateTool, nextTool, finishStream } = instance.provider.stream;
    const view = page.locator(".chat-scroller .renderer-scroll-area");
    const bottomGap = () => view.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop);
    try {
      await openFreshChat(page, instance.origin);
      await page.setViewportSize({ width: 390, height: 844 });
      await send(page, markdownPrompt);
      await expect(thread(page).locator("pre")).toHaveText("const value =");
      updateTool.resolve();
      await expect(thread(page).getByRole("cell")).toHaveCount(2);
      nextTool.resolve();
      await expect(thread(page).getByRole("cell")).toHaveCount(4);
      await expect.poll(() => view.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(100);
      await expect.poll(bottomGap).toBeLessThanOrEqual(2);
      await view.evaluate(el => { el.scrollTop = 40; });
      await expect.poll(bottomGap).toBeGreaterThan(50);
      await expect(button(page, "Stop run")).toBeEnabled();
    } finally { updateTool.resolve(); nextTool.resolve(); finishStream.resolve(); }
    await expect(thread(page).getByText("Report complete.")).toHaveCount(1);
    await expect(button(page, "Stop run")).toHaveCount(0);
    await expect.poll(() => view.evaluate(el => el.scrollTop)).toBe(40);
    await page.locator(".chat-scroller .scroll-new-content").click();
    await expect.poll(bottomGap).toBeLessThanOrEqual(2);
  });
}

test("[CHAT-051] offline provider cannot replace the current model or erase history", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  await page.route("**/api/web/call", async route => {
    if (route.request().postDataJSON().target !== "chat.catalog") return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    const catalog = JSON.parse(body.json);
    Object.assign(catalog.configs[alternateProviderId], { offline: true, offlineReason: "Fixture provider offline" });
    await route.fulfill({ response, json: { ...body, json: JSON.stringify(catalog) } });
  });
  await page.reload();
  await expect(reply(page)).toBeVisible();
  await page.locator(".chat-model-button").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: /Alternate.*Offline/ }).first()).toBeVisible();
  await expect(dialog.getByText("Alternate Chat", { exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".chat-model-button")).toHaveText(model.label);
  await expect(composer(page)).toHaveValue(draft);
  await expect(reply(page)).toHaveCount(1);
});

test("[CHAT-029] [CHAT-052] truncated tool history offers recovery and keeps the remaining calls paired", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  const records = instance.provider.toolItems;
  records.push({ kind: "text", id: "pi:transcript-tail-truncated", at: "", text: "[Pi transcript gap] earlier calls omitted" });
  const at = new Date().toISOString();
  for (let i = 0; i < 40; i++) {
    records.push({ kind: "tool", id: `c-${i}`, callId: `call-${i}`, at, tool: "read", args: JSON.stringify({ path: `file-${i}.txt` }) },
      { kind: "result", id: `r-${i}`, callId: `call-${i}`, at, tool: "read", text: `line ${i}`, error: false });
  }
  await openFreshChat(page, instance.origin);
  await send(page, tracePrompt);
  await expect(reply(page)).toBeVisible();
  await expect(button(page, "Stop run")).toHaveCount(0);
  await page.reload();
  await expect(button(page, "View execution history")).toBeVisible();
  await expect(thread(page)).not.toContainText("[Pi transcript gap]");
  await thread(page).locator(".chat-tool-group > summary").click();
  const rows = thread(page).locator(".chat-trace-trigger");
  await expect(rows).toHaveCount(40);
  await rows.first().click();
  await rows.last().click();
  await expect(thread(page).locator("pre")).toHaveText(["line 0", "line 39"]);
  await button(page, "View execution history").click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("[CHAT-049] [CHAT-050] closing a streaming tab releases the event connection and leaves the Run recoverable", async ({ page, context }) => {
  await using instance = await createChatRecoveryInstance({ stream: true });
  const { updateTool, nextTool, finishStream } = instance.provider.stream;
  const tab = await context.newPage();
  let url: string;
  try {
    await openFreshChat(tab, instance.origin);
    await send(tab, markdownPrompt);
    await expect(thread(tab).locator("pre")).toHaveText("const value =");
    url = tab.url();
    await expect.poll(instance.eventConnections).toBe(1);
    await tab.close();
    await expect.poll(instance.eventConnections).toBe(0);
    updateTool.resolve();
    await page.goto(url);
    await expect(thread(page).getByRole("cell")).toHaveCount(2);
    await expect.poll(instance.eventConnections).toBe(1);
    await expect(button(page, "Stop run")).toBeEnabled();
  } finally { updateTool.resolve(); nextTool.resolve(); finishStream.resolve(); }
  await expect(thread(page).getByText("Report complete.")).toHaveCount(1);
  expect(instance.provider.starts).toHaveLength(1);
});

test("[CHAT-014] [CHAT-015] active conversation cannot be reset or deleted while waiting for a decision", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  await send(page, prompt);
  await expect(thread(page).getByText(question)).toBeVisible();
  await button(page, "Conversation actions").click();
  await expect(item(page, "Start a new context")).toBeDisabled();
  await page.keyboard.press("Escape");
  await more(page, prompt).click();
  await item(page, "Delete conversation").click();
  const confirm = page.getByRole("alertdialog");
  await confirm.getByRole("button", { name: "Delete conversation" }).click();
  await expect(confirm.getByRole("alert")).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await button(page, "Cancel question").click();
  await expect(thread(page).getByText(finalText, { exact: true })).toBeVisible();
  expect(instance.provider.starts).toHaveLength(1);
});
