import { expect, test } from "bun:test";
import { providerDashboard, providerModels } from "./provider-dashboard";

const inspections = ["environment", "models"].map(query => ({ query, scope: "provider", version: 1 }));
const capabilities = { conversation: true, completion: true, images: true, resume: true };
const registered = [
  { id: "pi", name: "Pi", moduleId: "pi-id", hash: "pi-hash", available: true, inspections, capabilities },
  { id: "remote-gpu-pi", name: "GPU · Pi", moduleId: "remote-id", hash: "remote-hash", available: true, inspections, capabilities },
  { id: "remote-staging-pi", name: "Staging · Pi", moduleId: "remote-id", hash: "remote-hash", available: false, inspections, capabilities },
];
function fixture(options: { deferModels?: boolean; failEnvironment?: boolean; failModels?: boolean; paginated?: boolean; noHosts?: boolean; removedHosts?: boolean; emptyConfig?: boolean; failHosts?: boolean } = {}) {
  const calls: string[] = [];
  const remoteRegistrations = options.removedHosts ? [] : registered.slice(1);
  const view = providerDashboard(async (target, args, callOptions) => {
    if (target === "agent.providers") return { items: options.noHosts ? [] : args?.cursor ? remoteRegistrations : registered.slice(0, 1), nextCursor: !options.noHosts && !args?.cursor ? "next" : null };
    if (target === "modules.list") return { items: ["pi", "chat", "remote"].map(name => ({ id: `${name}-id`, name, status: "active", activeHash: `${name}-hash` })) };
    if (target === "modules.compatibility") {
      expect(args).toEqual({ settingsModuleId: "chat-id" });
      return { generation: { base: { baseline: "active", revision: "source" }, values: { defaultProvider: "remote-gpu-pi" } } };
    }
    if (target === "modules.tools") {
      const toolName = (args?.target as { tool?: string } | undefined)?.tool;
      return { admission: { visibility: ["owner"], readOnly: toolName !== "settings" } };
    }
    if (typeof target !== "string") {
      expect(callOptions?.expectedTarget).toEqual({ moduleId: target.moduleId, hash: `${target.moduleId.split("-")[0]}-hash` });
      if (target.tool === "hosts" && options.failHosts) throw new Error("Host list unavailable");
      if (target.tool === "hosts") return options.noHosts || options.removedHosts || options.emptyConfig ? [] : [
        { slug: "gpu", name: "GPU", endpoint: "http://gpu.test", enabled: true, tokenConfigured: true, token: "must-not-be-returned" },
        { slug: "staging", name: "Staging", endpoint: "http://staging.test", enabled: false, tokenConfigured: false },
        { slug: "dev_box", name: "Dev", endpoint: "http://dev.test", enabled: true, tokenConfigured: false },
      ];
    }
    if (target !== "agent.inspect") throw new Error(`Unexpected call: ${JSON.stringify(target)}`);
    const { providerId, query } = args!;
    calls.push(`${providerId}:${query}`);
    const local = providerId === "pi";
    if (!local && (query === "models" ? options.failModels : options.failEnvironment)) throw new Error(`${query} unavailable`);
    const cursor = (args?.args as { cursor?: string }).cursor;
    return { query, version: 1, data: query === "environment" ? {
      locality: local ? "local" : "remote", hostId: local ? "local" : "gpu", hostName: local ? "fixture" : "GPU", platform: "linux", defaultCwd: "/work",
      driver: "pi", driverLabel: "Pi", directoryPolicy: { mode: local ? "unrestricted" : "restricted", allowedRoots: local ? [] : ["/work"] },
    } : { defaultModel: "fixture/model", nextCursor: options.paginated && !local ? String(Number(cursor ?? 0) + 1) : null,
      models: [{ id: options.paginated && !local ? `fixture/model-${cursor ?? 0}` : "fixture/model", label: "Fixture", effort: { options: ["low", "high"], default: "low" } }] } };
  }, options.deferModels);
  return { calls, view };
}

test('[WEB-019] deferred dashboard skips model calls and checks the registration on each independent read', async () => {
  const { calls, view } = fixture({ deferModels: true });
  expect((await view).hosts[0].drivers[0].modelsPending).toBe(true);
  expect(calls.some(call => call.endsWith(':models'))).toBe(false);
  const call = async (target: unknown) => target === 'agent.providers' ? { items: registered } :
    { query: 'models', version: 1, data: { defaultModel: 'fast', models: [{ id: 'fast', label: 'Fast', effort: null }], nextCursor: null } };
  expect((await providerModels(call, 'pi', 'pi-hash')).defaultModel).toBe('fast');
  await expect(providerModels(call, 'pi', 'old')).rejects.toThrow();
});


test("groups registered and configured providers without exposing credentials", async () => {
  const { calls, view } = fixture();
  const data = await view;
  expect(data).toMatchObject({ preferred: "remote-gpu-pi", chatModule: { id: "chat-id", name: "chat", base: { baseline: "active", revision: "source" } }, remoteModule: { id: "remote-id", name: "remote" } });
  expect(data.items.map(item => item.id)).toEqual(registered.map(item => item.id));
  expect(data.hosts.map(host => host.key)).toEqual(["local:local", "remote:dev_box", "remote:gpu", "remote:staging"]);
  const [local, dev, gpu, staging] = data.hosts;
  expect(local).toMatchObject({ hostName: "本机", hostname: "fixture", drivers: [{ statusState: "online" }] });
  expect(dev).toMatchObject({ tokenConfigured: false, drivers: [{ id: "remote-dev-box-pi", registered: false, statusState: "missing_credentials" }] });
  expect(gpu).toMatchObject({ endpoint: "http://gpu.test", directoryPolicy: { mode: "restricted", allowedRoots: ["/work"] }, drivers: [{ defaultModel: "fixture/model", models: [{ effort: { default: "low" } }] }] });
  expect(staging.drivers).toMatchObject([{ id: "remote-staging-pi", registered: true, available: false, statusState: "disabled" }]);
  expect(calls.some(call => call.startsWith("remote-staging"))).toBe(false);
  expect(JSON.stringify(data)).not.toContain("must-not-be-returned");
});

test("[WEB-019] the registry alone determines membership, even when Remote configuration is unavailable", async () => {
  const removed = await fixture({ removedHosts: true }).view;
  expect(removed.hosts.map(host => host.key)).toEqual(["local:local"]);
  expect(removed.items.map(item => item.id)).toEqual(["pi"]);
  const empty = await fixture({ emptyConfig: true }).view;
  expect(empty.items.map(item => item.id)).toEqual(registered.map(item => item.id));
  const unavailable = await fixture({ failHosts: true }).view;
  expect(unavailable.items.map(item => item.id)).toEqual(registered.map(item => item.id));
});

test("isolates each failed inspection and bounds model pagination", async () => {
  const env = await fixture({ failEnvironment: true, paginated: true }).view;
  const gpu = env.hosts.find(host => host.hostId === "gpu")!.drivers[0];
  expect(gpu).toMatchObject({ statusState: "offline", statusReason: "environment unavailable", modelsTruncated: true });
  expect(gpu.models).toHaveLength(50);
  const models = await fixture({ failModels: true }).view;
  expect(models.hosts.find(host => host.hostId === "gpu")!.drivers[0]).toMatchObject({ statusState: "online", models: [], modelsError: "models unavailable" });
  expect(models.hosts[0].drivers[0].models).toHaveLength(1);
  expect(await fixture({ noHosts: true }).view).toMatchObject({ items: [], hosts: [], remoteModule: { id: "remote-id" } });
});
