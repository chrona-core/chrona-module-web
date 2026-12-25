import { readItems } from "chrona";
import type { SettingsView, ScalarField, CollectionField } from "./declarative-settings";

type Args = Record<string, unknown>;
type Call = (target: string, args?: Args, options?: { key: string }) => Promise<unknown>;
export type DeclaredSettings = {
  base: { baseline: string; revision: string }; managed: boolean; values: Args; hash: string;
  explicit?: Args; accounts?: Record<string, string>;
  origins?: SettingsView["origins"]; settingsTool?: boolean;
  schema: Record<string, Spec & { description: string; apply: string; itemKey?: string; fields?: Record<string, Spec> }>;
};
type Spec = { type: "string" | "strings" | "boolean" | "number" | "collection"; choices?: string[]; min?: number; max?: number; optional?: boolean };
type Shape = { type?: string; enum?: string[]; minimum?: number; maximum?: number; items?: Shape;
  oneOf?: Shape[]; anyOf?: Shape[]; properties?: Record<string, Shape>; required?: string[] };
function fieldSpec(shape: Shape): Spec {
  const type = shape.type === "array" ? "strings" : shape.type === "integer" ? "number" : shape.type;
  if (type !== "strings" && type !== "boolean" && type !== "number" && type !== "string") throw new Error("Unsupported setting control");
  return { type, choices: shape.enum, min: shape.minimum, max: shape.maximum };
}
// Only presentation is projected. Publication validates the original schema.
export function settingsControls(config: DeclaredSettings) {
  for (const spec of Object.values(config.schema)) {
    if (!("schema" in spec)) continue;
    const shape = spec.schema as Shape;
    if (!spec.itemKey) { Object.assign(spec, fieldSpec(shape)); continue; }
    const item = shape.items!;
    const variants = item.oneOf ?? item.anyOf ?? [item];
    const fields: Record<string, Spec> = {};
    for (const variant of variants) for (const [name, field] of Object.entries(variant.properties ?? {})) {
      fields[name] = { ...fieldSpec(field), optional: variants.some(v => !v.required?.includes(name)) };
    }
    Object.assign(spec, { type: "collection", fields });
  }
}
export const online = (config: DeclaredSettings, key: string) => config.managed && ["immediate", "next-task", "reload"].includes(config.schema[key]?.apply ?? "");
export const derived = (config: DeclaredSettings, key: string) => ["expression", "inherited"].includes(config.origins?.[key]?.kind ?? "");
function control(key: string, label: string, spec: Spec): ScalarField {
  if (spec.type === "strings") return { key, label, kind: "strings" };
  if (spec.choices) return { key, label, kind: "select", options: spec.choices.map(value => ({ value, label: value })) };
  if (spec.type === "number") return { key, label, kind: spec.type, min: spec.min, max: spec.max };
  return { key, label, kind: spec.type === "boolean" ? "boolean" : "string" };
}
export function declaredView(config: DeclaredSettings, view?: SettingsView): SettingsView {
  const sections = view?.sections ?? [];
  const fields = new Map(sections.flatMap(section => section.fields.map(field => [field.key, field] as const)));
  const effective = { ...view?.values, ...config.values };
  const extra: (ScalarField | CollectionField)[] = [];
  const missingTool = !!config.settingsTool && !view;
  for (const [key, spec] of Object.entries(config.schema)) {
    const existing = fields.get(key);
    const locked = missingTool || !online(config, key) || derived(config, key);
    if (spec.type === "collection") {
      // The application decorates configured rows with credential state and live actions.
      if (existing?.kind === "collection" && view) {
        for (const binding of [existing.secretBinding, existing.oauthBinding]) {
          const collection = binding && config.accounts?.[binding.secretName];
          if (collection && collection !== key) throw new Error("Credential binding does not match the declared collection");
        }
        const lists = existing.fields.filter(field => spec.fields?.[field.key]?.type === "strings");
        const rows = view.values[key] as Args[];
        if (lists.length) {
          // The tool may format a list as comma-separated text. Only the declared values retain item boundaries.
          const byId = new Map((config.values[key] as Args[]).map(row => [row[existing.itemKey], row]));
          for (const field of lists) {
            if (field.kind === "string") Object.assign(field, { kind: "strings", description: undefined, required: !spec.fields?.[field.key]?.optional });
          }
          for (const row of rows) {
            const configured = byId.get(row[existing.itemKey]);
            for (const field of lists) row[field.key] = configured?.[field.key];
          }
        }
        effective[key] = rows;
        if (locked) existing.immutableOnEdit = true;
      } else if (!existing && spec.itemKey && spec.fields) {
        extra.push({ kind: "collection", key, label: spec.description, itemKey: spec.itemKey, itemTitleField: spec.itemKey,
          immutableOnEdit: locked, fields: Object.entries(spec.fields).map(([name, rule]) => ({ ...control(name, name, rule), required: !rule.optional, immutableOnEdit: name === spec.itemKey })) });
      }
      continue;
    }
    const label = spec.description;
    const field: ScalarField = existing && existing.kind !== "secret" && existing.kind !== "collection" ? existing :
      control(key, label, spec);
    if (!existing) extra.push(field);
    else if (spec.type === "strings" && field.kind === "string") Object.assign(field, { kind: "strings", description: spec.description });
    if (locked) field.immutableOnEdit = true;
    if (!online(config, key)) {
      field.description = config.managed ? "请修改配置源码，停服后切换代际。" : "由自定义配置源码管理。";
    }
  }
  if (extra.length) sections.push({ id: "generation", title: "应用设置", fields: extra });
  return { version: 1, ...view, sections, values: effective, ...(config.origins && { origins: config.origins }) };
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
