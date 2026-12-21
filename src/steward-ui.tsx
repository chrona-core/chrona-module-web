import { FileTypeIcon } from './controls';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, Copy, Ellipsis } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { MenuPortal } from "./overlay-container";
import { Toast } from "@base-ui/react/toast";
import { Button, Disclosure } from "./controls";
import { Sheet } from "./overlays";
import { useUnsavedChanges } from "./router";
import { CodeBlockActions, CodeBlockContent, CodeBlockLine, MessageScroller, Message, Composer, Workspace } from "./workspace";
import { useTranslation } from "./locale";

export function Badge({ children, variant = "neutral" }: { children: ReactNode; variant?: "neutral" | "accent" | "warning" | "info" | "success" | "danger" }) {
  return <span className="ui-badge" data-tone={variant}>{children}</span>;
}
export function Skeleton() { return <div className="ui-skeleton" aria-hidden="true" />; }
export function Alert({ children }: { children: ReactNode }) { return <div className="ui-alert" role="alert">{children}</div>; }
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) { return <div className="ui-empty"><strong>{title}</strong>{children}</div>; }
export function SettingsSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="ui-settings-section"><h2>{title}</h2>{description && <p className="muted">{description}</p>}{children}</section>;
}
export function DecisionCard({ source, meta, title, description, preview, actions, children }: { source?: ReactNode; meta?: ReactNode; title: ReactNode; description?: ReactNode; preview?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  const t = useTranslation();
  return <article className="decision-card">
    <div>
      <div className="decision-card-head">{source && <Badge variant="warning">{source}</Badge>}<h3>{title}</h3>{meta}</div>
      {description && <p>{description}</p>}
      {preview && <Disclosure title={t("详情")}>{preview}</Disclosure>}{children}
    </div>
    {actions && <div className="row decision-actions">{actions}</div>}
  </article>;
}
export function StatCard({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
  return <div className="ui-stat"><span>{label}</span><strong>{value}</strong>{children}</div>;
}
export const SplitWorkspace = Workspace;
export function CodeBlockCopyButton({ code }: { code: string }) {
  const t = useTranslation();
  const [status, setStatus] = useState<"已复制" | "复制失败">();
  const resetTimer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setStatus("已复制");
    } catch (error) {
      console.error(JSON.stringify({ component: "web", event: "copy_failed", error: String(error) }));
      setStatus("复制失败");
    }
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setStatus(undefined), 2000);
  }

  return <CodeBlockActions className="ui-code-actions" data-feedback={status ? "" : undefined}>
      <span role="status">{status && t(status)}</span>
      <Button type="button" size="icon-sm" aria-label={t("复制内容")} title={t("复制内容")} onClick={() => void copy()}>
        {status === "已复制" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      </Button>
  </CodeBlockActions>;
}
export function CodeBlock({ code, lineNumbers }: { code: string; lineNumbers?: boolean }) {
  return <div data-slot="code-block" className="ui-code">
    <CodeBlockCopyButton code={code} />
    <CodeBlockContent>{lineNumbers ? code.split("\n").map((line, index) => <CodeBlockLine key={index}><i aria-hidden="true">{index + 1}</i>{line}{"\n"}</CodeBlockLine>) : code}</CodeBlockContent>
  </div>;
}
export const useToast = Toast.useToastManager;
function Toasts() {
  const t = useTranslation();
  const { toasts } = useToast();
  return <Toast.Portal><Toast.Viewport className="ui-toast-viewport">{toasts.map(toast => <Toast.Root key={toast.id} toast={toast} className="ui-toast"><div><Toast.Title /><Toast.Description /></div><Toast.Close className="ui-toast-close" aria-label={t("关闭")}>×</Toast.Close></Toast.Root>)}</Toast.Viewport></Toast.Portal>;
}
export function ToastProvider({ children }: { children: ReactNode }) { return <Toast.Provider>{children}<Toasts /></Toast.Provider>; }
export function UserBubble({ author, time, actions, children }: { author: string; time?: string; actions?: ReactNode; children: ReactNode }) { return <Message author={author} time={time} actions={actions} tone="user">{children}</Message>; }
export function TraceList({ children, title }: { children: ReactNode; title: string }) { return <Disclosure className="ui-trace" title={title}>{children}</Disclosure>; }
export function AttachmentChip({ href, label }: { href: string; label: string }) { return <a href={href} className="ui-badge" download><FileTypeIcon name={label}/>{label}</a>; }
export const ConversationKit = { MessageScroller, MessageItem: Message, UserBubble, TraceList, QuestionnaireCard: DecisionCard, AttachmentChip, ComposerBox: Composer };

export type RowActionItem = {
  label: string;
  icon?: ReactNode;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
  disabled?: boolean;
};

export function RowActionMenu({ items, label }: { items: RowActionItem[]; label?: string }) {
  const t = useTranslation();
  if (!items.length) return null;
  return <Menu.Root>
    <Menu.Trigger className="ui-button" data-variant="ghost" data-size="icon-sm" aria-label={label ?? t("更多操作")}>
      <Ellipsis size={15} aria-hidden="true" />
    </Menu.Trigger>
    <MenuPortal>
      <Menu.Positioner align="end" sideOffset={4} className="ui-menu-position">
        <Menu.Popup className="shell-menu">
          {items.map((item, index) => item.href
            ? <Menu.LinkItem key={index} href={item.href} data-danger={item.danger ? "true" : undefined}>{item.icon}{item.label}</Menu.LinkItem>
            : <Menu.Item key={index} disabled={item.disabled} data-danger={item.danger ? "true" : undefined} onClick={() => item.onClick?.()}>{item.icon}{item.label}</Menu.Item>)}
        </Menu.Popup>
      </Menu.Positioner>
    </MenuPortal>
  </Menu.Root>;
}

export function ItemRow({ icon, title, subtitle, badge, meta, href, onClick, expanded, primaryAction, menuItems, menuLabel, children }: {
  icon?: ReactNode; title: ReactNode; subtitle?: ReactNode; badge?: ReactNode; meta?: ReactNode;
  href?: string; onClick?: () => void; expanded?: boolean; primaryAction?: ReactNode;
  menuItems?: RowActionItem[]; menuLabel?: string; children?: ReactNode;
}) {
  const body = <>
    {icon && <span className="ui-item-icon" aria-hidden="true">{icon}</span>}
    <span className="ui-item-text">
      <span className="ui-item-title-line">
        <span className="ui-item-title">{title}</span>
        {badge}
      </span>
      {subtitle && <span className="ui-item-subtitle">{subtitle}</span>}
    </span>
  </>;
  const main = href
    ? <a className="ui-item-main" href={href}>{body}</a>
    : onClick
      ? <Button variant="ghost" type="button" className="ui-item-main" aria-expanded={expanded} onClick={onClick}>{body}</Button>
      : <div className="ui-item-main">{body}</div>;
  return <div className="ui-item-row">
    {main}
    {(meta || primaryAction || menuItems?.length) ? <div className="ui-item-trailing">
      {meta && <span className="ui-item-meta">{meta}</span>}
      {primaryAction}
      {menuItems && menuItems.length > 0 && <RowActionMenu items={menuItems} label={menuLabel} />}
    </div> : null}
    {expanded && children ? <div className="ui-item-detail">{children}</div> : null}
  </div>;
}

export function BoundedList<T>({ items, limit = 5, getKey, renderItem, renderDrawerItem, emptyTitle, drawerTitle }: {
  items: T[]; limit?: number; getKey: (item: T, index: number) => string;
  renderItem: (item: T, state: { expanded: boolean; toggle: () => void }) => ReactNode;
  renderDrawerItem?: (item: T) => ReactNode; emptyTitle?: string; drawerTitle?: string;
}) {
  const t = useTranslation();
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  if (!items.length) return <div className="ui-bounded-footer"><span>{emptyTitle ?? t("没有。")}</span></div>;
  const visible = items.slice(0, limit);
  const hasMore = items.length > limit;
  return <>
    <ul className="ui-item-list">
      {visible.map((item, index) => {
        const key = getKey(item, index);
        const expanded = expandedKey === key;
        return <li key={key}>{renderItem(item, { expanded, toggle: () => setExpandedKey(expanded ? null : key) })}</li>;
      })}
    </ul>
    {hasMore && <div className="ui-bounded-footer">
      <span>{t("显示前 {{value1}} / {{value2}} 项", { value1: visible.length, value2: items.length })}</span>
      <Button type="button" size="xs" variant="ghost" onClick={() => setDrawerOpen(true)}>{t("查看全部（{{value1}}）", { value1: items.length })}</Button>
    </div>}
    {hasMore && <Sheet open={drawerOpen} title={drawerTitle ?? t("全部项目")} closeLabel={t("关闭")} onClose={() => setDrawerOpen(false)}>
      <div className="app-settings-overlay-body">
        <ul className="ui-item-list">
          {items.map((item, index) => {
            const key = getKey(item, index);
            const expanded = expandedKey === key;
            return <li key={key}>{renderDrawerItem ? renderDrawerItem(item) : renderItem(item, { expanded, toggle: () => setExpandedKey(expanded ? null : key) })}</li>;
          })}
        </ul>
      </div>
    </Sheet>}
  </>;
}

export function SettingRow({ label, htmlFor, description, children }: {
  label: ReactNode; htmlFor?: string; description?: ReactNode; children: ReactNode;
}) {
  return <div className="ui-setting-row">
    <div className="ui-setting-info">
      {htmlFor ? <label htmlFor={htmlFor} className="ui-setting-label">{label}</label> : <div className="ui-setting-label">{label}</div>}
      {description && <p className="ui-setting-desc">{description}</p>}
    </div>
    <div className="ui-setting-control">{children}</div>
  </div>;
}

export function StickyFormBar({ dirty, saving = false, error, message, onDiscard, saveLabel, discardLabel }: {
  dirty: boolean; saving?: boolean; error?: string; message?: string; onDiscard?: () => void; saveLabel?: string; discardLabel?: string;
}) {
  const t = useTranslation();
  if (!dirty && !saving && !error && !message) return null;
  return <div className="ui-sticky-form-bar" role={error ? "alert" : "status"}>
    <span className={error ? "error" : dirty ? undefined : "ok"}>
      {error || (saving ? t("正在保存……") : dirty ? t("有未保存的更改") : message)}
    </span>
    {(dirty || saving) && <div className="row">
      {onDiscard && <Button type="button" size="sm" variant="outline" disabled={saving} onClick={onDiscard}>{discardLabel ?? t("放弃更改")}</Button>}
      <Button type="submit" size="sm" variant="primary" loading={saving} disabled={saving}>{saveLabel ?? t("保存更改")}</Button>
    </div>}
  </div>;
}

export function SettingsForm({ dirty, saving = false, error, message, onSave, onDiscard, saveLabel, discardLabel, children }: {
  dirty: boolean; saving?: boolean; error?: string; message?: string;
  onSave: (event: FormEvent<HTMLFormElement>) => void; onDiscard?: () => void;
  saveLabel?: string; discardLabel?: string; children: ReactNode;
}) {
  useUnsavedChanges(dirty || saving);
  return <form className="ui-setting-list" onSubmit={event => { event.preventDefault(); onSave(event); }}>
    {children}
    <StickyFormBar dirty={dirty} saving={saving} error={error} message={message} onDiscard={onDiscard} saveLabel={saveLabel} discardLabel={discardLabel} />
  </form>;
}
