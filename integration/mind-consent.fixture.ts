import assert from "node:assert/strict";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { moduleInstallResultSchema } from "../../Chrona/packages/contracts/src/steward/module-lifecycle";
import { testProviderManifest } from "../../Chrona/packages/kernel/src/__testing__/test-provider-process";
import { createInitialInstallationInstance } from "./initial-installation.fixture";

export const providerId = "e05-synthetic";
export const latePrompt = "E05 withdrawn conversation late input";
export const freshPrompt = "E05 birch sample measured twenty-four units on recheck.";
export const setupKey = "synthetic-e05-web-bootstrap";
export const password = "synthetic-e05-browser-password";
const providerName = testProviderManifest.name;
const string = { type: "string" };
const object = (properties: object, required: string[] = []) => ({ type: "object", properties, required });

async function material(directory: string, files: Record<string, string>) {
  await mkdir(directory);
  await Promise.all(Object.entries({ ...files, "chrona-material.json": JSON.stringify({ schema: 1, source: Object.keys(files),
    artifacts: [], build: { commands: [], toolchain: "Bun", target: "host" } }) }).map(([path, contents]) => writeFile(join(directory, path), contents)));
}

export async function createMindConsentInstance() {
  const instance = await createInitialInstallationInstance("chrona-e05-", 0.25);
  const programs = ["web", "chat", "mind", providerName, "notify"];
  const foreground: { runId: string; prompt: string }[] = [];
  const settled: typeof foreground = [];
  const tools: { runId: string; tool: string; output: Record<string, unknown> }[] = [];
  const errors: unknown[] = [];
  type Notice = { key: string; body: string; requestKey: string };
  const notices: Notice[] = [];
  const accepted = new Map<string, string>();
  const late = Promise.withResolvers<void>();
  const fresh = Promise.withResolvers<void>();
  const clock = join(instance.root, "observation-offset");
  let offset = 0;
  let receiver: ReturnType<typeof Bun.serve> | undefined;

  async function advanceObservation() {
    offset += 61_000;
    await writeFile(`${clock}.next`, String(offset));
    await rename(`${clock}.next`, clock);
  }

  return {
    ...instance, foreground, settled, tools, errors, notices, accepted, advanceObservation,
    releaseLate: () => late.resolve(),
    releaseFresh: () => fresh.resolve(),
    async prepare() {
      receiver = Bun.serve({ hostname: "127.0.0.1", port: 0, idleTimeout: 0, async fetch(request) {
        const event = await request.json();
        switch (new URL(request.url).pathname) {
          case "/tool": tools.push(event); break;
          case "/error": errors.push(event); break;
          case "/settled": settled.push(event); break;
          case "/foreground":
            foreground.push(event);
            if (event.prompt === latePrompt) await late.promise;
            if (event.prompt === freshPrompt) await fresh.promise;
            break;
          case "/notify": {
            notices.push(event);
            const prior = accepted.get(event.key);
            const id = prior ?? `local-e05-receipt-${accepted.size + 1}`;
            accepted.set(event.key, id);
            return Response.json({ id, status: "queued", duplicate: prior !== undefined });
          }
          default: return new Response(null, { status: 404 });
        }
        return new Response(null, { status: 204 });
      } });
      const provider = join(instance.root, providerName);
      const notify = join(instance.root, "notify");
      const entry = await readFile(join(import.meta.dir, "mind-consent-provider.fixture.ts"), "utf8");
      await material(provider, {
        "index.ts": entry,
        "receiver.txt": receiver.url.href,
        "module.json": JSON.stringify({ ...testProviderManifest, tests: [], activated: true,
          uses: [...testProviderManifest.uses, "tool-delegation.invoke"],
          tools: [...testProviderManifest.tools.filter(tool => tool.name !== "complete").map(tool => tool.name === "transcript"
            ? { ...tool, parameters: { ...tool.parameters, properties: { ...tool.parameters.properties, runId: string } } }
            : tool), { name: "inspect", description: "Inspect the isolated E05 provider", visibility: ["kernel"],
            parameters: object({ query: string, version: { type: "number" }, args: { ...object({}), additionalProperties: true }, providerId: string,
              operationId: string, configurationRevision: string }, ["query", "version", "args"]), output: {} }],
        }),
      });
      await material(notify, {
        "module.json": JSON.stringify({ manifestVersion: 1, version: "0.1.0", name: "notify", entry: "index.ts", keepAlive: true,
          tools: [{ name: "send", description: "Send to the isolated E05 receiver", visibility: ["modules"], idempotent: true,
            parameters: object({ key: string, body: string, title: string, level: string, format: string,
              responds: { type: "boolean" }, urgent: { type: "boolean" } }, ["key", "body", "title"]),
            output: object({ id: string, status: string, duplicate: { type: "boolean" } }, ["id", "status", "duplicate"]) }],
        }),
        "index.ts": `import { on } from "chrona";
on("tool", async event => {
  const response = await fetch(${JSON.stringify(new URL("/notify", receiver.url).href)}, { method: "POST",
    body: JSON.stringify({ ...event.args, requestKey: event.call.key }) });
  if (!response.ok) throw Error("E05 notification receiver HTTP " + response.status);
  return { result: await response.json() };
});
`,
      });
      await instance.prepareReleases({ chat: resolve(import.meta.dir, "../../release/chat"),
        mind: resolve(import.meta.dir, "../../release/mind"), [providerName]: provider, notify });
      // Expose the two owner reads only on this fixture's copy of the Chat page.
      const chat = join(instance.root, "external", "chat");
      const entryPath = join(chat, "index.ts"), record = join(chat, "chrona-material.json");
      const source = await readFile(entryPath, "utf8");
      const modified = source.replace('"observation-scope"]', '"observation-scope", "observations", "snapshot"]');
      assert.notEqual(modified, source);
      const materialRecord = await Bun.file(record).json();
      materialRecord.artifacts.find((file: { path: string }) => file.path === "index.ts").sha256 = new Bun.CryptoHasher("sha256").update(modified).digest("hex");
      await rm(entryPath);
      await rm(record);
      await writeFile(entryPath, modified);
      await writeFile(record, JSON.stringify(materialRecord));
      await writeFile(clock, "0");
      const preload = join(instance.root, "mind-clock.ts");
      await writeFile(preload, `import { readFileSync } from "node:fs";
const wallNow = Date.now;
Date.now = () => wallNow() + Number(readFileSync(${JSON.stringify(clock)}, "utf8"));
// Drive the ordinary check entry explicitly across the revocation barrier.
const interval = globalThis.setInterval;
globalThis.setInterval = (callback, delay, ...args) => interval(callback, delay === 10_000 ? 180_000 : delay, ...args);
`);
      const launcher = join(instance.root, "bin", "bun");
      const quote = (path: string) => "'" + path.replaceAll("'", "'\\''") + "'";
      await writeFile(launcher, `#!/bin/sh
if [ "$CHRONA_MODULE_NAME" = mind ]; then exec ${quote(process.execPath)} --preload ${quote(preload)} "$@"; fi
exec ${quote(process.execPath)} "$@"
`, { mode: 0o700 });
    },
    async install() {
      const installed = new Map<string, { id: string; hash: string }>();
      for (const name of programs) {
        let receipt = moduleInstallResultSchema.parse(await instance.admin("install", name));
        if (receipt.status === "pending_approval" && receipt.approvalId) {
          await instance.admin("approve", receipt.approvalId);
          receipt = moduleInstallResultSchema.parse(await instance.admin("install", name, "--request-key", receipt.requestKey));
        }
        assert(receipt.status === "installed" && receipt.moduleId && receipt.hash, JSON.stringify(receipt));
        installed.set(name, { id: receipt.moduleId, hash: receipt.hash });
      }
      const data = join(instance.dataDir, "platform", "data", installed.get("web")!.id);
      await mkdir(data, { recursive: true, mode: 0o700 });
      await writeFile(join(data, "web-host.json"), JSON.stringify({ apiKey: setupKey }), { mode: 0o600 });
      return installed;
    },
    async dispose() {
      late.resolve();
      fresh.resolve();
      try { await instance.dispose(); }
      finally { receiver?.stop(true); }
    },
  };
}
