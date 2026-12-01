import { z } from "zod";

const key = z.string().min(1);
const values = z.record(key, z.unknown());
const banner = z.object({ tone: z.enum(["info", "warning", "danger", "success"]), text: z.string() });
const common = { key, label: z.string(), description: z.string().optional(), immutableOnEdit: z.boolean().optional() };
const scalar = z.discriminatedUnion("kind", [
  z.object({ ...common, kind: z.literal("string"), placeholder: z.string().optional(), required: z.boolean().optional(), monospace: z.boolean().optional() }),
  z.object({ ...common, kind: z.literal("number"), placeholder: z.string().optional(), required: z.boolean().optional(), min: z.number().optional(), max: z.number().optional(), step: z.number().positive().optional() }),
  z.object({ ...common, kind: z.literal("boolean") }),
  z.object({ ...common, kind: z.literal("select"), options: z.array(z.object({ value: z.string(), label: z.string(), description: z.string().optional() })), allowCustom: z.boolean().optional(), placeholder: z.string().optional() }),
]);
const collection = z.object({
  ...common, kind: z.literal("collection"), itemKey: key, itemTitleField: key, itemSubtitleField: key.optional(),
  addLabel: z.string().optional(), emptyText: z.string().optional(), fields: z.array(scalar),
  secretBinding: z.object({ secretName: key, fieldFromItemKey: z.literal(true), inputLabel: z.string(), inputDescription: z.string().optional(), requiredOnCreate: z.boolean().optional() }).optional(),
  rowAction: z.object({ id: key, label: z.string() }).optional(),
});
export const settingsView = z.object({
  version: z.literal(1), banners: z.array(banner).optional(), values,
  sections: z.array(z.object({ id: key, title: z.string(), description: z.string().optional(), banners: z.array(banner).optional(), fields: z.array(z.union([scalar, collection])) })),
});
export const settingsAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("write"), values }).strict(),
  z.object({ action: z.literal("upsert-item"), collection: key, item: values }).strict(),
  z.object({ action: z.literal("delete-item"), collection: key, itemKey: key }).strict(),
  z.object({ action: z.literal("item-action"), collection: key, itemKey: key, actionId: key }).strict(),
]);
export const settingsActionResult = z.object({ ok: z.boolean(), message: z.string(), view: settingsView.optional() });
export type ScalarField = z.infer<typeof scalar>;
export type CollectionField = z.infer<typeof collection>;
export type SettingsView = z.infer<typeof settingsView>;
export type SettingsAction = z.infer<typeof settingsAction>;
export type ModuleSettings = { supported: boolean; credentials: { name: string; configured: boolean }[]; view?: SettingsView };
