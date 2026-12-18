import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, rename, symlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { moduleInstallResultSchema } from "../../Chrona/packages/contracts/src/steward/module-lifecycle";
import { createInitialInstallationInstance } from "./initial-installation.fixture";

export const channelName = "e04-channel";
export const reminderPage = "reminders";
export const lostTitle = "Reminder with a lost reply";

function applicationRoot(name: string) {
  const sibling = resolve(import.meta.dir, `../../chrona-module-${name}`);
  return existsSync(join(sibling, "module.json")) ? sibling : join(sibling, `chrona-module-${name}`);
}

async function install(instance: Awaited<ReturnType<typeof createInitialInstallationInstance>>, name: string) {
  let receipt = moduleInstallResultSchema.parse(await instance.admin("install", name));
  if (receipt.status === "pending_approval" && receipt.approvalId) {
    await instance.admin("approve", receipt.approvalId);
    receipt = moduleInstallResultSchema.parse(await instance.admin("install", name, "--request-key", receipt.requestKey));
  }
  if (receipt.status !== "installed" || !receipt.moduleId || !receipt.hash) throw new Error(`Expected installed ${name}: ${JSON.stringify(receipt)}`);
  return { id: receipt.moduleId, hash: receipt.hash };
}

type Delivery = { key: string; title: string; body: string; format: string; link: string; callId: string; requestKey: string };

export async function createReminderNotificationsInstance() {
  const instance = await createInitialInstallationInstance("chrona-e04-", 0.25);
  const deliveries: Delivery[] = [];
  const dropReply = Promise.withResolvers<void>();
  let receiver: ReturnType<typeof Bun.serve> | undefined;
  const clock = join(instance.root, "clock");
  const advanceClock = async (at: number) => {
    // Each process sees a complete timestamp even when it ticks during a write.
    await writeFile(`${clock}.next`, String(at));
    await rename(`${clock}.next`, clock);
  };

  return {
    ...instance, deliveries, advanceClock,
    dropReply: () => dropReply.resolve(),
    async install() {
      receiver = Bun.serve({ hostname: "127.0.0.1", port: 0, idleTimeout: 0, async fetch(request) {
        const delivery = await request.json() as Delivery;
        deliveries.push(delivery);
        if (delivery.title === lostTitle) {
          await dropReply.promise;
          // The effect was accepted but no delivery receipt reaches the channel.
          return new Response(null, { status: 204 });
        }
        return Response.json({ outcome: "accepted", receiptRef: `local:${delivery.key}` });
      } });
      const notify = applicationRoot("notify");
      const remind = applicationRoot("remind");
      const channel = join(instance.root, channelName);
      await writeChannelMaterial(channel, remind, receiver.url.href);
      // A split checkout can put the locked Remind dependencies in a separate local directory.
      const remindDependencies = process.env.CHRONA_TEST_REMIND_NODE_MODULES;
      let remindRelease = remind;
      if (remindDependencies) {
        remindRelease = join(instance.root, "remind-release");
        await mkdir(remindRelease);
        const material = await Bun.file(join(remind, "chrona-material.json")).json() as { source: string[]; artifacts: { path: string }[] };
        await Promise.all(["chrona-material.json", ...material.source, ...material.artifacts.map(artifact => artifact.path)].map(async path => {
          const target = join(remindRelease, path);
          await mkdir(dirname(target), { recursive: true });
          await copyFile(join(remind, path), target);
        }));
        await symlink(resolve(remindDependencies), join(remindRelease, "node_modules"), "dir");
      }
      await instance.prepareReleases({ notify, remind: remindRelease, [channelName]: channel });
      await advanceClock(Date.now());
      await installClock(instance.root, clock);
      const web = await install(instance, "web");
      await install(instance, "notify");
      const installedRemind = await install(instance, "remind");
      const installedChannel = await install(instance, channelName);
      const setupToken = randomBytes(32).toString("base64url");
      const webData = join(instance.dataDir, "platform", "data", web.id);
      await mkdir(webData, { recursive: true, mode: 0o700 });
      await writeFile(join(webData, "web-host.json"), JSON.stringify({ publicUrl: instance.origin, requireSetupLink: true }), { mode: 0o600 });
      await writeFile(join(webData, "web-setup.json"), JSON.stringify({ digest: createHash("sha256").update(setupToken).digest("hex"),
        expiresAt: Date.now() + 15 * 60_000 }), { mode: 0o600 });
      return { remind: installedRemind, channel: installedChannel, setupToken };
    },
    async dispose() {
      dropReply.resolve();
      try { receiver?.stop(true); }
      finally { await instance.dispose(); }
    },
  };
}

async function installClock(root: string, clock: string) {
  const preload = join(root, "clock.ts");
  await writeFile(preload, `import { readFileSync } from "node:fs";
const now = () => Number(readFileSync(${JSON.stringify(clock)}, "utf8"));
const WallDate = Date;
globalThis.Date = new Proxy(WallDate, {
  construct(target, args) { return Reflect.construct(target, args.length ? args : [now()]); },
  get(target, key) { return key === "now" ? now : Reflect.get(target, key); },
  apply() { return new WallDate(now()).toString(); },
});
if (process.env.CHRONA_MODULE_NAME === "notify") {
  // Keep production polling logic, including its 60-second recovery threshold, on the fixture clock.
  const interval = setInterval;
  globalThis.setInterval = (callback, delay, ...args) => interval(callback, delay === 15_000 ? 250 : delay, ...args);
}
`);
  const launcher = join(root, "bin", "bun");
  const quote = (path: string) => "'" + path.replaceAll("'", "'\\''") + "'";
  const script = (await readFile(launcher, "utf8")).replace("#!/bin/sh\n", `#!/bin/sh
case "$CHRONA_MODULE_NAME" in
  notify|remind) exec ${quote(process.execPath)} --preload ${quote(preload)} "$@" ;;
esac
`);
  await writeFile(launcher, script);
}

async function writeChannelMaterial(directory: string, remind: string, receiverUrl: string) {
  const remindManifest = await Bun.file(join(remind, "module.json")).json() as { tools: { name: string }[] };
  const tools = remindManifest.tools.filter(tool => ["create", "list", "cancel"].includes(tool.name));
  const string = { type: "string" };
  const object = (properties: object, required: string[]) => ({ type: "object", properties, required });
  const module = { manifestVersion: 1, version: "0.1.0",
    name: channelName, entry: "index.ts", activated: true, keepAlive: true,
    uses: ["web.page-set", "notify.channel", "module-callback.mount", ...tools.map(tool => `remind.${tool.name}`)],
    tools: [...tools, { name: "deliver", description: "Deliver to the isolated E04 receiver", visibility: ["modules"],
      parameters: object({ key: string, title: string, body: string, format: string, link: string, recipient: string,
        approval: string, scoped: { type: "boolean" } }, ["key", "title", "body"]),
      output: object({ outcome: { const: "accepted" }, receiptRef: string }, ["outcome", "receiptRef"]) }],
  };
  await mkdir(directory);
  const sources = {
    "module.json": JSON.stringify(module),
    "index.ts": `import { applicationCall, chrona, ModelError, on } from "chrona";
import { readFileSync } from "node:fs";
on("activated", async event => {
  const { callbackId } = await applicationCall("module-callback.mount", { recipientId: chrona.dependencies.notify, tool: "deliver" });
  const registered = await applicationCall("notify.channel", { callbackId, channel: ${JSON.stringify(channelName)}, tool: "deliver", ready: true, at: event.now });
  if (registered?.ready !== true) throw new Error("Channel registration failed: " + JSON.stringify(registered));
  await applicationCall("web.page-set", { id: ${JSON.stringify(reminderPage)}, title: "Reminder test controls", layout: "document",
    tools: ["create", "list", "cancel"], javascript: readFileSync(new URL("./page.js", import.meta.url), "utf8") });
  return {};
});
on("tool", async event => {
  if (event.id === "deliver") {
    const response = await fetch(${JSON.stringify(receiverUrl)}, { method: "POST",
      body: JSON.stringify({ ...event.args, callId: event.call.id, requestKey: event.call.key }) });
    // Terminate the SDK channel without replying after the receiver accepted the effect.
    if (response.status === 204) process.exit(1);
    if (!response.ok) throw new Error("Receiver failed: HTTP " + response.status);
    return { result: await response.json() };
  }
  if (!["create", "list", "cancel"].includes(event.id)) throw new ModelError("invalid", "Unknown E04 tool");
  return { result: await applicationCall("remind." + event.id, event.args) };
});
`,
    "page.js": `import { createElement as h } from "react";
import { defineChronaPage, useModuleMutation, useModuleQuery } from "@chrona/web-ui";
export default defineChronaPage(function ReminderControls() {
  const list = useModuleQuery("list");
  const create = useModuleMutation("create", { onSuccess: () => list.refetch() });
  const cancel = useModuleMutation("cancel", { onSuccess: () => list.refetch() });
  return h("section", null,
    h("h1", null, "Reminder test controls"),
    h("form", { onSubmit: event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      create.mutate({ label: fields.get("label"), text: fields.get("text"), timezone: "UTC",
        rule: JSON.stringify({ kind: "daily", time: fields.get("time") }) });
    } },
    ...[["Label", "label", "text"], ["Message", "text", "text"], ["Daily time (UTC)", "time", "time"]].map(([label, name, type]) =>
      h("div", { key: name }, h("label", null, label, h("input", { name, type, required: true })))),
    h("button", { disabled: create.isPending }, "Create repeating reminder")),
    create.data && h("p", { role: "status" }, "Scheduled: " + create.data.nextAt),
    cancel.data && h("p", { role: "status" }, cancel.data.cancelled ? "Reminder cancelled" : "Reminder already cancelled"),
    (create.error || cancel.error || list.error) && h("p", { role: "alert" }, (create.error || cancel.error || list.error).message),
    h("ul", null, ...(list.data?.reminders ?? []).map(item => h("li", { key: item.key },
      h("span", null, item.label), h("button", { disabled: cancel.isPending, onClick: () => cancel.mutate({ key: item.key }) }, "Cancel " + item.label)))));
});
`,
  };
  await Promise.all(Object.entries({ ...sources, "chrona-material.json": JSON.stringify({ schema: 1, source: Object.keys(sources),
    artifacts: [], build: { commands: [], toolchain: "Bun", target: "host" } }) }).map(([path, text]) => writeFile(join(directory, path), text)));
}
