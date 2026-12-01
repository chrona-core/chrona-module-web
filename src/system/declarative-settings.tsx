import { useState } from "react";
import type { FormEvent } from "react";
import type { CollectionField, ModuleSettings, ScalarField, SettingsAction, SettingsView } from "../../declarative-settings";
import { Button, SectionPanel } from "../ui";
import { Dialog, useConfirmation } from "../overlays";
import { useTranslation } from "../locale";
import { WebRequestError } from "../module-host";
import { confirmDiscard, useUnsavedChanges } from "../router";
import { useAction } from "./action";
import { Credentials } from "./credentials";
import { QueryStatus, useQuery } from "./query";

type Values = Record<string, unknown>;

function Field({ field, value, editing }: { field: ScalarField; value: unknown; editing?: boolean }) {
  const t = useTranslation();
  const input = { name: field.key, disabled: editing && field.immutableOnEdit };
  const initial = typeof value === "string" || typeof value === "number" ? value : "";
  return <label className="ui-setting-row">
    <span>{t(field.label)}{field.description && <small className="muted">{t(field.description)}</small>}</span>
    {field.kind === "boolean" ? <input {...input} type="checkbox" defaultChecked={value === true} /> :
      field.kind === "select" && !field.allowCustom ? <select {...input} defaultValue={initial}>
        <option value="">{field.placeholder ? t(field.placeholder) : "—"}</option>
        {field.options.map(option => <option key={option.value} value={option.value} title={option.description && t(option.description)}>{option.label}{option.description && ` · ${t(option.description)}`}</option>)}
      </select> : field.kind === "select" ? <>
        <input {...input} defaultValue={initial} placeholder={field.placeholder} list={`settings-${field.key}`} />
        <datalist id={`settings-${field.key}`}>{field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</datalist>
      </> : <input {...input} defaultValue={initial} placeholder={field.placeholder} required={field.required} type={field.kind === "number" ? "number" : "text"}
        {...(field.kind === "number" ? { min: field.min, max: field.max, step: field.step ?? "any" } : { className: field.monospace ? "mono" : undefined })} />}
  </label>;
}

function formValues(fields: ScalarField[], form: HTMLFormElement, previous: Values = {}, editing = false) {
  const data = new FormData(form);
  return Object.fromEntries(fields.map(field => {
    const value = data.get(field.key);
    return [field.key, editing && field.immutableOnEdit ? previous[field.key] : field.kind === "boolean" ? value !== null : field.kind === "number" ? value ? Number(value) : null : value];
  }));
}

export function useModuleSettings(id: string, enabled = true) {
  return useQuery<ModuleSettings>("module-settings", { id }, 0, enabled);
}

export function ModuleSettingsPanel({ id, name, onSave }: { id: string; name: string; onSave?: () => void }) {
  const t = useTranslation();
  const query = useModuleSettings(id);
  const data = query.data;
  const bound = new Set(data?.view?.sections.flatMap(section => section.fields.flatMap(field => field.kind === "collection" && field.secretBinding ? [field.secretBinding.secretName] : [])));
  const credentials = data?.credentials.filter(secret => !bound.has(secret.name)) ?? [];
  return <>
    <QueryStatus query={query} />
    {data?.view && <DeclarativeSettingsForm id={id} view={data.view} declared={data.credentials.map(secret => secret.name)} refresh={() => { query.retry(); onSave?.(); }} />}
    {credentials.length > 0 && <SectionPanel title={t("访问凭据")}>
      <Credentials props={{ permissions: { module: name, secrets: credentials.map(secret => ({ ...secret, fields: [] })), model: null, capabilities: [], grants: [], approvals: [] } }} />
    </SectionPanel>}
    {data && !data.supported && !credentials.length && <p className="muted">{t("此模块无可配置项。")}</p>}
  </>;
}

export function DeclarativeSettingsForm({ id, view, declared, refresh }: { id: string; view: SettingsView; declared: string[]; refresh: () => void }) {
  const t = useTranslation();
  const action = useAction();
  const confirm = useConfirmation();
  const [message, setMessage] = useState("");
  const [editor, setEditor] = useState<{ field: CollectionField; item?: Values }>();
  const [dirtyEditor, setDirtyEditor] = useState(false);
  const [dirtySections, setDirtySections] = useState<Set<string>>(() => new Set());
  useUnsavedChanges(dirtySections.size > 0 || dirtyEditor || action.pending);
  const dirtySection = (id: string, dirty: boolean) => setDirtySections(previous => {
    const next = new Set(previous);
    if (dirty) next.add(id); else next.delete(id);
    return next;
  });
  const command = (input: SettingsAction) => action.call("module-settings-write", { id, input });
  const run = (work: () => Promise<void>) => void action.act(async () => { setMessage(""); await work(); refresh(); });
  const banners = (items: SettingsView["banners"]) => items?.map((banner, index) => <p key={index} data-tone={banner.tone} role={banner.tone === "danger" ? "alert" : "status"}>{banner.text}</p>);
  const binding = (field: CollectionField) => field.secretBinding && declared.includes(field.secretBinding.secretName) ? field.secretBinding : undefined;
  const saveItem = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor) return;
    const { field, item } = editor;
    const changes = formValues(field.fields, event.currentTarget, item, !!item);
    const credential = binding(field);
    const input = event.currentTarget.querySelector<HTMLInputElement>('input[data-settings-credential]');
    const secret = input?.value;
    if (input) input.value = "";
    run(async () => {
      if (secret && credential) await action.call("secret-save", { id: credential.secretName, value: { [String(changes[field.itemKey])]: secret } });
      await command({ action: "upsert-item", collection: field.key, item: changes });
      setDirtyEditor(false);
      setEditor(undefined);
    });
  };
  return <>
    {banners(view.banners)}
    {view.sections.map(section => {
      const scalar = section.fields.filter(field => field.kind !== "collection");
      return <SectionPanel key={section.id} title={t(section.title)} subtitle={section.description && t(section.description)}>
        {banners(section.banners)}
        {scalar.length > 0 && <form key={JSON.stringify(scalar.map(field => view.values[field.key]))} onChange={() => dirtySection(section.id, true)} onSubmit={event => {
          event.preventDefault();
          const values = formValues(scalar, event.currentTarget);
          run(async () => { await command({ action: "write", values }); dirtySection(section.id, false); setMessage(t("已保存。")); });
        }}>
          {scalar.map(field => <Field key={field.key} field={field} value={view.values[field.key]} />)}
          <Button type="submit" disabled={action.pending}>{t("保存")}</Button>
        </form>}
        {section.fields.filter(field => field.kind === "collection").map(field => {
          const items = Array.isArray(view.values[field.key]) ? view.values[field.key] as Values[] : [];
          return <div key={field.key}>
            <h3>{field.label}</h3>{field.description && <p className="muted">{field.description}</p>}
            {items.length ? <ul>{items.map(item => {
              const itemKey = String(item[field.itemKey]);
              const status = item._status as { label?: string; detail?: string; tone?: string } | undefined;
              return <li key={itemKey}>
                <strong>{String(item[field.itemTitleField] ?? itemKey)}</strong>
                {field.itemSubtitleField && <p className="muted">{String(item[field.itemSubtitleField] ?? "")}</p>}
                {status?.label && <span data-tone={status.tone} title={status.detail}>{status.label}</span>}
                <Button type="button" size="sm" disabled={action.pending} onClick={() => setEditor({ field, item })}>{t("编辑")}</Button>
                {field.rowAction && <Button type="button" size="sm" disabled={action.pending} onClick={() => run(async () => {
                  const result = await command({ action: "item-action", collection: field.key, actionId: field.rowAction!.id, itemKey }) as { message: string };
                  setMessage(result.message);
                })}>{field.rowAction.label}</Button>}
                <Button type="button" size="sm" disabled={action.pending} onClick={async () => {
                  if (!await confirm({ title: t("删除 {{value1}}？", { value1: itemKey }), danger: true })) return;
                  run(async () => {
                    const credential = binding(field);
                    await command({ action: "delete-item", collection: field.key, itemKey });
                    if (credential) await action.call("secret-remove", { id: credential.secretName, field: itemKey }).catch((error: unknown) => {
                      if (!(error instanceof WebRequestError) || error.code !== "not_found") throw error;
                    });
                  });
                }}>{t("删除")}</Button>
              </li>;
            })}</ul> : <p className="muted">{field.emptyText ?? t("暂无记录。")}</p>}
            <Button type="button" size="sm" disabled={action.pending} onClick={() => setEditor({ field })}>{field.addLabel ?? t("添加")}</Button>
          </div>;
        })}
      </SectionPanel>;
    })}
    {action.error && <p role="alert">{action.error}</p>}
    {message && <p role="status">{message}</p>}
    {editor && <Dialog open title={editor.field.label} closeLabel={t("关闭")} onClose={() => {
      void (dirtyEditor ? confirmDiscard() : Promise.resolve(true)).then(proceed => {
        if (proceed) { setDirtyEditor(false); setEditor(undefined); }
      });
    }}>
      <form onChange={() => setDirtyEditor(true)} onSubmit={saveItem}>
        {editor.field.fields.map(field => <Field key={field.key} field={field} value={editor.item?.[field.key]} editing={!!editor.item} />)}
        {binding(editor.field) && <label>{binding(editor.field)!.inputLabel}<input type="password" data-settings-credential autoComplete="new-password" required={!editor.item && binding(editor.field)!.requiredOnCreate} /><small>{binding(editor.field)!.inputDescription}</small></label>}
        <Button type="submit" disabled={action.pending}>{t("保存")}</Button>
        {action.error && <p role="alert">{action.error}</p>}
      </form>
    </Dialog>}
  </>;
}
