import { readItems, type CallOptions, type CallTarget } from "chrona";
import { z } from "zod";
import type { ModuleState } from "./pages";

import type { Capabilities, ProviderDashboardView, ProviderHostGroup, ProviderItem, ProviderModelItem } from "./provider-dashboard-types";
export type { ProviderDashboardView, ProviderDriverCard, ProviderHostGroup, ProviderModelItem } from "./provider-dashboard-types";
type Provider = ProviderItem & { capabilities: Capabilities; inspections?: { query: string; scope: string; version: number }[]; configuration?: { tool: string } };
type Call = (target: CallTarget, args?: Record<string, unknown>, options?: CallOptions) => Promise<unknown>;

const remoteHosts = z.array(z.object({ slug: z.string(), name: z.string(), endpoint: z.string(), enabled: z.boolean(), tokenConfigured: z.boolean() }));
const environment = z.object({ locality: z.enum(["local", "remote"]), hostId: z.string().min(1), hostName: z.string(), driver: z.string(), driverLabel: z.string(), platform: z.string(), defaultCwd: z.string(),
  directoryPolicy: z.object({ mode: z.enum(["restricted", "unrestricted"]), allowedRoots: z.array(z.string()) }) });
const modelsPage = z.object({ defaultModel: z.string().nullable(), nextCursor: z.string().min(1).nullable(), models: z.array(z.object({
  id: z.string(), label: z.string(), effort: z.object({ options: z.array(z.string()), default: z.string().nullable() }).nullable(),
})).max(100) });
const contract = z.object({ admission: z.object({ visibility: z.array(z.string()), readOnly: z.boolean().optional() }) });
const noCapabilities = { conversation: false, completion: false, resume: false, images: false };

async function bounded<T>(work: Promise<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("探测超时")), ms); })]);
  } finally { clearTimeout(timer); }
}
function reason(error: unknown) { return error instanceof z.ZodError ? "探测响应格式无效" : (error instanceof Error ? error.message : String(error)).slice(0, 300); }
function supports(provider: Provider, query: string) {
  return provider.inspections?.some(item => item.query === query && item.scope === "provider" && item.version === 1);
}
async function inspect(call: Call, providerId: string, query: string, args: Record<string, unknown> = {}, timeoutMs = 4500) {
  const result = await bounded(call("agent.inspect", { providerId, query, version: 1, args }, { timeoutMs }), timeoutMs);
  return z.object({ query: z.literal(query), version: z.literal(1), data: z.unknown() }).parse(result).data;
}
async function modelCatalog(call: Call, provider: Provider) {
  try {
    const models = new Map<string, ProviderModelItem>(), cursors = new Set<string>();
    const deadline = Date.now() + 10000;
    let cursor: string | null = null, defaultModel: string | null = null;
    for (let page = 0; page < 5; page++) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      const result = modelsPage.parse(await inspect(call, provider.id, "models", cursor ? { cursor } : {}, remaining));
      defaultModel ??= result.defaultModel;
      for (const model of result.models) models.set(model.id, model);
      cursor = result.nextCursor;
      if (!cursor || cursors.has(cursor) || models.size >= 500) break;
      cursors.add(cursor);
    }
    return { defaultModel, models: [...models.values()], ...(cursor ? { modelsTruncated: true } : {}) };
  } catch (error) { return { defaultModel: null, models: [], modelsError: reason(error) }; }
}
async function discover(call: Call, modules: ModuleState[], name: string, tool: string, ownerOnly = false, requireReadOnly = true) {
  const module = modules.find(row => row.name === name && row.status === "active" && row.activeHash);
  if (!module?.activeHash) return null;
  const target = { moduleId: module.id, tool };
  const exact = contract.safeParse(await bounded(call("modules.tools", { target }, { timeoutMs: 2500 }), 2500));
  if (!exact.success || (requireReadOnly && !exact.data.admission.readOnly) || !exact.data.admission.visibility.includes("owner") || (ownerOnly && exact.data.admission.visibility.length !== 1)) return null;
  return { link: { id: module.id, name: module.name }, target, pin: { moduleId: module.id, hash: module.activeHash } };
}

export async function providerModels(call: Call, id: string, hash: string) {
  const result = await bounded(call("agent.providers", { id }, { timeoutMs: 4500 }), 4500) as { items: Provider[] };
  const provider = result.items.find(item => item.id === id && item.hash === hash);
  if (!provider?.available || !supports(provider, "models")) throw new Error("执行节点或驱动当前不可用");
  return modelCatalog(call, provider);
}

export async function providerDashboard(call: Call, deferModels = false): Promise<ProviderDashboardView> {
  const list = (target: string, args: Record<string, unknown> = {}) => bounded(call(target as CallTarget, args, { timeoutMs: 4500 }), 4500);
  const [providers, modules] = await Promise.all([readItems<Provider>(list, "agent.providers"), readItems<ModuleState>(list, "modules.list")]);
  const [chat, remote] = await Promise.all([
    discover(call, modules, "chat", "settings", true, false).catch(() => null),
    discover(call, modules, "remote", "hosts", true).catch(() => null),
  ]);
  const optionalCall = (entry: NonNullable<typeof chat>, args: Record<string, unknown> = {}) => bounded(call(entry.target, args, { expectedTarget: entry.pin, timeoutMs: 5000 }), 5000);
  const configured = remote ? optionalCall(remote).then(value => remoteHosts.parse(value)).catch(() => null) : Promise.resolve(null);
  const preference = chat ? optionalCall(chat, { action: "read" }).then(value => {
    const raw = z.object({ values: z.object({ defaultProvider: z.string().nullable().optional() }) }).parse(value).values.defaultProvider;
    return raw ? raw : null;
  }).catch(() => null) : Promise.resolve(null);
  const probes = Promise.all(providers.map(async provider => {
    const [env, catalog] = await Promise.all([
      provider.available && supports(provider, "environment") ? inspect(call, provider.id, "environment").then(value => ({ data: environment.parse(value) })).catch(error => ({ error: reason(error) })) : undefined,
      provider.available && supports(provider, "models") ? deferModels ? { defaultModel: null, models: [], modelsPending: true } : modelCatalog(call, provider)
        : { defaultModel: null, models: [] },
    ]);
    return { provider, env, catalog };
  }));
  const [preferred, records, results] = await Promise.all([preference, configured, probes]);
  const hosts = new Map<string, ProviderHostGroup>();
  const items: ProviderItem[] = [];
  const group = (locality: ProviderHostGroup["locality"], hostId: string, hostName: string) => {
    const key = `${locality}:${hostId}`;
    const host = hosts.get(key) ?? { key, locality, hostId, hostName, drivers: [] };
    hosts.set(key, host);
    return host;
  };
  for (const { provider, env, catalog } of results) {
    const moduleName = modules.find(module => module.id === provider.moduleId)?.name ?? provider.name;
    const data = env && "data" in env ? env.data : undefined;
    const inspectError = env && "error" in env ? env.error : undefined;
    const remoteId = /^remote-(.+)-([a-z0-9]+)$/.exec(provider.id);
    const record = records?.find(host => data?.locality === "remote" && data.hostId === host.slug)
      ?? records?.find(host => remoteId?.[1] === host.slug.replaceAll("_", "-") || (moduleName === "remote" && provider.id === `remote-${host.slug.replaceAll("_", "-")}`));
    // The registry retains historical bindings. A successful host listing determines which Remote nodes still exist.
    if (records && provider.moduleId === remote?.link.id) {
      if (!record) continue;
      const legacyId = `remote-${record.slug.replaceAll("_", "-")}`;
      if (!provider.available && provider.id === legacyId && providers.some(entry => entry.moduleId === provider.moduleId && entry.id === `${legacyId}-pi`)) continue;
    }
    const { id, name, moduleId, hash, available: registeredAvailable } = provider;
    items.push({ id, name, moduleId, hash, available: registeredAvailable });
    const localPi = moduleName === "pi" || provider.id === "pi";
    const locality = data?.locality ?? (record || remoteId ? "remote" : "local");
    const hostId = record?.slug ?? data?.hostId ?? remoteId?.[1] ?? (localPi ? "local" : `module:${provider.moduleId}`);
    const host = group(locality, hostId, record?.name ?? (locality === "local" && hostId === "local" ? "本机" : data?.hostName ?? remoteId?.[1] ?? moduleName));
    if (data) Object.assign(host, { ...(locality === "local" ? { hostname: data.hostName } : {}), platform: data.platform, defaultCwd: data.defaultCwd, directoryPolicy: data.directoryPolicy });
    const driver = data?.driver ?? remoteId?.[2] ?? (localPi ? "pi" : provider.id);
    const available = provider.available && !inspectError;
    host.drivers.push({ id: provider.id, name: provider.name, moduleId: provider.moduleId, moduleName, registered: true, driver,
      driverLabel: data?.driverLabel ?? (driver === "pi" ? "Pi" : driver), available, statusState: available ? "online" : "offline",
      statusReason: inspectError ?? (available ? undefined : "执行节点或驱动当前不可用"), capabilities: provider.capabilities, ...catalog });
    if (locality === "remote" && remote?.link.id === provider.moduleId) host.manageModule = remote.link;
  }
  for (const record of records ?? []) {
    const host = group("remote", record.slug, record.name), module = remote!.link;
    Object.assign(host, { endpoint: record.endpoint, enabled: record.enabled, tokenConfigured: record.tokenConfigured, manageModule: module });
    if (!host.drivers.length) host.drivers.push({ id: `remote-${record.slug.replaceAll("_", "-")}-pi`, name: `${record.name} · Pi`, driver: "pi", driverLabel: "Pi",
      moduleId: module.id, moduleName: module.name, available: false, registered: false, statusState: "offline", statusReason: "驱动尚未注册", capabilities: noCapabilities, defaultModel: null, models: [] });
    for (const driver of host.drivers) {
      if (!record.enabled) Object.assign(driver, { statusState: "disabled", available: false, statusReason: "远端节点已停用" });
      else if (!record.tokenConfigured) Object.assign(driver, { statusState: "missing_credentials", available: false, statusReason: "请在远端主机设置中录入 Token" });
    }
  }
  return { preferred, chatModule: chat?.link ?? null, remoteModule: remote?.link ?? null,
    items,
    hosts: [...hosts.values()].sort((a, b) => Number(b.key === "local:local") - Number(a.key === "local:local") || a.hostName.localeCompare(b.hostName)) };
}
