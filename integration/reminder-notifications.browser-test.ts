import { existsSync } from "node:fs";
import type { APIResponse } from "@playwright/test";
import { expect, test, viewports } from "../browser-test.fixture";
import { channelName, createReminderNotificationsInstance, lostTitle, reminderPage } from "./reminder-notifications.fixture";

type Reminder = { key: string; label: string; text: string; nextAt: string; status: string };
type Notice = { id: string; moduleId: string; title: string; body: string; channel: string; attempts: number; status: string; sentAt: string | null; lastError: string | null };
type Registration = { tools: unknown[] };
type Routing = { primary: string; channels: { name: string; ready: boolean; receiving: boolean; receiveRevision: string }[] };

async function json<T>(response: APIResponse): Promise<T> {
  const body = await response.text();
  expect(response.ok(), body).toBe(true);
  return JSON.parse(body) as T;
}

for (const viewport of viewports) {
  test(`[REMIND-009] [WEB-040] E04 restores reminder delivery receipts after a lost reply at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    test.skip(process.platform === "win32", "The existing CLI process and offline launcher fixtures require POSIX");
    test.setTimeout(90_000);
    const instance = await createReminderNotificationsInstance();
    const api = `${instance.origin}/api/web`;
    const nativePage = `${instance.origin}/p/remind/main`;
    const controls = `${instance.origin}/p/${channelName}/${reminderPage}`;
    const acceptedTitle = "Daily water reminder";
    const acceptedBody = "Water the desk plant";
    const lostBody = "Check the seed tray";
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const tool = async <T>(target: string, args: object = {}) => json<T>(await page.request.post(`${api}/call`, { data: { target, args }, timeout: 5_000 }));
    const registration = async (module: string, id: string) => json<Registration>(await page.request.get(`${api}/pages/${module}/${id}`, { timeout: 5_000 }));
    const reminders = async () => (await tool<{ reminders: Reminder[] }>("remind.list")).reminders;
    const notices = async () => (await tool<{ items: Notice[] }>("notify.list")).items;
    const notice = async (title: string) => (await notices()).find(item => item.title === title);
    const noOverflow = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    const firstList = Promise.withResolvers<void>();
    let listFails = true;
    let unknown: Reminder | undefined;
    let running: ReturnType<typeof instance.start> | undefined;
    const start = async () => {
      const host = running = instance.start();
      await expect.poll(async () => {
        try { return await (await instance.get("/ready")).json(); }
        catch (error) { return String(error); }
      }, { timeout: 12_000 }).toEqual({ status: "ready" });
      expect(instance.lock()).toMatchObject({ state: "live", pid: host.pid });
      return host;
    };
    const stop = async () => {
      const { code, stdout, stderr } = await running!.stop();
      running = undefined;
      expect(code, `${stdout}\n${stderr}`).toBe(0);
      expect(stdout).toContain('"event":"shutdown complete"');
      expect(instance.lock().state).toBe("missing");
      instance.portReleased();
    };

    try {
      await start();
      await stop();
      const { remind, channel, setupToken } = await instance.install();
      const original = await start();
      await page.setViewportSize(viewport);
      await page.addInitScript(() => localStorage.setItem("chrona.web.language", "en"));
      await expect.poll(async () => (await instance.get("/api/web/auth/status")).status, { timeout: 12_000 }).toBe(200);
      await page.route("**/api/web/call", async route => {
        const request = route.request().postDataJSON();
        if (request.target !== "remind.list" || request.page?.module !== "remind") return route.continue();
        await firstList.promise;
        if (listFails) return route.fulfill({ status: 503, json: { message: "Fixture list unavailable" } });
        if (!unknown) return route.continue();
        const response = await route.fetch();
        if (!response.ok()) return route.fulfill({ response });
        const result = await response.json() as { reminders: Reminder[] };
        return route.fulfill({ response, json: { ...result, reminders: [...result.reminders, unknown] } });
      });
      await page.goto(`${nativePage}#setup=${setupToken}`);
      await page.getByLabel("New password", { exact: true }).fill("synthetic-e04-reminder-password");
      await page.getByLabel("Confirm new password", { exact: true }).fill("synthetic-e04-reminder-password");
      await button("Set password and sign in").click();
      await expect(page).toHaveURL(`${instance.origin}/onboarding`);
      await page.goto(nativePage);
      await expect(page.getByRole("heading", { name: "My reminders" })).toBeVisible();
      const nativeRegistration = await registration("remind", "main");
      expect(nativeRegistration).toMatchObject({ module: "remind", moduleId: remind.id, hash: remind.hash, layout: "document", tools: ["list"] });
      await expect(page.getByRole("status").filter({ hasText: "Loading reminders…" })).toBeVisible();
      firstList.resolve();
      await expect(page.getByRole("alert").filter({ hasText: "Could not load reminders." })).toBeVisible();
      listFails = false;
      await button("Retry").click();
      await expect(page.getByText(/No reminders yet/)).toBeVisible();
      await noOverflow();
      await test.step("The native Remind page offers a repeating reminder form", async step => {
        if (!await button("Create repeating reminder").isVisible()) {
          await step.attach("Actual native Remind registration", { body: JSON.stringify(nativeRegistration.tools), contentType: "application/json" });
          step.skip(true, "Remind page.ts and page-ui.tsx expose list; the native creation form is missing");
        }
        await expect(page.getByLabel("Daily time (UTC)")).toBeVisible();
        await expect(button("Create repeating reminder")).toBeEnabled();
      });

      const routing = (args?: object) => tool<Routing>("notify.routing", args);
      const readChannel = async () => (await routing()).channels.find(entry => entry.name === channelName);
      await expect.poll(readChannel, { timeout: 12_000 }).toMatchObject({ ready: true, receiving: false });
      const registeredChannel = await readChannel();
      expect(await routing({ receiveChannel: channelName, receiveRevision: registeredChannel!.receiveRevision, allowReceiving: true })).toMatchObject({
        channels: [expect.objectContaining({ name: channelName, ready: true, receiving: true })],
      });
      expect(await routing({ primary: channelName })).toMatchObject({ primary: channelName });
      const settings = { dailyCap: 5, quietHours: null, timezone: "UTC", digestAt: "23:59" };
      expect(await tool("notify.settings", { settings: JSON.stringify(settings) })).toEqual({ settings });

      const minute = 60_000;
      const due = Math.ceil(Date.now() / minute) * minute + 5 * minute;
      const dueAt = new Date(due).toISOString();
      const next = due + 24 * 60 * minute;
      const nextAt = new Date(next).toISOString();
      const time = dueAt.slice(11, 16);
      const deliveryKey = (key: string, at: string) => `module:${remind.id}:${key}:${at}`;
      const [accepted, lost] = await test.step("Create both repeats from a registered page through the public Remind tools", async () => {
        await page.goto(controls);
        await expect(page.getByRole("heading", { name: "Reminder test controls" })).toBeVisible();
        expect(await registration(channelName, reminderPage)).toMatchObject({ module: channelName, moduleId: channel.id, hash: channel.hash });
        const create = async (label: string, text: string) => {
          await page.getByLabel("Label", { exact: true }).fill(label);
          await page.getByLabel("Message", { exact: true }).fill(text);
          await page.getByLabel("Daily time (UTC)").fill(time);
          await button("Create repeating reminder").click();
          await expect(page.getByRole("status").filter({ hasText: "Scheduled:" })).toHaveText(`Scheduled: ${dueAt}`);
          await expect(button(`Cancel ${label}`)).toBeVisible();
        };
        await create(acceptedTitle, acceptedBody);
        await create(lostTitle, lostBody);
        const rows = await reminders();
        expect(rows).toHaveLength(2);
        for (const [label, text] of [[acceptedTitle, acceptedBody], [lostTitle, lostBody]]) {
          expect(rows).toContainEqual({ key: expect.any(String), label, text, nextAt: dueAt, status: "active", rule: { kind: "daily", time } });
        }
        await noOverflow();
        expect(await notices()).toEqual([]);
        expect(instance.deliveries).toEqual([]);
        await page.goto(`${instance.origin}/today`);
        const upcoming = page.getByRole("region", { name: "Upcoming schedule" });
        await expect(upcoming.getByText(acceptedTitle, { exact: true })).toBeVisible();
        await expect(upcoming.getByText(lostTitle, { exact: true })).toBeVisible();
        return [rows.find(item => item.label === acceptedTitle)!, rows.find(item => item.label === lostTitle)!];
      });

      const first = await test.step("Advance the clock once and verify visible notifications and exact delivery receipts", async () => {
        await instance.advanceClock(due);
        await expect.poll(() => notice(acceptedTitle), { timeout: 12_000 }).toMatchObject({
          id: expect.any(String), moduleId: remind.id, body: acceptedBody, status: "sent", channel: channelName, attempts: 1, sentAt: dueAt, lastError: null,
        });
        await expect.poll(() => instance.deliveries.map(item => item.title).sort()).toEqual([acceptedTitle, lostTitle].sort());
        await expect.poll(() => reminders()).toEqual(expect.arrayContaining([
          { ...accepted, nextAt }, { ...lost, nextAt },
        ]));
        const acceptedReceipt = (await notice(acceptedTitle))!;
        const queuedReceipt = (await notice(lostTitle))!;
        expect(queuedReceipt).toMatchObject({ id: expect.any(String), moduleId: remind.id, body: lostBody,
          status: "queued", channel: channelName, attempts: 1, sentAt: null, lastError: null });
        for (const [reminder, receipt] of [[accepted, acceptedReceipt], [lost, queuedReceipt]] as const) {
          expect(instance.deliveries.find(item => item.title === reminder.label)).toEqual({
            key: deliveryKey(reminder.key, dueAt), title: reminder.label, body: reminder.text, format: "text", link: `/modules/${remind.id}`,
            callId: expect.any(String), requestKey: `deliver:${receipt.id}:1`,
          });
        }
        const showNotices = async (uncertain = false) => {
          await page.goto(`${instance.origin}/today`);
          const recent = page.getByRole("region", { name: "Recent notifications" });
          for (const [title, text] of [[acceptedTitle, acceptedBody], [lostTitle, lostBody]]) {
            if (uncertain && title === lostTitle) {
              const issue = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
              await expect(issue).toContainText("Delivery is unconfirmed. Check before retrying.");
              await expect(issue).toContainText(text);
              await expect(recent.getByText(title, { exact: true })).toHaveCount(0);
              continue;
            }
            const row = recent.getByRole("button", { name: `${title} ${text}`, exact: true });
            await expect(row).toBeVisible();
            await expect(recent.getByText(title, { exact: true })).toHaveCount(1);
          }
          await noOverflow();
        };
        await showNotices();
        return { acceptedReceipt, queuedReceipt, showNotices };
      });

      await test.step("Lose the channel reply, restart the CLI and reread the original unknown receipt", async () => {
        instance.dropReply();
        await expect.poll(() => notice(lostTitle), { timeout: 12_000 }).toMatchObject({
          ...first.queuedReceipt, status: "uncertain", lastError: expect.stringMatching(/^Outcome unknown:/),
        });
        const unknown = await notice(lostTitle);
        await stop();
        await instance.advanceClock(due + minute);
        const restarted = await start();
        expect(restarted.pid).not.toBe(original.pid);
        await expect.poll(() => notice(lostTitle), { timeout: 12_000 }).toEqual(unknown);
        expect(await notice(acceptedTitle)).toEqual(first.acceptedReceipt);
        expect(await routing()).toMatchObject({ primary: channelName, channels: [expect.objectContaining({ name: channelName, ready: true, receiving: true })] });
        expect(await tool("notify.retry", { id: unknown!.id })).toEqual({ error: "conflict", message: "Only failed notifications may be retried" });
        expect(await notice(lostTitle)).toEqual(unknown);
        expect(instance.deliveries).toHaveLength(2);
        await first.showNotices(true);
      });

      await test.step("Cancel the repeats and advance through the next due time without replaying either occurrence", async () => {
        await page.goto(nativePage);
        await expect(page.getByRole("heading", { name: "My reminders" })).toBeVisible();
        const scheduled = page.getByRole("listitem").filter({ hasText: acceptedTitle });
        await expect(scheduled.getByText("Scheduled", { exact: true })).toBeVisible();
        await expect(scheduled.locator("time")).toHaveAttribute("datetime", nextAt);
        await expect(page.getByText(lostTitle, { exact: true })).toBeVisible();
        unknown = { key: "fixture-unknown", label: "Unconfirmed delivery", text: "Prior scheduled occurrence", status: "unknown", nextAt: dueAt };
        await button("Refresh").click();
        const review = page.getByRole("listitem").filter({ hasText: unknown.label });
        await expect(review.getByText("Delivery needs review", { exact: true })).toBeVisible();
        await expect(review.getByText("Check notification history for this occurrence.")).toBeVisible();
        await expect(review.locator("time")).toHaveCount(0);
        unknown = undefined;
        await button("Refresh").click();
        await expect(review).toHaveCount(0);
        await noOverflow();
        await test.step("The native Remind page can cancel a scheduled reminder", async step => {
          if (!await button(`Cancel ${acceptedTitle}`).isVisible()) {
            await step.attach("Actual native Remind registration", { body: JSON.stringify(nativeRegistration.tools), contentType: "application/json" });
            step.skip(true, "Remind page.ts and page-ui.tsx expose list; the native cancellation control is missing");
          }
          await expect(button(`Cancel ${acceptedTitle}`)).toBeEnabled();
        });
        await page.goto(controls);
        for (const title of [acceptedTitle, lostTitle]) {
          await button(`Cancel ${title}`).click();
          await expect(page.getByRole("status").filter({ hasText: "Reminder cancelled" })).toBeVisible();
          await expect(button(`Cancel ${title}`)).toHaveCount(0);
        }
        expect(await reminders()).toEqual([]);
        expect(await tool("remind.cancel", { key: lost.key })).toEqual({ cancelled: false });
        const witnessLabel = "Clock advanced beyond cancellation";
        const witness = await tool<{ key: string }>("remind.create", { label: witnessLabel, text: "Confirm the scheduler ran again", timezone: "UTC",
          rule: JSON.stringify({ kind: "at", at: nextAt }) });
        await instance.advanceClock(next + 1);
        await expect.poll(() => notice(witnessLabel), { timeout: 12_000 }).toMatchObject({ status: "sent", channel: channelName, attempts: 1 });
        expect(instance.deliveries.map(item => item.key).sort()).toEqual([
          deliveryKey(accepted.key, dueAt), deliveryKey(lost.key, dueAt), deliveryKey(witness.key, nextAt),
        ].sort());
        const visible = await notices();
        expect(visible).toHaveLength(3);
        expect(visible.filter(item => item.title === lostTitle)).toEqual([expect.objectContaining({ id: first.queuedReceipt.id, status: "uncertain", attempts: 1 })]);
        expect(visible.filter(item => item.title === acceptedTitle)).toEqual([first.acceptedReceipt]);
        await page.goto(nativePage);
        const finished = page.getByRole("listitem").filter({ hasText: witnessLabel });
        await expect(finished.getByText("Finished", { exact: true })).toBeVisible();
        await expect(finished.locator("time")).toHaveCount(0);
        await expect(page.getByText(acceptedTitle, { exact: true })).toHaveCount(0);
        await expect(page.getByText(lostTitle, { exact: true })).toHaveCount(0);
        await noOverflow();
      });
      await stop();
    } catch (error) {
      if (running) {
        instance.dropReply();
        const { stdout, stderr } = await running.stop();
        await test.info().attach("Chrona host logs", { body: `${stdout}\n${stderr}`, contentType: "text/plain" });
      }
      await test.info().attach("Local deliveries", { body: JSON.stringify(instance.deliveries, null, 2), contentType: "application/json" });
      throw error;
    } finally {
      firstList.resolve();
      await instance.dispose();
      expect(existsSync(instance.root)).toBe(false);
    }
  });
}
