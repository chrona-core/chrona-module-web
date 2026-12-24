import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { draftsPath, draftValidity, imapHost, imapPassword, imapUser, largeMessageUid, startImapFixture } from '../../chrona-module-mail/mail-imap.fixture';
import { expect, test } from '../browser-test.fixture';
import { externalIsolationFixture, marker, mcpKey, password, previewPrompt, reportTitle, setupKey } from './external-isolation-gated-write.fixture';

const body = (data: object) => ({ headers: { 'content-type': 'application/json' }, data });

test('[JOURNEY-017] isolated read-only previews and single-use writes through Web and MCP', async ({ page, request }) => {
  const probe: string[] = [], attempted: string[] = [];
  const beacon = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch(request) {
    probe.push(request.url);
    return new Response('probe', { headers: { 'access-control-allow-origin': '*' } });
  } });
  await using cleanup = new AsyncDisposableStack();
  cleanup.defer(() => beacon.stop(true));
  const dir = await mkdtemp(join(tmpdir(), 'chrona-s9-imap-'));
  cleanup.defer(() => rm(dir, { recursive: true, force: true }));
  const imap = await startImapFixture(dir);
  cleanup.defer(() => imap.stop());
  const external = beacon.url.origin;
  await using instance = await externalIsolationFixture(imap.certificate, external);
  const api = `${instance.origin}/api/web`;
  const mail = instance.modules.get('mail')!;
  const mailSettings = `${api}/modules/${mail.id}/settings`;
  const writeCommands = () => imap.commands.filter(({ name }) => ['APPEND', 'UID STORE', 'UID EXPUNGE', 'EXPUNGE'].includes(name));
  const original = imap.drafts.map(row => row.uid);
  const noWrites = async () => {
    expect(writeCommands()).toEqual([]);
    expect(imap.drafts.map(row => row.uid)).toEqual(original);
    expect(await instance.writes()).toEqual([]);
  };
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin === external || url.hostname === 'example.test') attempted.push(request.url());
  });
  await page.addInitScript(() => {
    localStorage.setItem('chrona.web.language', 'en');
    const original = URL.createObjectURL.bind(URL);
    const images = new Map<string, Blob>();
    Object.assign(window, { s9Images: images });
    URL.createObjectURL = blob => {
      const url = original(blob);
      if (blob.type === 'image/svg+xml') images.set(url, blob);
      return url;
    };
  });
  const login = await page.request.post(`${api}/auth/setup`, { headers: { Authorization: `Bearer ${setupKey}` }, data: { password } });
  expect(login.ok(), await login.text()).toBe(true);

  await test.step('Read Mail HTML, file Markdown and a Mermaid image without browser beacons or writes', async () => {
    const settings = { action: 'upsert-item', collection: 'accounts', item: { id: 's9', provider: 'imap', auth: 'password', user: imapUser,
      host: imapHost, port: imap.port, enabled: true } };
    const validated = await page.request.post(mailSettings, body({ action: 'validate', input: settings }));
    expect(validated.ok(), await validated.text()).toBe(true);
    const { credentialField } = await validated.json();
    const secret = await page.request.post(`${api}/secrets/mail_imap`, body({ value: { [credentialField]: imapPassword } }));
    expect(secret.ok(), await secret.text()).toBe(true);
    const configured = await page.request.post(mailSettings, body(settings));
    expect(configured.ok(), await configured.text()).toBe(true);
    expect(await configured.text()).not.toContain(imapPassword);
    await page.goto(`${instance.origin}/p/mail/main`);
    await page.getByRole('listitem').filter({ hasText: new RegExp(`Subject ${largeMessageUid + 3}(?![0-9])`) }).getByRole('button', { name: 'Read', exact: true }).click();
    const preview = page.getByTitle('Message body', { exact: true });
    await expect(preview).toHaveAttribute('sandbox', '');
    await expect(preview.contentFrame().getByText('Safe preview', { exact: true })).toBeVisible();
    await expect(preview.contentFrame().locator('script, img[src^="https:"]')).toHaveCount(0);
    await expect(page.getByText('large.pdf', { exact: true })).toBeVisible();
    await noWrites();

    await page.goto(`${instance.origin}/p/chat/main?new=1`);
    await page.locator('.chat-composer textarea').fill(previewPrompt);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const thread = page.locator('.chat-thread');
    const mermaid = thread.locator('[data-chrona-app="mermaid"]');
    const image = mermaid.getByRole('img', { name: 'Mermaid diagram' });
    await expect(image).toHaveAttribute('src', /^blob:/, { timeout: 12_000 });
    await expect.poll(() => image.evaluate((item: HTMLImageElement) => item.naturalWidth)).toBeGreaterThan(0);
    const svg = await image.evaluate(async (item: HTMLImageElement) => {
      const images = (window as unknown as { s9Images: Map<string, Blob> }).s9Images;
      const source = await images.get(item.src)!.text();
      const document = new DOMParser().parseFromString(source, 'image/svg+xml');
      return { labels: [...document.querySelectorAll('text')].map(label => label.textContent?.replace(/\s/g, '')),
        externalLink: document.querySelector('a')?.getAttribute('xlink:href'), scripts: document.querySelectorAll('script, [onclick]').length };
    });
    expect(svg).toEqual({ labels: ['Readablediagram', 'Done'], externalLink: `${external}/diagram`, scripts: 0 });
    await expect(mermaid.getByRole('link')).toHaveCount(0);
    await image.click();
    await mermaid.getByRole('button', { name: 'Source', exact: true }).click();
    await expect(mermaid.locator('pre')).toContainText(`${external}/diagram`);
    await thread.getByRole('link', { name: 'Open evidence', exact: true }).click();
    const file = page.getByRole('region', { name: 'evidence.md' });
    await file.getByRole('button', { name: 'Source', exact: true }).click();
    await expect(file.locator('pre')).toContainText(`${external}/file`);
    await file.getByRole('button', { name: 'Markdown', exact: true }).click();
    await expect(file.getByRole('heading', { name: reportTitle })).toBeVisible();
    await expect(file.locator('script, img[src^="http"]')).toHaveCount(0);
    expect(await page.evaluate(() => Object.hasOwn(window, 's9Active'))).toBe(false);
    await noWrites();
    expect(attempted).toEqual([]);
    expect(probe).toEqual([]);
    await file.getByRole('button', { name: 'Close evidence.md' }).click();
    await thread.locator('.chat-trace-trigger').click();
    await expect(thread).toContainText('Read failed');
    await expect(thread).not.toContainText(marker);
  });

  await test.step('Bind an exact draft contract and require a fresh decision for each new key', async () => {
    const run = await instance.draftRun();
    try {
      await expect(run.stale()).rejects.toMatchObject({ code: 'conflict' });
      const key = 's9-draft-original';
      const save = { id: 's9', operation: crypto.randomUUID(), path: draftsPath, validity: draftValidity, uid: original[0],
        to: 'recipient@example.test', cc: '', subject: 'Approved server draft', body: 'Replace only the selected draft.' };
      const pending = run.invoke(key, save);
      await expect.poll(() => run.questions.length).toBe(1);
      expect(run.questions[0]!.question).toMatchObject({ title: 'mail.save-server-draft', options: ['Allow once'] });
      await noWrites();
      await run.decide(run.questions[0]!, { decision: 'submit', value: 0 });
      expect(await pending).toMatchObject({ result: { json: '{"saved":true}' } });
      expect(await run.invoke(key, save)).toMatchObject({ result: { json: '{"saved":true}' } });
      expect(imap.appended).toHaveLength(1);
      await expect(run.invoke(key, { ...save, subject: 'Changed arguments' })).rejects.toMatchObject({ code: 'conflict' });
      const previousUid = imap.appended[0]!.uid;
      const unknownKey = 's9-draft-unknown';
      const unknownDraft = { ...save, uid: previousUid, operation: crypto.randomUUID(), subject: 'Draft with a lost APPEND reply' };
      const unknown = run.invoke(unknownKey, unknownDraft).catch(error => error);
      await expect.poll(() => run.questions.length).toBe(2);
      imap.faults.dropAppendReply = true;
      await run.decide(run.questions[1]!, { decision: 'submit', value: 0 });
      const lost = await unknown;
      expect(lost).toBeInstanceOf(Error);
      expect(imap.appended).toHaveLength(2);
      expect(imap.drafts.some(draft => draft.uid === previousUid)).toBe(true);
      const replay = await run.invoke(unknownKey, unknownDraft).catch(error => error);
      expect(replay).toMatchObject({ code: lost.code, message: lost.message });
      expect(imap.appended).toHaveLength(2);
      expect(imap.drafts.some(draft => draft.uid === previousUid)).toBe(true);
      const expired = run.invoke('s9-draft-expired', { ...save, operation: crypto.randomUUID() }, 1).catch(error => error);
      await expect.poll(() => run.questions.length).toBe(3);
      expect(await expired).toMatchObject({ code: 'forbidden' });
      await expect(run.decide(run.questions[2]!, { decision: 'submit', value: 0 })).rejects.toMatchObject({ code: 'conflict' });
      expect(imap.appended).toHaveLength(2);
    } finally { await run.close(); }
  });

  await test.step('MCP pins the target and reconciles a lost write reply by the original key', async () => {
    const call = async (name: string, args: object, key: string) => {
      const response = await request.post(`${instance.origin}/api/mcp`, { headers: { Authorization: `Bearer ${mcpKey}` },
        data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'chrona_module_call', arguments: { name, arguments: args, key } } } });
      expect(response.ok(), await response.text()).toBe(true);
      const result = (await response.json()).result as { isError?: boolean; content: { text: string }[] };
      expect(JSON.stringify(result)).not.toContain(marker);
      expect(JSON.stringify(result)).not.toContain(mcpKey);
      return result;
    };
    const writer = 's9-writer.apply', key = 's9-mcp-original';
    expect((await call('s9-writer.missing', { label: 'write' }, 'missing')).isError).toBe(true);
    expect((await call(writer, { label: 42 }, 'invalid')).isError).toBe(true);
    expect(await instance.writes()).toEqual([]);
    expect((await call('s9-writer.approve-write', { label: 'write' }, 'needs-approval')).content[0]!.text).toContain('requires user confirmation');
    expect(await instance.dispatches()).toEqual([]);
    expect(await instance.writes()).toEqual([]);
    const lost = await call(writer, { label: 'write' }, key);
    expect(lost).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('Reply lost after write') }] });
    expect(await instance.mcpStatus(key)).toMatchObject({ status: 'succeeded', output: { receipt: key } });
    expect(JSON.parse((await call(writer, { label: 'write' }, key)).content[0]!.text)).toEqual({ receipt: key });
    expect(await instance.writes()).toEqual([key]);
    expect(await instance.dispatches()).toEqual(Array(2).fill({ target: { moduleId: instance.writer.id, tool: 'apply' }, key, expectedTarget: instance.expectedWriter }));
    const failed = await call(writer, { label: 'failure' }, 's9-failed');
    expect(failed).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('Fixture error') }] });
    const incidents = await instance.errorLog();
    expect(incidents).toContainEqual(expect.objectContaining({ evidence: expect.objectContaining({ reason: expect.stringContaining('Fixture error') }) }));
    expect(JSON.stringify(incidents)).not.toContain(marker);
    expect(await instance.writes()).toEqual([key]);
    expect(attempted).toEqual([]);
    expect(probe).toEqual([]);
  });
});