import { z } from "zod";

const key = z.string().min(1);
const values = z.record(key, z.unknown());
const banner = z.object({ tone: z.enum(["info", "warning", "danger", "success"]), text: z.string() });
const common = { key, label: z.string(), description: z.string().optional(), immutableOnEdit: z.boolean().optional() };
const secretScalar = z.object({ ...common, kind: z.literal("secret"), secretName: key, secretField: key, plain: z.boolean().optional(), configured: z.boolean(), placeholder: z.string().optional(), required: z.boolean().optional(), allowClear: z.boolean().optional(), clearField: key.optional() });
const condition = z.object({ field: key, equals: z.union([z.string(), z.boolean()]) });
const scalar = z.discriminatedUnion("kind", [
  z.object({ ...common, kind: z.literal("string"), placeholder: z.string().optional(), required: z.boolean().optional(), monospace: z.boolean().optional() }),
  z.object({ ...common, kind: z.literal("strings"), required: z.boolean().optional() }),
  z.object({ ...common, kind: z.literal("number"), placeholder: z.string().optional(), required: z.boolean().optional(), min: z.number().optional(), max: z.number().optional(), step: z.number().positive().optional() }),
  z.object({ ...common, kind: z.literal("boolean"), defaultValue: z.boolean().optional() }),
  z.object({ ...common, kind: z.literal("select"), options: z.array(z.object({ value: z.string(), label: z.string(), description: z.string().optional() })), allowCustom: z.boolean().optional(), required: z.boolean().optional(), placeholder: z.string().optional() }),
]);
const rowAction = z.object({ id: key, label: z.string() });
const collection = z.object({
  ...common, kind: z.literal("collection"), itemKey: key, itemTitleField: key, itemSubtitleField: key.optional(),
  addLabel: z.string().optional(), emptyText: z.string().optional(), fields: z.array(scalar),
  validate: z.boolean().optional(),
  secretBinding: z.object({ secretName: key, fieldFromItemKey: z.literal(true), inputLabel: z.string(), inputDescription: z.string().optional(), requiredOnCreate: z.boolean().optional(), when: condition.optional() }).optional(),
  oauthBinding: z.object({ secretName: key, provider: z.enum(["google", "microsoft"]), scopes: z.array(z.string().min(1)).min(1), accountFromItemKey: z.literal(true), authorizeLabel: z.string().optional(), when: condition.optional() }).optional(),
  rowAction: rowAction.optional(),
  rowActions: z.array(rowAction.extend({ confirm: z.string().optional() })).optional(),
});
const credentialField = z.object({ name: key, label: key, description: z.string().optional(), saved: z.boolean(), optional: z.boolean().optional(), plain: z.boolean().optional() });
export const settingsView = z.object({
  version: z.literal(1), banners: z.array(banner).optional(), values,
  managedCredentials: z.array(key).optional(),
  credentialFields: z.record(key, z.array(credentialField)).optional(),
  sections: z.array(z.object({ id: key, title: z.string(), description: z.string().optional(), banners: z.array(banner).optional(), validate: z.boolean().optional(), fields: z.array(z.union([scalar, secretScalar, collection])) })),
});
const write = z.object({ action: z.literal("write"), values }).strict();
const base = z.strictObject({ baseline: key, revision: key });
const upsert = z.object({ action: z.literal("upsert-item"), collection: key, item: values }).strict();
const remove = z.object({ action: z.literal("delete-item"), collection: key, itemKey: key }).strict();
export const settingsAction = z.discriminatedUnion("action", [
  write.extend({ base: base.optional() }), upsert.extend({ base: base.optional() }), remove.extend({ base: base.optional() }),
  z.object({ action: z.literal("validate"), base: base.optional(), input: z.discriminatedUnion("action", [write, upsert, remove]) }).strict(),
  z.object({ action: z.literal("item-action"), collection: key, itemKey: key, actionId: key }).strict(),
  z.object({ action: z.literal("test-connection") }).strict(),
]);
export const settingsActionResult = z.object({ ok: z.boolean(), message: z.string(), credentialField: key.optional(), settings: values.optional(), view: settingsView.optional() });
export type ScalarField = z.infer<typeof scalar>;
export type SecretScalar = z.infer<typeof secretScalar>;
export type CollectionField = z.infer<typeof collection>;
export type FieldOrigin = { kind: string; path: string; line?: number; expression?: string };
export type Origin = FieldOrigin & {
  kind: "literal" | "expression" | "inherited" | "default";
  rows?: Record<string, Record<string, FieldOrigin>>;
};
export type SettingsView = z.infer<typeof settingsView> & { origins?: Record<string, Origin> };
export type SettingsAction = z.infer<typeof settingsAction>;
export type ModuleSettings = { base?: z.infer<typeof base>; supported: boolean; credentials: { name: string; configured: boolean; accounts?: string }[]; view?: SettingsView };
