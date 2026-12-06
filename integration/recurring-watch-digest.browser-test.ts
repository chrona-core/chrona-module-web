import { recordWithdrawal } from "../../Chrona/packages/kernel/src/notification-facts";
import { expect, test } from "../browser-test.fixture";
import { conversationId, openJourneyChat, readConversation, sendPrompt, thread } from "./chat-research-revision.fixture";
import { createWatchInstance, timerId, watchName, watchPrompts } from "./recurring-watch-digest.fixture";

test("[JOURNEY-002] [JOURNEY-013] a conversational watch honors notification limits, restart, and owner controls", async ({ page }) => {
  test.setTimeout(100_000);
  await using instance = await createWatchInstance("2026-12-02T15:00:00Z"); // 10:00 in New York
  await expect.poll(async () => (await instance.call<{ channels: { ready: boolean }[] }>("notify.routing", {})).channels).toMatchObject([{ ready: true }]);
  await instance.configureNotify();
  const timer = () => instance.db.timer.findFirstOrThrow({ where: { moduleId: instance.modules.get(watchName)!.id, timerId } });
  const countNotices = async (status: string) => (await instance.notices()).items.filter(item => item.status === status).length;
  const sentToday = async () => (await instance.call<{ chat: { sentToday: number } }>("notify.status", {})).chat.sentToday;
  const expectDelivered = async (count: number) => {
    await expect.poll(async () => {
      await instance.settle();
      return instance.deliveries.length;
    }).toBe(count);
    await expect.poll(() => countNotices("sent")).toBe(count);
  };
  const advance = async (at: string, price: number) => {
    await instance.updateClock(at, price);
    await instance.settle();
  };
  const settled = () => expect.poll(async () => (await readConversation(page)).active).toBeNull();

  await openJourneyChat(page, instance.origin);
  await sendPrompt(page, watchPrompts.create);
  await expect(page).toHaveURL(/\bconversation=/);
  const id = conversationId(page);
  instance.chooseConversation(id);
  await expect(thread(page).getByText("Watching the ferry fare every minute at $50 or more. Next check: 2026-12-02T15:01:00.000Z.")).toBeVisible();
  await settled();
  const original = await timer();
  expect(original).toMatchObject({ status: "active", nextAt: new Date("2026-12-02T15:01:00Z") });
  expect(instance.checks).toEqual([]);

  for (let index = 1; index <= 5; index++) {
    await advance(`2026-12-02T15:0${index}:00Z`, 60 + index);
    await expectDelivered(index);
    expect(instance.deliveries.at(-1)).toMatchObject({ title: `Ferry fare $${60 + index}`, link: `/chat?conversation=${id}` });
  }
  await page.goto(`${instance.origin}/today`);
  await expect(page.getByRole("region", { name: "Recent notifications" }).getByText("Ferry fare $61", { exact: true })).toBeVisible();
  const destination = new URL(instance.deliveries[0]!.link, instance.origin);
  await page.goto(destination.href);
  await expect(thread(page).getByText(watchPrompts.create, { exact: true })).toBeVisible();
  expect(conversationId(page)).toBe(id);

  await advance("2026-12-02T15:06:00Z", 66);
  await expect.poll(() => countNotices("folded")).toBe(1);
  expect(instance.deliveries).toHaveLength(5);
  await advance("2026-12-03T04:00:00Z", 69); // 23:00 on the same local day
  await expect.poll(() => countNotices("folded")).toBe(2);
  expect(instance.deliveries).toHaveLength(5);
  const withdrawn = instance.checks.at(-1)!;
  expect(withdrawn.value).toBe(69);
  expect(await sentToday()).toBe(5);

  await instance.stop();
  await expect(page.request.get(`${instance.origin}/health`, { timeout: 1_000 })).rejects.toThrow();
  await instance.updateClock("2026-12-03T04:06:00Z", 70); // 23:06, six missed periods later
  expect(instance.checks).toHaveLength(7);
  const withdrawal = await recordWithdrawal(instance.db, instance.workspaceId, withdrawn.key, instance.now());
  await instance.start();
  await instance.settle();
  await expect.poll(() => instance.checks.length).toBe(8);
  expect(instance.checks[7]).toMatchObject({ scheduledAt: "2026-12-03T04:01:00.000Z", firedAt: "2026-12-03T04:06:00.000Z", threshold: 50, value: 70 });
  expect(await timer()).toMatchObject({ id: original.id, nextAt: new Date("2026-12-03T04:07:00Z"), lastResult: "delivered" });
  await expect.poll(async () => (await instance.db.kernelFact.findUniqueOrThrow({ where: { id: withdrawal.id } })).consumedAt).not.toBeNull();
  expect(await sentToday()).toBe(5);
  expect(instance.checks).toHaveLength(8);

  await advance("2026-12-03T05:00:00Z", 71); // 00:00 local, quiet with a fresh daily budget
  expect(await sentToday()).toBe(0);
  expect((await instance.notices()).items).toEqual(expect.arrayContaining([
    expect.objectContaining({ title: "Ferry fare $66", status: "folded" }),
    expect.objectContaining({ title: "Ferry fare $70", status: "folded" }),
    expect.objectContaining({ title: "Ferry fare $71", status: "folded" }),
  ]));
  expect((await instance.notices()).items.some(item => item.title === "Ferry fare $69")).toBe(false);
  expect(instance.deliveries).toHaveLength(5);

  await advance("2026-12-03T14:00:00Z", 10); // 09:00 local, the digest boundary
  await expectDelivered(6);
  const digests = instance.deliveries.filter(delivery => delivery.key.startsWith("digest:"));
  expect(digests).toHaveLength(1);
  expect(digests[0]).toMatchObject({ key: "digest:2026-12-03", link: "/today" });
  expect(digests[0]!.body).toContain("Ferry fare $66");
  expect(digests[0]!.body).toContain("Ferry fare $70");
  expect(digests[0]!.body).toContain("Ferry fare $71");
  expect(digests[0]!.body).not.toContain("Ferry fare $69");
  await page.goto(`${instance.origin}/today`);
  await expect(page.getByRole("region", { name: "Recent notifications" }).getByText(digests[0]!.title, { exact: true })).toBeVisible();
  await page.goto(destination.href);
  await expect(thread(page).getByText(watchPrompts.create, { exact: true })).toBeVisible();

  await sendPrompt(page, watchPrompts.update);
  await expect(thread(page).getByText("The same watch now alerts at $100 or more.")).toBeVisible();
  await settled();
  await advance("2026-12-03T14:01:00Z", 85);
  expect(instance.checks.at(-1)).toMatchObject({ value: 85, threshold: 100 });
  expect(instance.deliveries).toHaveLength(6);
  await advance("2026-12-03T14:02:00Z", 105);
  await expectDelivered(7);
  expect(instance.deliveries.at(-1)).toMatchObject({ title: "Ferry fare $105", link: `/chat?conversation=${id}` });

  await sendPrompt(page, watchPrompts.pause);
  await expect(thread(page).getByText("The ferry fare watch is paused.")).toBeVisible();
  await settled();
  expect(await timer()).toMatchObject({ id: original.id, status: "cancelled", nextAt: null });
  const beforePause = instance.checks.length;
  await advance("2026-12-03T14:05:00Z", 110);
  expect(instance.checks).toHaveLength(beforePause);
  expect(instance.deliveries).toHaveLength(7);

  await sendPrompt(page, watchPrompts.resume);
  await expect(thread(page).getByText("The ferry fare watch is active.")).toBeVisible();
  await settled();
  await advance("2026-12-03T14:06:00Z", 111);
  await expectDelivered(8);
  expect(instance.checks).toHaveLength(beforePause + 1);
  expect(instance.checks.at(-1)).toMatchObject({ value: 111, threshold: 100 });
  await sendPrompt(page, watchPrompts.stop);
  await expect(thread(page).getByText("The ferry fare watch is stopped.")).toBeVisible();
  await settled();
  expect(await timer()).toMatchObject({ id: original.id, status: "cancelled", nextAt: null });
  await advance("2026-12-03T14:12:00Z", 115);
  expect(instance.checks).toHaveLength(beforePause + 1);
  expect(instance.deliveries).toHaveLength(8);
  expect(new Set(instance.deliveries.map(delivery => delivery.key)).size).toBe(8);
  expect(conversationId(page)).toBe(id);
  expect(instance.provider.callbackErrors).toEqual([]);
});
