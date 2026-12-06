import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Page } from "@playwright/test";
import { moduleInstallResultSchema } from "../../Chrona/packages/contracts/src/steward/module-lifecycle";
import { testProviderManifest } from "../../Chrona/packages/kernel/src/__testing__/test-provider-process";
import { expect, pageToolReference } from "../browser-test.fixture";
import { createInitialInstallationInstance } from "./initial-installation.fixture";

export const providerId = "mind-scenario";
const providerModule = "scenario-provider";
const string = { type: "string" };

type Args = Record<string, unknown>;
type Run = { id: string; role: "chat" | "worker" | "verification" | "understand" | "admission"; prompt: string; ended: boolean };

export async function startMindWorkbench(page: Page) {
  const instance = await createInitialInstallationInstance("chrona-mind-workbench-", 0.25);
  const installed = new Map<string, { id: string; hash: string }>();
  const api = `${instance.origin}/api/web`;
  const setupKey = "local-mind-workbench-setup";
  const launch = async () => {
    const host = instance.start();
    await expect.poll(async () => {
      try { return (await instance.get("/ready")).status; }
      catch { return 0; }
    }, { timeout: 15_000 }).toBe(200);
    return host;
  };
  const tool = async <T>(target: string, args: Args = {}): Promise<T> => {
    const [module] = target.split(".");
    const ref = module === providerModule ? undefined : await pageToolReference(page.request, api, module);
    const response = await page.request.post(`${api}/call`, { data: { target, args, ...(ref ? { page: ref } : {}) }, timeout: 8_000 });
    const body = await response.text();
    expect(response.ok(), body).toBe(true);
    const outer = JSON.parse(body);
    const value = typeof outer.json === "string" ? JSON.parse(outer.json) : outer;
    expect(value.error ?? null, body).toBeNull();
    return value as T;
  };
  const command = <T>(operation: string, run?: Run, args: Args = {}) => tool<T>(`${providerModule}.scenario`, {
    operation, ...(run ? { operationId: run.id } : {}), ...args,
  });
  const invoke = async <T>(run: Run, name: string, input: Args): Promise<T> => {
    const result = await command<{ reply?: { json: string }; failure?: unknown }>("invoke", run, {
      tool: `m_mind_${name}`, key: crypto.randomUUID(), input,
    });
    expect(result.failure).toBeUndefined();
    const value = JSON.parse(result.reply!.json);
    expect(value.error ?? null, JSON.stringify(value)).toBeNull();
    return value;
  };

  try {
    const provider = join(instance.root, providerModule);
    await mkdir(provider);
    const source = await readFile(resolve(import.meta.dir, "../../chrona-module-mind/integration/mind-scenario-provider.ts"), "utf8");
    const manifest = {
      ...testProviderManifest, name: providerModule, tests: [], activated: true,
      uses: [...testProviderManifest.uses, "runtime-callback.before-agent-start", "tool-delegation.invoke"],
      tools: [...testProviderManifest.tools.filter(tool => tool.name !== "complete"), {
        name: "scenario", description: "Drive the local deterministic provider", visibility: ["owner"],
        parameters: { type: "object", properties: { operation: string, operationId: string, tool: string,
          input: { type: "object", properties: {}, additionalProperties: true }, key: string } }, output: {},
      }],
    };
    await Promise.all([
      writeFile(join(provider, "index.ts"), source),
      writeFile(join(provider, "module.json"), JSON.stringify(manifest)),
      writeFile(join(provider, "chrona-material.json"), JSON.stringify({ schema: 1, source: ["index.ts", "module.json"],
        artifacts: [], build: { commands: [], toolchain: "Bun", target: "host" } })),
    ]);
    await instance.prepareReleases({ chat: resolve(import.meta.dir, "../../chrona-module-chat"),
      mind: resolve(import.meta.dir, "../../chrona-module-mind"), [providerModule]: provider });
    const bootstrap = await launch();
    const stopped = await bootstrap.stop();
    expect(stopped.code, stopped.stderr).toBe(0);
    for (const name of ["web", "chat", "mind", providerModule]) {
      let receipt = moduleInstallResultSchema.parse(await instance.admin("install", name));
      if (receipt.status === "pending_approval" && receipt.approvalId) {
        await instance.admin("approve", receipt.approvalId);
        receipt = moduleInstallResultSchema.parse(await instance.admin("install", name, "--request-key", receipt.requestKey));
      }
      expect(receipt.status, JSON.stringify(receipt)).toBe("installed");
      installed.set(name, { id: receipt.moduleId!, hash: receipt.hash! });
    }
    const webData = join(instance.dataDir, "platform", "data", installed.get("web")!.id);
    await mkdir(webData, { recursive: true, mode: 0o700 });
    await writeFile(join(webData, "web-host.json"), JSON.stringify({ apiKey: setupKey }), { mode: 0o600 });
    await launch();
    await expect.poll(async () => (await instance.get("/api/web/auth/status")).status, { timeout: 12_000 }).toBe(200);
    const setup = await page.request.post(`${api}/auth/setup`, { headers: { Authorization: `Bearer ${setupKey}` },
      data: { password: "local-mind-workbench-browser" } });
    expect(setup.ok(), await setup.text()).toBe(true);
    for (const module of ["mind", "chat"]) {
      const registration = () => page.request.get(`${api}/pages/${module}/main`);
      await expect.poll(async () => (await registration()).status(), { timeout: 12_000 }).toBe(200);
      expect(await (await registration()).json()).toMatchObject({ module, id: "main", moduleId: installed.get(module)!.id, hash: installed.get(module)!.hash });
    }
    return {
      ...instance, installed, tool, command, invoke,
      runs: () => command<Run[]>("list"),
      mindPage: `${instance.origin}/p/mind/main`,
      chatPage: (id: string) => `${instance.origin}/p/chat/main?conversation=${encodeURIComponent(id)}`,
    };
  } catch (error) {
    await instance.dispose();
    throw error;
  }
}
