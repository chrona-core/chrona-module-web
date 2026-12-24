import { buildChronaPage } from '../sdk/build-page';
import type { Page } from "@playwright/test";
import { expect, test, viewports } from "../browser-test.fixture";
import { button, chooseModel, composer, openFreshChat, thread } from "./chat-page.fixture";
import { createChatRecoveryInstance, delayedPrompt, password, picture, tracePrompt, stopPrompt, liveText, alternateProviderId, markdownPrompt, reportParts, model, siblingPrompt, siblingText, prompt, question, finalText } from "./chat-recovery.fixture";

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
      await copy("Copy message", reportParts.join(""));
      await expect(button(page, "Copy by section")).toHaveCount(0);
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

test('[CHAT-074] reading on a separately signed-in phone clears the desktop unread filter', async ({ page, browser }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  try {
    await send(page, delayedPrompt);
    await expect(button(page, 'Stop run')).toBeEnabled();
    await expect(page).toHaveURL(/conversation=/);
    const url = page.url();
    await button(page, 'New tab').click();
    await page.getByRole('combobox', { name: 'Filter conversations' }).click();
    await page.getByRole('option', { name: 'Unread reply' }).click();
    await expect(sidebar(page).getByText('No matching conversations')).toBeVisible();
    instance.provider.stream.finishStream.resolve();
    await expect(sidebar(page).getByText(delayedPrompt, { exact: true })).toBeVisible();
    const login = await phone.request.post(instance.origin + '/api/web/auth/login', { data: { password } });
    expect(login.ok()).toBe(true);
    const reader = await phone.newPage();
    await reader.goto(url);
    await expect(reply(reader)).toBeVisible();
    await expect(sidebar(page).getByText('No matching conversations')).toBeVisible();
    expect(instance.provider.starts).toHaveLength(1);
  } finally { instance.provider.stream.finishStream.resolve(); await phone.close(); }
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
    const attention = sidebar(other).getByRole('button', { name: 'Needs attention (1)' });
    await attention.click();
    await expect(sidebar(other).getByRole('combobox')).toContainText('Needs attention');
    await expect(sidebar(other).getByText(prompt, { exact: true })).toBeVisible();
    await button(page, 'Cancel question').click();
    await expect(attention).toHaveCount(0);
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

test('[CHAT-089] a phone opens the exact live question, and an old link cannot answer again', async ({ page, browser }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  await send(page, prompt);
  await expect(thread(page).getByText(question)).toBeVisible();
  const notice = await instance.questionNotice();
  expect(notice?.questionId).toBeTruthy();
  const link = instance.origin + '/chat?' + new URLSearchParams({ noticeRun: notice!.run, question: notice!.questionId });
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const release = Promise.withResolvers<void>();
  try {
    expect((await mobile.request.post(instance.origin + '/api/web/auth/login', { data: { password } })).ok()).toBe(true);
    const phone = await mobile.newPage();
    await phone.goto(link);
    await expect(phone.locator('#chat-question-' + notice!.questionId)).toBeFocused();
    await expect(thread(phone).getByText(question)).toBeInViewport();
    expect(instance.provider.answers).toHaveLength(0);
    // Hold the desktop submission until the phone has settled the same question.
    await page.route('**/api/web/call', async route => {
      const { target, args } = route.request().postDataJSON();
      if (target === 'chat.execute' && args.kind === 'answer') await release.promise;
      await route.continue();
    });
    const submitted = page.waitForRequest(request => request.url().endsWith('/api/web/call') &&
      request.postDataJSON().target === 'chat.execute' && request.postDataJSON().args.kind === 'answer');
    await button(page, 'Cancel question').click();
    const desktop = await submitted;
    await button(phone, 'Cancel question').click();
    await expect(thread(phone).getByText(finalText, { exact: true })).toBeVisible();
    release.resolve();
    expect(await desktop.response()).not.toBeNull();
    await expect(thread(page).getByText(finalText, { exact: true })).toBeVisible();
    await phone.goto(link);
    await expect(phone.getByText(/This request was handled/)).toBeVisible();
    await expect(button(phone, 'Cancel question')).toHaveCount(0);
    expect(instance.provider.answers).toHaveLength(1);
  } finally { release.resolve(); await mobile.close(); }
});

test('[CHAT-082] Today takes another browser tab to the original pending question', async ({ page, context }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  await send(page, prompt);
  await expect(thread(page).getByText(question)).toBeVisible();
  const original = new URL(page.url()).searchParams.get('conversation');
  const other = await context.newPage();
  try {
    await other.addInitScript(() => localStorage.setItem('chrona.web.language', 'en'));
    await other.goto(instance.origin);
    const notice = other.getByRole('link').filter({ hasText: 'Awaiting reply' }).filter({ hasText: prompt });
    await expect(notice).toBeVisible();
    const inbox = await context.newPage();
    await inbox.addInitScript(() => localStorage.setItem('chrona.web.language', 'en'));
    await inbox.goto(instance.origin);
    const pending = inbox.getByRole('link').filter({ hasText: 'Awaiting reply' }).filter({ hasText: prompt });
    await expect(pending).toBeVisible();
    await notice.click();
    await expect(other).toHaveURL(new RegExp('conversation=' + original));
    await expect(thread(other).getByText(question)).toBeVisible();
    await button(other, 'Cancel question').click();
    await expect(thread(page).getByText(finalText, { exact: true })).toBeVisible();
    await expect(button(page, 'Go to questions (1)')).toHaveCount(0);
    await expect(pending).toHaveCount(0);
    await expect(inbox.locator('.today-resume')).toBeVisible();
    await inbox.close();
    expect(instance.provider.starts).toHaveLength(1);
  } finally { await other.close(); }
});

for (const [index, viewport] of viewports.entries()) {
  test(`[CHAT-093] [CHAT-094] provider slash commands and compacted history ${viewport.width}`, async ({ page }) => {
    await using instance = await createChatRecoveryInstance({ stream: index !== 0, remote: index === 2 });
    await page.setViewportSize(viewport);
    await existing(page, instance.origin);
    const input = composer(page), menu = page.locator('.chat-command-list');
    await button(page, 'Collapse reply').click();
    await expect(thread(page).locator('.markdown')).toHaveCount(0);
    await button(page, 'Expand reply').click();
    await expect(reply(page)).toBeVisible();
    await input.fill('/');
    await expect(menu.getByText('/audit', {exact:true})).toBeVisible();
    await expect(menu.getByText('/fixture-op', {exact:true})).toBeVisible();
    await menu.getByText('/compact', {exact:true}).click();
    await expect(input).toHaveValue('/compact ');
    await input.fill('/compact keep decisions');
    await input.press('Enter');
    expect(instance.provider.starts).toHaveLength(1);
    await button(page,'Send command').click();
    const status = thread(page).locator('.chat-compression');
    const { updateTool, finishStream } = instance.provider.stream;
    try {
      await expect(status).toContainText('Compacting context');
      await expect(reply(page)).toBeVisible();
      updateTool.resolve();
      await expect(status).toContainText('Retrying compaction');
      await expect(reply(page)).toBeVisible();
    } finally { updateTool.resolve(); finishStream.resolve(); }
    await expect(status).toContainText('Context compacted');
    await expect(button(page,'Stop run')).toHaveCount(0);
    await expect(status).toHaveCount(1);
    await expect(reply(page)).toHaveCount(0);
    await status.getByRole('button').click();
    await expect(status).toContainText('Archived project notes');
    await expect(status).toContainText('75%');
    await page.reload();
    await expect(thread(page).locator('.chat-compression')).toContainText('Context compacted');
    await button(page,'Expand compacted messages').click();
    await expect(reply(page)).toBeVisible();
    await button(page,'Collapse compacted messages').click();
    await expect(reply(page)).toHaveCount(0);
    expect(instance.provider.starts.map(start => start.providerOptions?.command)).toEqual([undefined,'compact']);
  });
}

test('[CHAT-088] preview is editable and a raw command needs a separate idle confirmation', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  await send(page, prompt);
  await expect(thread(page).getByText(question)).toBeVisible();
  const input = composer(page);
  await input.fill('/wee');
  await button(page, 'Preview template').click();
  await expect(page.getByRole('dialog')).toContainText('Weekly summary of $1');
  await button(page, 'Insert template text').click();
  await expect(input).toHaveValue('Weekly summary of $1');
  expect(instance.provider.injections).toHaveLength(0);
  await input.fill('/weekly notes');
  await input.press('Enter');
  await expect(button(page, 'Send follow-up')).toBeDisabled();
  await button(page, 'Cancel question').click();
  await expect(thread(page).getByText(finalText, { exact: true })).toBeVisible();
  await button(page, 'Send').click();
  await expect(page.getByRole('dialog')).toContainText('/weekly notes');
  await button(page, 'Cancel').click();
  await expect(input).toHaveValue('/weekly notes');
  expect(instance.provider.starts).toHaveLength(1);
  await input.press('Enter');
  await button(page, 'Send command').click();
  await expect(reply(page)).toBeVisible();
  expect(instance.provider.starts.map(start => start.prompt)).toEqual([prompt, '/weekly notes']);
});

test('[CHAT-080] run-scoped suggestions insert text without steering or launching a turn', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  await send(page, prompt);
  const input = composer(page);
  await expect(thread(page).getByText(question)).toBeVisible();
  try {
    await page.locator('.chat-model-button').click();
    await page.getByRole('dialog').getByText('Second model', { exact: true }).click();
    const restore = button(page, 'Restore current model and thinking');
    await restore.click();
    await expect(restore).toHaveCount(0);
    await expect(page.locator('.chat-model-button')).toHaveText(model.label);
    for (const [prefix, name, value] of [['/au', '/audit', '/audit '], ['/wee', '/weekly', '/weekly '], ['$rev', '$review-note', '/skill:review-note ']]) {
      await input.fill(prefix);
      await expect(page.locator('.chat-command-list').getByText(name, { exact: true })).toBeVisible();
      await input.press('Enter');
      await expect(input).toHaveValue(value);
      await input.press('Enter');
      await expect(button(page, 'Send follow-up')).toBeDisabled();
      expect(instance.provider.injections).toHaveLength(0);
    }
  } finally { await button(page, 'Cancel question').click(); }
  await expect(reply(page).or(thread(page).getByText(finalText, { exact: true }))).toBeVisible();
  await expect(input).toHaveValue('/skill:review-note ');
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
  const artifact = await buildChronaPage({ entry: import.meta.dir + '/draft-action.fixture.tsx', module: 'files' });
  await instance.registerViewerAction({ ...artifact, id: 'note', title: 'Note', surface: 'modal', match: { slot: 'chat.conversation-actions' } });
  await existing(page, instance.origin);
  await button(page, 'New tab').click();
  await composer(page).fill('keep this draft');
  const original = page.url();
  await more(page).click();
  await item(page, 'Note · files').click();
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
  const artifact = await buildChronaPage({ entry: import.meta.dir + '/draft-action.fixture.tsx', module: 'files' });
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
  await action(page, 'Weekly · files');
  await button(page, 'Use in conversation').click();
  await button(page, 'Insert into draft').click();
  await expect(input).toHaveValue('left Weekly summaryright');
  await more(page).click();
  await item(page, 'Weekly · files').click();
  await button(page, 'Use in conversation').click();
  await instance.registerViewerAction({ ...definition, title: 'New version' });
  await button(page, 'Insert into draft').click();
  await expect(page.getByText(/Copy the text you need/)).toBeVisible();
  await expect(input).toHaveValue('left Weekly summaryright');
  expect(instance.provider.starts).toHaveLength(1);
});

test('[CHAT-086] [CHAT-087] real Git review and isolated execution keep source changes separate', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  const git = (...args: string[]) => {
    const result = Bun.spawnSync(['git', '-c', 'core.hooksPath=/dev/null', '-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', ...args],
      { cwd: instance.projectPath, env: { PATH: process.env.PATH, HOME: instance.dataDir, GIT_CONFIG_NOSYSTEM: '1' } });
    expect(result.exitCode, result.stderr.toString()).toBe(0);
    return result.stdout.toString().trim();
  };
  git('init', '-q');
  await Bun.write(instance.projectPath + '/src/sample file.txt', 'original\n');
  git('add', 'src', 'report.txt');
  const base = git('commit-tree', git('write-tree'), '-m', 'Test baseline');
  git('update-ref', 'HEAD', base);
  await Bun.write(instance.report, 'source-only edit\n');
  await openFreshChat(page, instance.origin);
  await button(page, 'Choose working directory').click();
  await page.getByRole('option', { name: /browser-project/ }).click();
  await button(page, 'Select “browser-project”').click();
  await chooseModel(page);
  const original = page.url();
  const dialog = page.getByRole('dialog');
  await composer(page).fill('Compare ');
  const explorer = page.locator('.workspace-panel-body');
  await page.locator('.chat-extension-toggle').click();
  await explorer.getByRole('treeitem', { name: 'src', exact: true }).click();
  await explorer.getByRole('button', { name: 'Reference src/sample file.txt' }).click();
  await expect(composer(page)).toHaveValue('Compare "src/sample file.txt" ');
  await page.locator('.chat-extension-toggle').click();
  await composer(page).fill('Read @');
  await page.locator('.chat-command-list button').filter({ hasText: 'Reference workspace file' }).click();
  await dialog.getByRole('option', { name: 'src', exact: true }).click();
  await dialog.getByRole('option', { name: 'sample file.txt' }).click();
  await expect(composer(page)).toHaveValue('Read "src/sample file.txt" ');
  await action(page, 'Review workspace changes');
  await expect(dialog).toContainText('+source-only edit');
  await expect(dialog).toContainText(base);
  await button(page, 'Create isolated worktree').click();
  await button(page, 'Cancel').click();
  expect(git('worktree', 'list', '--porcelain').match(/^worktree /gm)).toHaveLength(1);
  await button(page, 'Create isolated worktree').click();
  const keys: string[] = [];
  await page.route('**/api/web/call', async route => {
    const { target, args } = route.request().postDataJSON();
    if (target !== 'chat.worktree') return route.continue();
    keys.push(args.requestKey);
    if (keys.length !== 1) return route.continue();
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    await route.abort('failed');
  });
  await button(page, 'Confirm worktree creation').click();
  await expect(dialog.getByRole('button', { name: 'Check original request' })).toBeEnabled();
  await page.reload();
  await expect(composer(page)).toHaveValue('Read "src/sample file.txt" ');
  await action(page, 'Review workspace changes');
  await dialog.getByRole('button', { name: 'Check original request' }).click();
  await button(page, 'Open isolated conversation').click();
  expect(keys).toEqual([keys[0], keys[0]]);
  expect(git('worktree', 'list', '--porcelain').match(/^worktree /gm)).toHaveLength(2);
  await expect(page).not.toHaveURL(original);
  await expect(page.getByText(/Isolated worktree/)).toBeVisible();
  await page.locator('.chat-header .chat-workspace-path').click();
  await expect(dialog.getByRole('option', { name: 'report.txt' })).toBeVisible();
  await page.keyboard.press('Escape');
  expect(instance.provider.starts).toHaveLength(0);
  await send(page);
  await expect(reply(page)).toBeVisible();
  const cwd = instance.provider.starts[0]!.cwd;
  expect(cwd).not.toBe(instance.projectPath);
  expect(git('worktree', 'list', '--porcelain')).toContain('worktree ' + cwd);
  expect(await Bun.file(cwd + '/report.txt').text()).not.toContain('source-only edit');
  await page.setViewportSize({ width: 390, height: 844 });
  await Bun.write(cwd + '/report.txt', 'isolated edit\n');
  await page.reload();
  await action(page, 'Review workspace changes');
  await expect(dialog).toContainText('+isolated edit');
  await expect(dialog).not.toContainText('source-only edit');
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await Bun.write(cwd + '/report.txt', 'next diff\n');
  await button(page, 'Refresh diff').click();
  await expect(dialog).toContainText('+next diff');
  expect(await Bun.file(instance.report).text()).toBe('source-only edit\n');
});

test('[CHAT-083] phone switches independent drafts and reopens a closed tab', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  await page.setViewportSize({ width: 390, height: 844 });
  await composer(page).fill('phone A');
  await button(page, 'Switch tabs (1)').click();
  await button(page, 'New tab').click();
  await composer(page).fill('phone B');
  await button(page, 'Switch tabs (2)').click();
  await page.getByText('New draft 1', { exact: true }).click();
  await expect(composer(page)).toHaveValue('phone A');
  await button(page, 'Switch tabs (2)').click();
  await button(page, 'Close tab New draft 2').click();
  await button(page, 'Reopen closed tab').click();
  await expect(composer(page)).toHaveValue('phone B');
  expect(instance.provider.starts).toHaveLength(0);
});

test('[CHAT-016] existing thread stays visible while two uploads await a fresh read', async ({page}) => {
  await using instance = await createChatRecoveryInstance();
  await page.setViewportSize({width:1920,height:1000});
  await existing(page, instance.origin);
  const release = Promise.withResolvers<void>();
  await page.route('**/api/web/call', async route => {
    if (route.request().postDataJSON().target === 'chat.read') await release.promise;
    await route.continue();
  });
  try {
    await page.locator('.chat-composer input[type=file]').setInputFiles(['image.png','preview-1.png'].map(name => ({
      name, mimeType:picture.mime, buffer:Buffer.from(picture.base64,'base64'),
    })));
    await expect(page.locator('.chat-draft-files')).toContainText('preview-1.png');
    await expect(reply(page)).toBeVisible({timeout:1500});
    await expect(page.locator('.chat-welcome')).toHaveCount(0);
    await expect(composer(page)).toHaveValue(draft);
    await expect.poll(() => page.locator('.chat-draft-files img').evaluateAll(images => images.filter(img => (img as HTMLImageElement).naturalWidth > 0).length)).toBe(2);
    const paragraph = thread(page).locator('.markdown p').filter({hasText:siblingText}).last();
    expect(await paragraph.evaluate(el => el.parentElement!.clientWidth - el.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
  } finally { release.resolve(); }
  await button(page, 'Remove attachment · image.png').click();
  await expect(page.locator('.chat-draft-files .chat-thumbnail')).toHaveCount(1);
  await expect(reply(page)).toBeVisible();
});

test('[CHAT-084] concurrent image uploads stay in their own panes when the left response arrives last', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  await button(page, 'New tab').click();
  await chooseModel(page);
  await composer(page).fill('left draft');
  await button(page, 'Open ' + siblingPrompt + ' on the right').click();
  const right = page.locator('.chat-layout[data-side=true]');
  const left = page.locator('.chat-layout[data-side=false]');
  const image = (name: string) => ({ name, mimeType: picture.mime, buffer: Buffer.from(picture.base64, 'base64') });
  const release = Promise.withResolvers<void>();
  const targets = new Set<string>();
  await page.route(url => url.searchParams.get('ref')?.startsWith('chat/') === true && url.searchParams.has('name'), async route => {
    const params = new URL(route.request().url()).searchParams;
    targets.add(params.get('ref')!);
    if (params.get('name') === 'left.png') await release.promise;
    await route.continue();
  });
  try {
    await left.locator('input[type=file]').setInputFiles(image('left.png'));
    await expect.poll(() => targets.size).toBe(1);
    await right.locator('input[type=file]').setInputFiles(image('right.png'));
    await expect(right.locator('.chat-draft-files')).toContainText('right.png');
    await expect(left.locator('.chat-draft-files button')).toHaveCount(0);
    expect(targets.size).toBe(2);
  } finally { release.resolve(); }
  await expect(left.locator('.chat-draft-files')).toContainText('left.png');
  await expect(left.locator('.chat-draft-files')).not.toContainText('right.png');
  await expect(right.locator('.chat-draft-files')).not.toContainText('left.png');
  await expect(left.locator('.composer-input textarea')).toHaveValue('left draft');
  await expect(right.locator('.composer-input textarea')).toHaveValue(draft);
  expect(instance.provider.starts).toHaveLength(1);
});

test('[CHAT-084] right question and left send keep separate targets across resize', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await page.setViewportSize({ width: 1440, height: 900 });
  await openFreshChat(page, instance.origin);
  await send(page, prompt);
  await expect(thread(page).getByText(question)).toBeVisible({ timeout: 12_000 });
  await composer(page).fill('keep right');
  await button(page, 'New tab').click();
  await chooseModel(page);
  await composer(page).fill(siblingPrompt);
  await button(page, 'Open ' + prompt + ' on the right').click();
  const right = page.locator('.chat-layout[data-side=true]');
  const left = page.locator('.chat-layout[data-side=false]');
  await expect(right.locator('.composer-input textarea')).toHaveValue('keep right');
  await expect(left.locator('.workspace-sidebar')).toBeHidden();
  await left.locator('.chat-sidebar-toggle').click();
  await expect(left.locator('.workspace-sidebar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(left.locator('.workspace-sidebar')).toBeHidden();
  await left.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(left.getByText(siblingText, { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 768 });
  await right.getByRole('button', { name: 'Cancel question', exact: true }).click();
  await expect(right.getByText(finalText, { exact: true })).toBeVisible();
  await expect(right.locator('.composer-input textarea')).toHaveValue('keep right');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(right).toHaveCount(0);
  await expect(composer(page)).toHaveValue('');
  expect(instance.provider.starts).toHaveLength(2);
});

test('[CHAT-084] stopping one pane leaves the other question actionable', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  const { lateOutput, aborts } = instance.provider.stop;
  const { finishStream } = instance.provider.stream;
  try {
    await send(page, prompt);
    await expect(thread(page).getByText(question)).toBeVisible({ timeout: 12_000 });
    await button(page, 'New tab').click();
    await chooseModel(page);
    await send(page, stopPrompt);
    await expect(thread(page).getByText(liveText)).toBeVisible();
    await button(page, 'Open ' + prompt + ' on the right').click();
    const left = page.locator('.chat-layout[data-side=false]');
    const right = page.locator('.chat-layout[data-side=true]');
    await left.getByRole('button', { name: 'Stop run' }).click();
    await expect.poll(() => aborts.length).toBe(1);
    await expect(right.getByRole('button', { name: 'Cancel question' })).toBeEnabled();
    await expect(left.getByRole('button', { name: 'Send follow-up' })).toBeDisabled();
    lateOutput.resolve();
    await expect.poll(instance.provider.stop.lateDelivered).toBe(true);
    await expect(left.getByRole('button', { name: 'Check original request' })).toBeEnabled();
    finishStream.resolve();
    await expect(left.getByRole('button', { name: 'Stop run' })).toHaveCount(0, { timeout: 12000 });
    await left.getByRole('button', { name: 'Check original request' }).click();
    await expect(left.getByText('Stopped', { exact: true }).first()).toBeVisible();
    await expect(left.locator('.chat-run-error')).toHaveCount(0);
    await right.getByRole('button', { name: 'Cancel question' }).click();
    await expect(right.getByText(finalText, { exact: true })).toBeVisible();
    expect(aborts).toHaveLength(1);
  } finally { lateOutput.resolve(); finishStream.resolve(); }
});

test('[CHAT-085] shared workspace warning follows the selected directory', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await openFreshChat(page, instance.origin);
  async function bind() {
    await button(page, 'Choose working directory').click();
    await page.getByRole('option', { name: /browser-project/ }).click();
    await button(page, 'Select “browser-project”').click();
  }
  await bind();
  await chooseModel(page);
  await send(page, prompt);
  await expect(thread(page).getByText(question)).toBeVisible();
  await button(page, 'New tab').click();
  await bind();
  await expect(page.getByText(/Changes may conflict/)).toBeVisible();
  await page.locator('.chat-tab-title').filter({ hasText: prompt }).click();
  await button(page, 'Cancel question').click();
  await expect(thread(page).getByText(finalText, { exact: true })).toBeVisible();
  await page.locator('.chat-tab-title').filter({ hasText: 'New draft' }).click();
  await expect(page.getByText(/Changes may conflict/)).toHaveCount(0);
});

test('[CHAT-085] handoff creates an independent reviewed draft without sending', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  await action(page, 'Review and hand off');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: 'Handoff summary' })).toHaveValue(siblingText);
  await dialog.getByRole('textbox', { name: 'Handoff summary' }).fill('Reviewed only');
  await dialog.getByText('Second model', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Choose working directory' }).click();
  await dialog.getByRole('option', { name: /browser-project/ }).click();
  await dialog.getByRole('button', { name: 'Select “browser-project”' }).click();
  await expect(dialog.getByText(instance.projectPath, { exact: false })).toBeVisible();
  await button(page, 'Create handoff draft').click();
  await expect(page.getByText(/Chrona app tools start disabled/)).toBeVisible();
  await expect(button(page, 'Choose working directory')).toContainText(instance.projectPath);
  await expect(composer(page)).toHaveValue('Reviewed only');
  await expect(page.locator('.chat-model-button')).toHaveText('Second model');
  await page.locator('.chat-tab-title').filter({ hasText: siblingPrompt }).click();
  await expect(composer(page)).toHaveValue(draft);
  expect(instance.provider.starts).toHaveLength(1);
  await page.locator('.chat-tab-title').filter({ hasText: 'New draft' }).click();
  await expect(composer(page)).toHaveValue('Reviewed only');
  const creation = page.waitForRequest(request => request.url().endsWith('/api/web/call') && request.postDataJSON().target === 'chat.create');
  await send(page, siblingPrompt);
  expect((await creation).postDataJSON().args).toMatchObject({ emptyTools: true, workspace: { path: instance.projectPath } });
  await expect(reply(page)).toBeVisible();
  expect(instance.provider.starts).toHaveLength(2);
});

test('[CHAT-076] Chat navigation resumes the active conversation or draft without adding tabs', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  const id = new URL(page.url()).searchParams.get('conversation');
  const tabs = page.locator('.chat-tabs .chat-tab');
  await expect(tabs).toHaveCount(1);
  await page.goto(instance.origin + '/chat');
  await expect(reply(page)).toBeVisible();
  await expect(tabs).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get('conversation')).toBe(id);
  await page.goto(instance.origin + '/chat?draft=obsolete');
  await expect(reply(page)).toBeVisible();
  await expect(tabs).toHaveCount(1);
  await page.goto(instance.origin + '/chat?new=1');
  await composer(page).fill('Keep this draft');
  await expect(tabs).toHaveCount(2);
  await page.goto(instance.origin + '/chat');
  await expect(composer(page)).toHaveValue('Keep this draft');
  await tabs.first().locator('.chat-tab-select').click();
  await expect(reply(page)).toBeVisible();
  await page.locator('a[href="/chat"]:visible').first().click();
  await expect(reply(page)).toBeVisible();
  await expect(tabs).toHaveCount(2);
  expect(instance.provider.starts).toHaveLength(1);
});

test('[CHAT-076] reload and reopening Chat keep the ordered tabs and selection', async ({ page, context }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  await button(page, 'New tab').click();
  await composer(page).fill('Temporary text');
  const tabs = (p: Page) => p.locator('.chat-tabs .chat-tab');
  await expect(tabs(page)).toHaveCount(2);
  await tabs(page).first().locator('.chat-tab-select').click();
  await expect(reply(page)).toBeVisible();
  await page.reload();
  await expect(reply(page)).toBeVisible();
  await expect(tabs(page)).toHaveCount(2);
  await expect(composer(page)).toHaveValue(draft);
  await page.close();
  const reopened = await context.newPage();
  await reopened.setViewportSize({ width: 1440, height: 900 });
  await reopened.goto(instance.origin + '/chat');
  await expect(tabs(reopened)).toHaveCount(2);
  await expect(tabs(reopened).first()).toHaveAttribute('data-current', 'true');
  await expect(reply(reopened)).toBeVisible();
  await expect(composer(reopened)).toHaveValue('');
  await tabs(reopened).last().locator('.chat-tab-select').click();
  await expect(composer(reopened)).toHaveValue('');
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
  await button(page, 'Tab actions').click();
  await item(page, 'Pin tab').click();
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

test('[CHAT-050] five recent tabs reuse ordinary and tool-heavy histories without mixing drafts', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await page.setViewportSize({ width: 1440, height: 900 });
  await existing(page, instance.origin);
  const ids = Array.from({ length: 5 }, () => crypto.randomUUID());
  const title = (i: number) => 'Switch fixture ' + i;
  let reads = 0;
  await page.route('**/api/web/call', async route => {
    const { target, args } = route.request().postDataJSON();
    const i = ids.indexOf(args.id);
    if (target !== 'chat.list' && !(target === 'chat.read' && i >= 0)) return route.continue();
    const result = target === 'chat.list' ? { items: ids.map((id, index) => ({ id, title: title(index), archived: false, updatedAt: new Date().toISOString() })) } : {
      id: args.id, title: title(i), settings: {}, operations: [], attachments: [], revision: 1, draft: '', active: null,
      messages: Array.from({ length: [2, 15, 5, 50, 15][i] }, (_, j) => ({ id: 'row-' + j,
        role: j % 2 ? 'user' : 'assistant', text: title(i) + ' **line** ' + j + '\n\n`sample`',
        ...(i === 2 && !j && { run: { runId: 'tools', ended: true, transcript: Array.from({ length: 100 }, (_, k) => [
          { kind: 'tool', callId: String(k), tool: 'read', args: '{}' }, { kind: 'result', callId: String(k), tool: 'read', text: 'ok' },
        ]).flat() } }),
      })),
    };
    if (target === 'chat.read') reads++;
    await route.fulfill({ json: { json: JSON.stringify(result) } });
  });
  await page.goto(instance.origin + '/chat?conversation=' + ids[0]);
  const current = page.locator('.chat-scroller .chat-thread');
  for (const i of ids.keys()) {
    if (i) await sidebar(page).getByText(title(i), { exact: true }).click({ modifiers: ['Control'] });
    await expect(current).toContainText(title(i));
    if (i === 2) await expect(current.locator('.chat-virtual-turn').first()).toBeAttached();
    await composer(page).fill('draft-' + i);
  }
  const targetTab = page.locator('.chat-tabs .chat-tab-select').first();
  await targetTab.hover();
  await page.mouse.down();
  await expect(targetTab.locator('..')).not.toHaveCSS('box-shadow', 'none');
  await expect(composer(page)).toHaveValue('draft-4');
  await page.mouse.move(1, 1);
  await page.mouse.up();
  const before = reads;
  const previous = await current.elementHandle();
  const samples = await page.evaluate(async () => {
    const tabs = [...document.querySelectorAll<HTMLButtonElement>('.chat-tabs .chat-tab-select')];
    const samples = [];
    for (const tab of tabs) {
      const start = performance.now();
      tab.click();
      while (!tab.hasAttribute('aria-current') && performance.now() - start < 2000) await new Promise(requestAnimationFrame);
      const selected = Math.round(performance.now() - start);
      await new Promise(requestAnimationFrame);
      const body = document.querySelector('.chat-scroller .chat-thread');
      samples.push({ selected, frame: Math.round(performance.now() - start), matches: !!body?.textContent?.includes(tab.title),
        draft: document.querySelector<HTMLTextAreaElement>('.chat-composer textarea')?.value });
    }
    return samples;
  });
  console.log('Five tabs', samples.map(s => [s.selected, s.frame]));
  expect(samples.map(s => s.draft)).toEqual(ids.map((_, i) => 'draft-' + i));
  expect(samples.every(s => s.matches)).toBe(true);
  expect(reads).toBe(before);
  await expect(page.locator('.chat-thread')).toHaveCount(5);
  expect(await previous.evaluate(node => node === document.querySelector('.chat-scroller .chat-thread'))).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.chat-thread')).toHaveCount(2);
  await expect(composer(page)).toHaveValue('draft-4');
});

test("[CHAT-050] typing and navigating a 1000-message history keeps scroll and message nodes stable", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  let historyReads = 0;
  // Exercise the browser with a large read response without executing 500 model turns.
  await page.route("**/api/web/call", async route => {
    if (route.request().postDataJSON().target !== "chat.read") return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    const conversation = JSON.parse(body.json);
    historyReads++;
    conversation.messages = Array.from({ length: 1000 }, (_, index) => ({ id: `history-${index}`,
      role: index % 2 ? "assistant" : "user", text: `History line ${index}`, at: conversation.updatedAt }));
    conversation.messages[801].text = siblingText;
    await route.fulfill({ response, json: { ...body, json: JSON.stringify(conversation) } });
  });
  await page.reload();
  const last = thread(page).getByText("History line 999", { exact: true });
  await expect(last).toBeInViewport({ timeout: 15_000 });
  const initialLast = await last.elementHandle();
  await button(page, 'New tab').click();
  await expect(page.locator('.chat-scroller')).toHaveCount(0);
  const readsBefore = historyReads;
  const switches = await page.evaluate(async () => {
    const samples = [];
    for (let i = 0; i < 5; i++) {
      await new Promise(resolve => setTimeout(resolve, 700));
      const next = document.querySelector<HTMLButtonElement>('.chat-tab[data-current=false] .chat-tab-select')!;
      const start = performance.now();
      next.click();
      while (!next.hasAttribute('aria-current') && performance.now() - start < 5000) await new Promise(requestAnimationFrame);
      const selected = Math.round(performance.now() - start);
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const articles = document.querySelectorAll('.chat-scroller article');
      samples.push({ selected, frames: Math.round(performance.now() - start), articles: articles.length });
    }
    return samples;
  });
  console.log('History switches (ms)', JSON.stringify(switches));
  expect(switches.map(s => s.articles > 0 && s.articles < 50)).toEqual([true, false, true, false, true]);
  expect(historyReads).toBe(readsBefore);
  expect(await initialLast.evaluate(el => el.isConnected)).toBe(true);
  await expect(last).toBeInViewport();
  const scroller = page.locator(".chat-scroller .renderer-scroll-area");
  await scroller.evaluate(el => { el.scrollTop = 450; });
  await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBe(450);
  const visibleRows = thread(page).locator('article');
  await expect.poll(() => visibleRows.count()).toBeLessThan(50);
  const first = thread(page).getByText('History line 4', { exact: true });
  const node = await first.elementHandle();
  await composer(page).pressSequentially("1234567890");
  expect(await node.evaluate(el => el.isConnected)).toBe(true);
  await expect(first).toHaveCount(1);
  await expect(last).not.toBeInViewport();
  expect(await scroller.evaluate(el => el.scrollTop)).toBe(450);
  const edited = await composer(page).inputValue();
  expect(edited).toContain("1234567890");
  await button(page, "New conversation").click();
  await expect(thread(page).filter({ visible: true })).toHaveCount(0);
  await sidebar(page).getByText(siblingPrompt, { exact: true }).click();
  await expect(first).toHaveCount(1);
  await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBe(450);
  await expect(composer(page)).toHaveValue(edited);
  await page.reload();
  await expect(first).toHaveCount(1);
  await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBe(450);
  await page.locator('.chat-scroller').getByRole('button', { name: 'Jump to latest', exact: true }).click();
  await expect(last).toBeInViewport();
  await button(page, 'New conversation').click();
  await page.getByRole('textbox', { name: 'Search conversations' }).fill(siblingText);
  await sidebar(page).locator('[data-group="results"]').getByText(siblingPrompt, { exact: true }).click();
  await expect(reply(page)).toBeInViewport();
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
      await expect(page.locator('.chat-progress-jump')).toBeVisible();
      await expect(thread(page).locator('.chat-reply-status .chat-pulse')).toHaveCSS('animation-name', 'chat-working');
      await expect(button(page, "Stop run")).toBeEnabled();
    } finally { updateTool.resolve(); nextTool.resolve(); finishStream.resolve(); }
    await expect(thread(page).getByText("Report complete.")).toHaveCount(1);
    await expect(button(page, "Stop run")).toHaveCount(0);
    await expect.poll(() => view.evaluate(el => el.scrollTop)).toBe(40);
    await page.locator(".chat-scroller .scroll-new-content").click();
    await expect.poll(bottomGap).toBeLessThanOrEqual(2);
  });
}

test('[CHAT-002] [CHAT-004] first send uses the fast model while another directory is pending', async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  const release = Promise.withResolvers<void>();
  const calls: string[] = [];
  let delayed = false;
  await page.route('**/api/web/call', async route => {
    const { target, args } = route.request().postDataJSON();
    calls.push(target);
    if (target === 'chat.catalog' && args.modelsFor === alternateProviderId) {
      delayed = true;
      await release.promise;
    }
    if (target === 'chat.create') expect(args.model).toBe(model.id);
    await route.continue();
  });
  try {
    await existing(page, instance.origin);
    expect(delayed).toBe(true);
    expect(calls.filter(target => target === 'chat.create')).toHaveLength(1);
    expect(calls).not.toContain('chat.draft');
  } finally { release.resolve(); }
});

test("[CHAT-051] offline provider cannot replace the current model or erase history", async ({ page }) => {
  await using instance = await createChatRecoveryInstance();
  await existing(page, instance.origin);
  await page.route("**/api/web/call", async route => {
    const { target, args } = route.request().postDataJSON();
    if (target !== "chat.catalog" || args.modelsFor) return route.continue();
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
  await thread(page).locator(".chat-tool-group > .chat-tool-summary").click();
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
