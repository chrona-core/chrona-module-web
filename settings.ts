import { readItems } from "chrona";
import type { SettingsView, ScalarField } from "./declarative-settings";

type Args = Record<string, unknown>;
type Call = (target: string, args?: Args, options?: { key: string }) => Promise<unknown>;
export type DeclaredSettings = {
  base: { baseline: string; revision: string }; managed: boolean; values: Args; hash: string;
  schema: Record<string, { type: "string" | "boolean" | "number" | "collection"; description: string; apply: string; choices?: string[]; min?: number; max?: number }>;
};
export function declaredView(config: DeclaredSettings, view?: SettingsView): SettingsView {
  const sections = view?.sections ?? [];
  const fields = new Map(sections.flatMap(section => section.fields.map(field => [field.key, field] as const)));
  const effective = { ...view?.values, ...config.values };
  const extra: ScalarField[] = [];
  for (const [key, spec] of Object.entries(config.schema)) {
    const existing = fields.get(key);
    if (spec.type === "collection") {
      // The application decorates configured rows with credential state and live actions.
      if (existing?.kind === "collection" && view) effective[key] = view.values[key];
      continue;
    }
    const label = spec.description;
    const field: ScalarField = existing && existing.kind !== "secret" && existing.kind !== "collection" ? existing :
      spec.choices ? { key, label, kind: "select", options: spec.choices.map(value => ({ value, label: value })) } :
      spec.type === "number" ? { key, label, kind: spec.type, min: spec.min, max: spec.max } : { key, label, kind: spec.type };
    if (!existing) extra.push(field);
    if (!config.managed || !["immediate", "next-task", "reload"].includes(spec.apply)) {
      field.immutableOnEdit = true;
      field.description = config.managed ? "请修改配置源码，停服后切换代际。" : "由自定义配置源码管理。";
    }
  }
  if (extra.length) sections.push({ id: "generation", title: "应用设置", fields: extra });
  return { version: 1, ...view, sections, values: effective };
}
const invalid = () => Object.assign(new Error("设置参数无效"), { code: "invalid" });
const object = (value: unknown): value is Args => !!value && typeof value === "object" && !Array.isArray(value);
const wakePatch = (value: unknown) => object(value) && Object.keys(value).length === 1 &&
  typeof value.minIntervalMs === "number" && Number.isInteger(value.minIntervalMs) &&
  value.minIntervalMs >= 1000 && value.minIntervalMs <= 86_400_000;
const hardCaps = new Set(["maxCallsPerEvent", "maxOutputTokens", "dailyCalls", "eventTimeoutMs", "moduleDailyCalls"]);

/** Global Settings reads and writes kernel governance only. Applications own their pages and saves. */
export async function settingsView(call: Call) {
  const kernel = await call("settings.get") as Args;
  const usage = { items: await readItems(call, "activity.usage", { limit: 100 }) };
  return { settings: { timezone: kernel.timezone, runTimeoutMinutes: kernel.runTimeoutMinutes, moduleModel: kernel.moduleModel, wake: kernel.wake, modelUsage: usage.items } };
}
export async function publishSettings(call: Call, generation: Args) {
  const preview = await call("modules.compatibility", { generation }) as { generation: { planId: string; revision: string } };
  if (preview.generation.revision !== generation.revision) {
    await call("modules.switch", { generation, planId: preview.generation.planId }, { key: crypto.randomUUID() });
  }
}
export async function updateSettings(call: Call, input: unknown) {
  if (!object(input)) throw invalid();
  if (!Object.keys(input).length) return settingsView(call);
  const { baseline, revision, settings: body } = input;
  if (typeof baseline !== "string" || typeof revision !== "string" || Object.keys(input).length !== 3) throw invalid();
  if (!object(body) || Object.entries(body).some(([key, value]) => key === "timezone" ? typeof value !== "string"
    : key === "runTimeoutMinutes" ? value !== null && (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 525600)
    : key === "wake" ? !wakePatch(value)
    : key === "moduleModel" ? value !== null && (!object(value) || Object.keys(value).some(field => !hardCaps.has(field))) : true)) throw invalid();
  if (Object.keys(body).length) await publishSettings(call, { baseline, revision, kernel: body });
  return settingsView(call);
}
