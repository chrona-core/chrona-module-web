import { useState } from "react";
import type { FormEvent } from "react";
import type { CollectionField, FieldOrigin, ModuleSettings, ScalarField, SecretScalar, SettingsAction, SettingsView } from "../../declarative-settings";
import { Button, CheckControl, Combobox, Input, InputGroup, InputGroupButton, InputGroupInput, Select, SectionPanel, StatusBanner } from "../ui";
import { Badge, ItemRow } from "../steward-ui";
import { Dialog, useConfirmation } from "../overlays";
import { useTranslation } from "../locale";
import { SettingSource } from "./setting-source";
import { WebRequestError, useModuleHost, emitModuleEvent } from "../module-host";
import { confirmDiscard, useUnsavedChanges } from "../router";
import { useAction } from "./action";
import { Credentials } from "./credentials";
import { QueryStatus, useQuery } from "./query";

type Values = Record<string, unknown>;
type Change = Extract<SettingsAction, { action: "write" | "upsert-item" | "delete-item" }>;
const matches = (when: { field: string; equals: unknown } | undefined, values: Values) => !when || values[when.field] === when.equals;

function StringList({ name, label, value, disabled, changed }: {
  name: string; label: string; value: unknown; disabled?: boolean; changed(value: string[]): void;
}) {
  const t = useTranslation();
  const [items, setItems] = useState<string[]>(() => Array.isArray(value) ? value : []);
  const update = (next: string[]) => { setItems(next); changed(next); };
  return <div className="ui-setting-control" role="group" aria-label={label}>
    {items.map((item, index) => <InputGroup key={index} style={{ minWidth: 0 }}>
      <InputGroupInput name={name} aria-label={`${label} ${index + 1}`} style={{ flex: 1 }} disabled={disabled} value={item}
        onChange={event => update(items.map((text, at) => at === index ? event.target.value : text))} />
      <InputGroupButton size="xs" aria-label={`${t("删除")} ${label} ${index + 1}`} disabled={disabled}
        onClick={() => update(items.filter((_, at) => at !== index))}>{t("删除")}</InputGroupButton>
    </InputGroup>)}
    {!items.length && <span className="muted">{t("暂无记录。")}</span>}
    <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => update([...items, ""])}>{t("添加")}</Button>
  </div>;
}

function Field({ field, value, editing, pending, changed, origin }: { origin?: FieldOrigin; changed(value: unknown): void; field: ScalarField; value: unknown; editing?: boolean; pending: boolean }) {
  const t = useTranslation();
  const input = { name: field.key, disabled: pending || (editing && field.immutableOnEdit) };
  const initial = typeof value === "string" || typeof value === "number" ? value : "";
  return <div className="ui-setting-row">
    <span className="ui-setting-info"><span className="ui-setting-label">{t(field.label)}</span>{field.description && <small className="ui-setting-desc">{t(field.description)}</small>}<SettingSource origin={origin} value={value} /></span>
    <div className="ui-setting-control">
      {field.kind === "strings" ? <StringList {...input} label={t(field.label)} value={value} changed={changed} /> :
        field.kind === "boolean" ? <CheckControl {...input} aria-label={t(field.label)} onCheckedChange={changed} defaultChecked={(value ?? field.defaultValue) === true} /> :
        field.kind === "select" && !field.allowCustom ? <Select {...input} hideLabel label={t(field.label)} defaultValue={String(initial)} required={field.required} onChange={changed}
          options={[{ value: "", label: field.placeholder ? t(field.placeholder) : "—" }, ...field.options.map(option => ({ value: option.value,
            label: option.description ? option.label + " · " + t(option.description) : option.label }))]} /> :
        field.kind === "select" ? <Combobox.Root items={field.options.map(option => option.value)} defaultInputValue={String(initial)} onInputValueChange={changed} disabled={input.disabled}>
          <Combobox.Input aria-label={t(field.label)} name={field.key} className="ui-control" required={field.required} placeholder={field.placeholder && t(field.placeholder)} />
          <Combobox.Portal><Combobox.Positioner className="ui-menu-position" sideOffset={4}>
            <Combobox.Popup className="ui-select-popup"><Combobox.List>{(key: string) => <Combobox.Item className="ui-select-item" key={key} value={key}>{field.options.find(option => option.value === key)?.label} · {key}</Combobox.Item>}</Combobox.List></Combobox.Popup>
          </Combobox.Positioner></Combobox.Portal>
        </Combobox.Root> : <Input {...input} aria-label={t(field.label)} defaultValue={initial} placeholder={field.placeholder && t(field.placeholder)} required={field.required} type={field.kind === "number" ? "number" : "text"}
          className={field.kind === "string" && field.monospace ? "mono" : ""}
          {...(field.kind === "number" ? { min: field.min, max: field.max, step: field.step ?? "any" } : {})} />}
    </div>
  </div>;
}

function formValues(fields: ScalarField[], form: HTMLFormElement, previous: Values = {}, editing = false) {
  const data = new FormData(form);
  return Object.fromEntries(fields.map(field => {
    if (editing && field.immutableOnEdit) return [field.key, previous[field.key]];
    if (field.kind === "strings") {
      const items = data.getAll(field.key);
      return [field.key, !items.length && field.required === false && previous[field.key] === undefined ? undefined : items];
    }
    const value = data.get(field.key);
    return [field.key, field.kind === "boolean" ? value !== null : field.kind === "number" ? value ? Number(value) : null : value];
  }));
}

export function useModuleSettings(id: string, enabled = true) {
  return useQuery<ModuleSettings>("module-settings", { id }, 0, enabled);
}

export function ModuleSettings({ fields }: { fields?: readonly string[] }) {
  const { moduleId, module } = useModuleHost();
  return <ModuleSettingsPanel id={moduleId} name={module} fields={fields} onSave={() => emitModuleEvent({ type: "module.event", moduleId, module, topic: "settings.saved", payload: null, at: new Date().toISOString() })} />;
}
export function ModuleSettingsPanel({ id, name, onSave, fields }: { id: string; name: string; onSave?: () => void; fields?: readonly string[] }) {
  const t = useTranslation();
  const query = useModuleSettings(id);
  const data = query.data;
  const bound = new Set(data?.view?.managedCredentials ?? data?.view?.sections.flatMap(section => section.fields.flatMap(field => field.kind === "collection" && field.secretBinding && !field.secretBinding.when ? [field.secretBinding.secretName] : [])));
  const view = fields && data?.view ? { ...data.view, sections: data.view.sections.map(section => ({ ...section, fields: section.fields.filter(field => fields.includes(field.key)) })).filter(section => section.fields.length) } : data?.view;
  const credentials = fields ? [] : data?.credentials.filter(secret => !bound.has(secret.name)) ?? [];
  return <>
    <QueryStatus query={query} />
    {data && view && <DeclarativeSettingsForm id={id} base={data.base} view={view} declared={data.credentials.map(secret => secret.name)} refresh={() => { query.retry(); onSave?.(); }} />}
    {credentials.length > 0 && <SectionPanel title={t("访问凭据")}>
      <Credentials props={{ permissions: { module: name, secrets: credentials.map(secret => ({ ...secret, fields: data?.view?.credentialFields?.[secret.name] ?? [] })), model: null, capabilities: [], grants: [], approvals: [] } }} />
    </SectionPanel>}
    {data && !data.supported && !credentials.length && <p className="muted">{t("此模块无可配置项。")}</p>}
  </>;
}

export function DeclarativeSettingsForm({ id, base, view, declared, refresh }: { id: string; base?: ModuleSettings["base"]; view: SettingsView; declared: string[]; refresh: () => void }) {
  const t = useTranslation();
  const action = useAction();
  const confirm = useConfirmation();
  const [message, setMessage] = useState("");
  const [editor, setEditor] = useState<{ field: CollectionField; item?: Values; origins?: Record<string, FieldOrigin> }>();
  const [editorValues, setEditorValues] = useState<Values>({});
  const [savedFields, setSavedFields] = useState<Record<string, boolean>>({});
  const [authorization, setAuthorization] = useState<{ url: string; redirectUri: string }>();
  const [dirtyEditor, setDirtyEditor] = useState(false);
  const [dirtySections, setDirtySections] = useState<Set<string>>(() => new Set());
  useUnsavedChanges(dirtySections.size > 0 || dirtyEditor || action.pending);
  const dirtySection = (id: string, dirty: boolean) => setDirtySections(previous => {
    const next = new Set(previous);
    if (dirty) next.add(id); else next.delete(id);
    return next;
  });
  const command = (input: SettingsAction) => action.call("module-settings-write", { id, input: base && (input.action === "write" || input.action === "upsert-item" || input.action === "delete-item" || input.action === "validate") ? { ...input, base } : input });
  const run = (work: () => Promise<void>) => void action.act(async () => { setMessage(""); await work(); refresh(); });
  const banners = (items: SettingsView["banners"]) => items?.map((banner, index) => <StatusBanner key={index} tone={banner.tone === "danger" || banner.tone === "warning" || banner.tone === "success" || banner.tone === "info" ? banner.tone : "neutral"} title={banner.text} />);
  const binding = (field: CollectionField) => field.secretBinding && declared.includes(field.secretBinding.secretName) ? field.secretBinding : undefined;
  const oauthBinding = (field: CollectionField) => field.oauthBinding && declared.includes(field.oauthBinding.secretName) ? field.oauthBinding : undefined;
  const oauthAccount = (item: Values, itemKey: string) => typeof item._oauthAccount === "string" ? item._oauthAccount : itemKey;
  const configured = (name: string, field: string, initial = false) => savedFields[`${name}/${field}`] ?? initial;
  const mark = (name: string, fields: string[], saved: boolean) => setSavedFields(previous => ({ ...previous, ...Object.fromEntries(fields.map(field => [`${name}/${field}`, saved])) }));
  const validate = async (input: Change) => {
    const result = await command({ action: "validate", input }) as { ok: boolean; message: string; credentialField?: string };
    if (!result.ok) throw new Error(result.message);
    return result;
  };
  const saveSecret = async (name: string, inputs: [string, HTMLInputElement][]) => {
    const value = Object.fromEntries(inputs.map(([field, input]) => [field, input.value]));
    await action.call("secret-save", { id: name, value });
    for (const [, input] of inputs) input.value = "";
    mark(name, Object.keys(value), true);
    setMessage(t("凭据已保存。"));
  };
  const removeSecret = async (name: string, field: string) => {
    try { await action.call("secret-remove", { id: name, field }); }
    catch (error) { if (!(error instanceof WebRequestError) || error.code !== "not_found") throw error; }
    mark(name, [field], false);
  };
  const openEditor = (field: CollectionField, item?: Values, origins?: Record<string, FieldOrigin>) => {
    setEditorValues(item ?? {});
    if (origins) field = { ...field, fields: field.fields.map(child => origins[child.key] ? { ...child, immutableOnEdit: true } : child) };
    setEditor({ field, item, origins });
  };
  const saveItem = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor) return;
    const { field, item } = editor;
    const changes = formValues(field.fields, event.currentTarget, item, !!item);
    const credential = binding(field);
    const input = event.currentTarget.querySelector<HTMLInputElement>('input[data-settings-credential]');
    const change = { action: "upsert-item", collection: field.key, item: changes } as const;
    run(async () => {
      if (input?.value && credential) {
        const itemKey = String(changes[field.itemKey]);
        const validation = base || field.validate ? await validate(change) : undefined;
        await saveSecret(credential.secretName, [[validation?.credentialField ?? itemKey, input]]);
        mark(credential.secretName, [itemKey], true);
      }
      await command(change);
      setMessage(t("已保存。"));
      setDirtyEditor(false);
      setEditor(undefined);
    });
  };
  const editorCredential = editor && binding(editor.field);
  return <div className="ui-stack">
    {banners(view.banners)}
    {view.sections.map(section => {
      const plain = section.fields.filter(field => field.kind !== "collection" && field.kind !== "secret");
      const secrets = section.fields.filter((field): field is SecretScalar => field.kind === "secret" && declared.includes(field.secretName));
      const scalar = section.fields.filter((field): field is ScalarField | SecretScalar => field.kind !== "collection" && (field.kind !== "secret" || declared.includes(field.secretName)));
      return <SectionPanel key={section.id} title={t(section.title)} subtitle={section.description && t(section.description)} flush={scalar.length > 0 && section.fields.length === scalar.length}>
        {banners(section.banners)}
        {scalar.length > 0 && <form method="post" aria-label={t(section.title)} className="declarative-settings-form" key={JSON.stringify(plain.map(field => view.values[field.key]))} onChange={() => dirtySection(section.id, true)} onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const change = { action: "write", values: formValues(plain.filter(field => !view.origins?.[field.key] || !field.immutableOnEdit), form, view.values, true) } as const;
          const inputs = Array.from(form.querySelectorAll<HTMLInputElement>("[data-settings-secret-name]"));
          run(async () => {
            const validation = section.validate && inputs.some(input => input.value) ? await validate(change) : undefined;
            const groups = new Map<string, [string, HTMLInputElement][]>();
            for (const [index, field] of secrets.entries()) {
              const input = inputs[index];
              const key = secrets.length === 1 ? validation?.credentialField ?? field.secretField : field.secretField;
              if (input?.value) groups.set(field.secretName, [...groups.get(field.secretName) ?? [], [key, input]]);
            }
            for (const [name, fields] of groups) await saveSecret(name, fields);
            if (plain.length) await command(change);
            dirtySection(section.id, false);
            setMessage(t("已保存。"));
          });
        }}>
          <div className="ui-setting-list">{scalar.map(field => {
            if (field.kind !== "secret") return <Field origin={view.origins?.[field.key]} changed={() => dirtySection(section.id, true)} key={field.key} field={field} value={view.values[field.key]} pending={action.pending} editing />;
            const saved = configured(field.secretName, field.secretField, field.configured);
            return <div className="ui-setting-row" key={field.key}>
              <label className="ui-setting-info" htmlFor={`${id}-${section.id}-${field.key}`}><span className="ui-setting-label">{t(field.label)}</span>{field.description && <small className="ui-setting-desc">{t(field.description)}</small>}</label>
              <span className="ui-setting-control"><Input id={`${id}-${section.id}-${field.key}`} type={field.plain ? "text" : "password"} autoComplete={field.plain ? "off" : "new-password"} spellCheck={false}
                data-settings-secret-name={field.secretName} data-settings-secret-field={field.secretField} required={!!field.required && !saved} disabled={action.pending}
                placeholder={saved ? t("已设置，留空不改") : field.placeholder && t(field.placeholder)} />
                {saved && field.allowClear && <Button type="button" size="xs" disabled={action.pending} onClick={() => run(async () => {
                  await removeSecret(field.secretName, field.clearField ?? field.secretField);
                  if (field.clearField) mark(field.secretName, [field.secretField], false);
                  if (section.validate && plain.length) await command({ action: "write", values: Object.fromEntries(plain.map(field => [field.key, view.values[field.key]])) });
                })}>{t("清除")}</Button>}</span>
            </div>;
          })}</div>
          {(secrets.length > 0 || plain.some(field => !field.immutableOnEdit)) && <div className="declarative-settings-footer"><Button type="submit" variant="primary" size="sm" disabled={action.pending}>{t("保存")}</Button></div>}
        </form>}
        {section.fields.filter(field => field.kind === "collection").map(field => {
          const items = Array.isArray(view.values[field.key]) ? view.values[field.key] as Values[] : [];
          return <div key={field.key} className="ui-stack">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <div><h3>{t(field.label)}</h3><SettingSource origin={view.origins?.[field.key]} value={items} />{field.description && <p className="muted">{t(field.description)}</p>}</div>
              <Button type="button" size="sm" disabled={action.pending || field.immutableOnEdit} onClick={() => openEditor(field)}>{t(field.addLabel ?? "添加")}</Button>
            </div>
            {items.length ? <ul className={`ui-item-list ui-bordered-list${field.rowActions?.length ? " declarative-settings-item-actions" : ""}`}>{items.map(item => {
              const itemKey = String(item[field.itemKey]);
              const origins = view.origins?.[field.key]?.rows?.[itemKey];
              const itemTitle = String(item[field.itemTitleField] ?? itemKey);
              const { rowAction } = field;
              const availableActions = item._actions;
              const rowActions = field.rowActions?.filter(({ id }) => availableActions === undefined || (Array.isArray(availableActions) && availableActions.includes(id)));
              const invoke = async (actionId: string) => await command({ action: "item-action", collection: field.key, actionId, itemKey }) as { ok: boolean; message: string };
              const oauth = oauthBinding(field);
              const status = item._status as { label?: string; detail?: string; tone?: string } | undefined;
              const badgeTone = status?.tone === "success" || status?.tone === "warning" || status?.tone === "danger" || status?.tone === "info" ? status.tone : "neutral";
              return <li key={itemKey}>
                <ItemRow
                  title={itemTitle}
                  subtitle={field.itemSubtitleField ? String(item[field.itemSubtitleField] ?? "") : undefined}
                  badge={status?.label ? <span title={status.detail}><Badge variant={badgeTone}>{t(status.label)}</Badge></span> : undefined}
                  primaryAction={<div className="row">
                    {oauth && matches(oauth.when, item) && <Button type="button" size="xs" variant="outline" disabled={action.pending || item._oauthReady === false} onClick={() => void action.act(async () => {
                      setAuthorization(await action.call("authorize", { id: oauth.secretName, value: { provider: oauth.provider, scopes: oauth.scopes.join(" "), account: oauthAccount(item, itemKey) } }) as { url: string; redirectUri: string });
                    })}>{t(oauth.authorizeLabel ?? "授权")}</Button>}
                    {oauth && matches(oauth.when, item) && item._oauthReady === false && <small className="muted">{t("请先保存 OAuth 客户端 ID。")}</small>}
                    {rowAction && <Button type="button" size="xs" variant="outline" disabled={action.pending} onClick={() => run(async () => {
                      setMessage((await invoke(rowAction.id)).message);
                    })}>{t(rowAction.label)}</Button>}
                    {rowActions?.map(rowAction => <Button key={rowAction.id} type="button" size="xs" variant="outline" disabled={action.pending} onClick={async () => {
                      if (rowAction.confirm && !await confirm({ title: t(rowAction.confirm), message: itemTitle })) return;
                      run(async () => {
                        const result = await invoke(rowAction.id);
                        if (!result.ok) throw new Error(result.message);
                        setMessage(result.message);
                      });
                    }}>{t(rowAction.label)}</Button>)}
                    <Button type="button" size="xs" variant="outline" disabled={action.pending || field.immutableOnEdit} onClick={() => openEditor(field, item, origins)}>{t("编辑")}</Button>
                    <Button type="button" size="xs" variant="ghost" disabled={action.pending || field.immutableOnEdit || !!origins && Object.keys(origins).length > 0} onClick={async () => {
                      if (!await confirm({ title: t("删除 {{value1}}？", { value1: itemKey }), danger: true })) return;
                      run(async () => {
                        const credential = binding(field);
                        const change = { action: "delete-item", collection: field.key, itemKey } as const;
                        if (field.validate) {
                          await validate(change);
                          if (credential) {
                            const secretField = typeof item._secretField === "string" ? item._secretField : itemKey;
                            await removeSecret(credential.secretName, secretField);
                            mark(credential.secretName, [itemKey], false);
                          }
                          if (oauth) {
                            const account = oauthAccount(item, itemKey);
                            for (const name of ["refreshToken", "oauthBinding", "scope"]) await removeSecret(oauth.secretName, `${name}_${account}`);
                          }
                        }
                        await command(change);
                        if (!field.validate && credential) await removeSecret(credential.secretName, itemKey);
                      });
                    }}>{t("删除")}</Button>
                  </div>}
                />
              </li>;
            })}</ul> : <p className="muted">{t(field.emptyText ?? "暂无记录。")}</p>}
          </div>;
        })}
      </SectionPanel>;
    })}
    {authorization && <p role="status"><a href={authorization.url} target="_blank" rel="noopener noreferrer">{t("打开授权页面")}</a> · {authorization.redirectUri}</p>}
    {action.error && <p role="alert" className="error">{action.error}</p>}
    {message && <p role="status" className="muted">{message}</p>}
    {editor && <Dialog open title={t(editor.field.label)} closeLabel={t("关闭")} onClose={() => {
      void (dirtyEditor ? confirmDiscard() : Promise.resolve(true)).then(proceed => {
        if (proceed) { setDirtyEditor(false); setEditor(undefined); }
      });
    }}>
      <form method="post" className="ui-stack" onChange={event => { setDirtyEditor(true); setEditorValues(formValues(editor.field.fields, event.currentTarget, editor.item, !!editor.item)); }} onSubmit={saveItem}>
        <div className="ui-setting-list">{editor.field.fields.map(field => <Field origin={editor.origins?.[field.key]} changed={value => { setDirtyEditor(true); setEditorValues(previous => ({ ...previous, [field.key]: value })); }} key={field.key} field={field} value={editor.item?.[field.key]} editing={!!editor.item} pending={action.pending} />)}
        {editorCredential && matches(editorCredential.when, editorValues) && <label className="ui-setting-row">
          <span className="ui-setting-info"><span className="ui-setting-label">{t(editorCredential.inputLabel)}</span>{editorCredential.inputDescription && <small className="ui-setting-desc">{t(editorCredential.inputDescription)}</small>}</span>
          <span className="ui-setting-control"><Input type="password" data-settings-credential disabled={action.pending}
            placeholder={configured(editorCredential.secretName, String(editorValues[editor.field.itemKey]), !!(editor.item?._secretConfigured ?? (editor.item && !editorCredential.when))) ? t("已设置，留空不改") : undefined}
            autoComplete="new-password" required={!!editorCredential.requiredOnCreate && !configured(editorCredential.secretName, String(editorValues[editor.field.itemKey]), !!(editor.item?._secretConfigured ?? (editor.item && !editorCredential.when)))} /></span>
        </label>}</div>
        <div className="row ui-dialog-actions"><Button type="submit" variant="primary" disabled={action.pending}>{t("保存")}</Button></div>
        {message && <p role="status">{message}</p>}
        {action.error && <p role="alert" className="error">{action.error}</p>}
      </form>
    </Dialog>}
  </div>;
}
