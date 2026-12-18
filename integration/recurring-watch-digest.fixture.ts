import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { moduleManifestSchema } from "../../Chrona/packages/contracts/src/steward";
import { testModuleProcess } from "../../Chrona/packages/kernel/src/__testing__/module-test-process";
import { createJourneyInstance } from "./chat-research-revision.fixture";

export const watchName = "ferry-watch";
const channelName = "watch-channel";
export const timerId = "weekday-fare";
export const minute = 60_000;
const string = { type: "string" };
const settings = { dailyCap: 5, quietHours: { start: "23:00", end: "08:00" }, timezone: "America/New_York", digestAt: "09:00" };
const create = "Watch the weekday ferry fare every minute. Notify me whenever it reaches $50 or more.";
const update = "Keep watching the same fare, but raise the alert threshold to $100.";
const pause = "Pause this ferry fare watch.";
const resume = "Resume the same ferry fare watch.";
const stop = "Stop the ferry fare watch permanently.";
export const watchPrompts = { create, update, pause, resume, stop };

type Watch = { session: string; threshold: number; status: "active" | "paused" | "stopped" };
type Check = { key: string; scheduledAt: string; firedAt: string; value: number; threshold: number };
type Delivery = { key: string; title: string; body: string; link: string };
type Instance = Awaited<ReturnType<typeof createJourneyInstance>>;
type Call = Parameters<Parameters<typeof testModuleProcess>[0]>[1];

async function moduleCall<T>(call: Call, target: string, args: Record<string, unknown>, key = randomUUID()): Promise<T> {
  const response = await call("call", { target, args, mode: "sync", key }) as { result?: { output: T }; error?: { message: string } };
  assert.equal(response.error, undefined, `${target}: ${response.error?.message}`);
  return response.result!.output;
}

export async function createWatchInstance(initialTime: string) {
  await using cleanup = new AsyncDisposableStack();
  const fixtureRoot = await mkdtemp(join(tmpdir(), "chrona-watch-clock-"));
  cleanup.defer(() => rm(fixtureRoot, { recursive: true, force: true }));
  const clockFile = join(fixtureRoot, "clock");
  const preload = join(fixtureRoot, "clock.ts");
  let time = Date.parse(initialTime);
  let price = 0;
  const now = () => new Date(time);
  const conversation = Promise.withResolvers<string>();
  const checks: Check[] = [];
  const deliveries: Delivery[] = [];
  let instance: Instance;
  const updateClock = async (at: string, value: number) => {
    time = Date.parse(at);
    price = value;
    await writeFile(`${clockFile}.next`, String(time));
    await rename(`${clockFile}.next`, clockFile);
  };
  await updateClock(initialTime, price);
  await writeFile(preload, `import { readFileSync } from "node:fs";
const WallDate = Date;
const now = () => Number(readFileSync(${JSON.stringify(clockFile)}, "utf8"));
globalThis.Date = new Proxy(WallDate, {
  construct(target, args) { return Reflect.construct(target, args.length ? args : [now()]); },
  get(target, key) { return key === "now" ? now : Reflect.get(target, key); },
  apply() { return new WallDate(now()).toString(); },
});
const interval = setInterval;
globalThis.setInterval = (callback, delay, ...args) => interval(callback, delay === 15_000 ? 150 : delay, ...args);
`);

  // Mind admission is covered separately. This fixture owns the source and threshold, while the
  // kernel delivers the durable timer and Notify owns budgeting, withdrawal and channel delivery.
  const watch = testModuleProcess(async ({ trigger }, call, input) => {
    const state = join(input.dataDir, "watch.json");
    const current = async () => JSON.parse(await readFile(state, "utf8")) as Watch;
    if (trigger.kind === "timer") {
      assert.equal(trigger.timerId, timerId);
      const { session, threshold, status } = await current();
      assert.equal(status, "active");
      const key = `ferry-fare:${trigger.eventId}`;
      if (price >= threshold) {
        // Use trusted Chat attribution so the real Notify composer includes the conversation ID.
        const result = await instance.kernelCall("notify.send", { key, level: "now", app: "chat", session,
          title: `Ferry fare $${price}`, body: `The fare is $${price}, at or above $${threshold}. Review your ferry plans.` }, key);
        assert(result && typeof result === "object" && "id" in result, JSON.stringify(result));
      }
      checks.push({ key, scheduledAt: trigger.scheduledAt, firedAt: trigger.firedAt, value: price, threshold });
      return {};
    }
    assert.equal(trigger.kind, "tool");
    const { id, args } = trigger;
    const saved = id === "start" ? { session: String(args.session), threshold: Number(args.threshold), status: "active" as const } : await current();
    if (id === "threshold") saved.threshold = Number(args.threshold);
    else if (id !== "start") saved.status = id === "pause" ? "paused" : id === "stop" ? "stopped" : "active";
    await writeFile(state, JSON.stringify(saved));
    if (id === "threshold") return { result: saved };
    const schedule = { kind: "every", milliseconds: minute };
    const timer = saved.status === "active"
      ? await moduleCall(call, "timers.set", { id: timerId, schedule })
      : await moduleCall(call, "timers.cancel", { id: timerId });
    return { result: { ...saved, timer } };
  });
  const channel = testModuleProcess(async ({ trigger, now: firedAt, bindings }, call) => {
    if (trigger.kind === "activated") {
      const { callbackId } = await moduleCall<{ callbackId: string }>(call, "module-callback.mount", { recipientId: bindings!.notify, tool: "deliver" });
      assert.deepEqual(await moduleCall(call, "notify.channel", { callbackId, channel: channelName, tool: "deliver", ready: true, at: firedAt }), { ready: true });
      return {};
    }
    assert.equal(trigger.kind, "tool");
    assert.equal(trigger.id, "deliver");
    const delivery = trigger.args as Delivery;
    deliveries.push(delivery);
    return { result: { outcome: "accepted", receiptRef: `local:${delivery.key}` } };
  });
  const watchManifest = moduleManifestSchema.parse({ manifestVersion: 1, version: "0.1.0", name: watchName, entry: "index.ts", keepAlive: true,
    uses: ["timers.set", "timers.cancel"],
    tools: ["start", "threshold", "pause", "resume", "stop"].map(name => ({ name, description: `Control the synthetic fare watch (${name})`, visibility: ["owner"],
      parameters: { type: "object", properties: { session: string, threshold: { type: "number" } } }, output: {} })),
  });
  const channelManifest = moduleManifestSchema.parse({ manifestVersion: 1, version: "0.1.0", name: channelName, entry: "index.ts", activated: true, keepAlive: true, uses: ["notify.channel", "module-callback.mount"],
    tools: [{ name: "deliver", description: "Deliver to the isolated notification receiver", visibility: ["modules"],
      parameters: { type: "object", properties: { key: string, title: string, body: string, format: string, link: string,
        recipient: string, approval: string, scoped: { type: "boolean" } }, required: ["key", "title", "body"] },
      output: { type: "object", properties: { outcome: { const: "accepted" }, receiptRef: string }, required: ["outcome", "receiptRef"] } }],
  });
  instance = await createJourneyInstance({ releases: ["notify"], now, peers: [{ manifest: watchManifest, peer: watch }, { manifest: channelManifest, peer: channel }],
    startModule(native, input) {
      if (input.identity.name !== "notify") return native(input);
      const sdk = join(input.dataDir, "../../node_modules/chrona");
      return native({ ...input, entry: { path: "index.ts", runtime: "env", args: [
        `CHRONA_SDK=${sdk}`, process.execPath, "--preload", join(sdk, "chrona-sdk-loader.ts"), "--preload", preload,
      ] } });
    },
    async reply(request, invoke) {
      if (request.prompt === create) {
        const session = await conversation.promise;
        const started = await invoke<Watch & { timer: { nextAt: string; status: string } }>("m_ferry_watch_start", { session, threshold: 50 });
        assert.equal(started.timer.status, "active");
        return `Watching the ferry fare every minute at $50 or more. Next check: ${started.timer.nextAt}.`;
      }
      if (request.prompt === update) {
        const changed = await invoke<Watch>("m_ferry_watch_threshold", { threshold: 100 });
        return `The same watch now alerts at $${changed.threshold} or more.`;
      }
      const action = request.prompt === pause ? "pause" : request.prompt === resume ? "resume" : "stop";
      assert([pause, resume, stop].includes(request.prompt));
      const changed = await invoke<Watch>(`m_ferry_watch_${action}`, {});
      return `The ferry fare watch is ${changed.status}.`;
    },
  });
  cleanup.defer(() => instance[Symbol.asyncDispose]());
  const resources = cleanup.move();
  const notices = () => instance.call<{ items: { id: string; title: string; status: string; body: string }[] }>("notify.list", { limit: 50 });
  return { ...instance, checks, deliveries, notices, now, updateClock, chooseConversation: (id: string) => conversation.resolve(id),
    async configureNotify() {
      assert.deepEqual(await instance.call("notify.settings", { settings: JSON.stringify(settings) }), { settings });
      await instance.call("activity.consumer", { moduleId: instance.modules.get("notify")!.id });
      const routes = await instance.call<{ channels: { name: string; ready: boolean; receiveRevision: string }[] }>("notify.routing", {});
      const channel = routes.channels.find(item => item.name === channelName);
      assert(channel?.ready, JSON.stringify(routes));
      await instance.call("notify.routing", { receiveChannel: channelName, receiveRevision: channel.receiveRevision, allowReceiving: true });
      assert.equal((await instance.call<{ primary: string }>("notify.routing", { primary: channelName })).primary, channelName);
    },
    [Symbol.asyncDispose]: () => resources.disposeAsync(),
  };
}
