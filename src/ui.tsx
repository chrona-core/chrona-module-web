import { Select as BaseSelect } from "@base-ui/react/select";
import { Combobox as BaseCombobox } from "@base-ui/react/combobox";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import { ComboboxPortal, MenuPortal, PopoverPortal, TooltipPortal, useOverlayContainer } from "./overlay-container";
import { ChevronDown, Check } from "lucide-react";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { Field as BaseField } from "@base-ui/react/field";
import { defaultComponents, defaultRehypePlugins, Streamdown } from "streamdown";
import { Children, cloneElement, createContext, isValidElement, useContext, useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { CodeBlock } from "./steward-ui";
import { useTranslation } from "./locale";
import { Button, ControlInput, FileTypeIcon, revealActiveTab } from "./controls";
import type { MarkdownTableInput } from "../extension-slots";

export {
  MessageGroup, MessageAvatar, MessageHeader, MessageContent, MessageFooter,
  BubbleGroup, BubbleContent, BubbleReactions, AttachmentGroup, AttachmentMedia,
  AttachmentContent, AttachmentTitle, AttachmentDescription, AttachmentActions,
  CodeBlockHeader, CodeBlockTitle, CodeBlockActions, CodeBlockFooter, Bubble,
  Attachment, AttachmentAction, AttachmentTrigger, CodeBlockContent, CodeBlockLine,
  Trace, TraceLine, TraceIcon, TraceTitle, TraceDescription, TraceCollapsible,
  TraceCollapsibleTrigger, TraceCollapsibleContent
} from "./workspace";
export { FileTypeIcon, InputGroup, InputGroupInput, InputGroupTextarea, InputGroupText, InputGroupAddon, InputGroupButton, Button, CheckControl, ContextMeter, Progress, Disclosure, Textarea } from "./controls";
export { Dialog, AlertDialog, Sheet, Sheet as Drawer } from "./overlays";
export { useSelectionMotion, Workspace, WorkspaceHeader, ViewTabs, Composer, Panel, ScrollList, ScrollArea, Message, CodeDiff, ActionOption } from "./workspace";
export { Time, CollapsedText } from "./display";
export { PageShell, PageHeader, FilterBar, PageGrid, SectionCard, SectionPanel, StatusBanner } from "./page-layout";
export { FilterablePicker, type FilterablePickerProps, type PickerGroup } from "./picker";
export const Combobox = { ...BaseCombobox, Portal: ComboboxPortal };
export { Switch } from "@base-ui/react/switch";
export { Checkbox } from "@base-ui/react/checkbox";
export { Questionnaire } from "@shadcn/react/questionnaire";
export { RadioGroup } from "@base-ui/react/radio-group";
export { Radio } from "@base-ui/react/radio";
export { ToggleGroup } from "@base-ui/react/toggle-group";
export { Toggle } from "@base-ui/react/toggle";
export { Separator } from "@base-ui/react/separator";
export const Popover = { ...BasePopover, Portal: PopoverPortal };
export const DropdownMenu = { ...BaseMenu, Portal: MenuPortal };
export const Tooltip = { ...BaseTooltip, Portal: TooltipPortal };
export { Collapsible } from "@base-ui/react/collapsible";
export { Fieldset as FieldGroup } from "@base-ui/react/fieldset";
export const Field = BaseField.Root, FieldLabel = BaseField.Label, FieldDescription = BaseField.Description, FieldError = BaseField.Error;

export function Card({ title, description, children }: { title?: string; description?: string; children?: ReactNode }) {
  return <section className="ui-card">{title && <h2>{title}</h2>}{description && <p className="muted">{description}</p>}{children}</section>;
}
export function Input({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return label ? <label className="ui-field">{label}<ControlInput {...props} /></label> : <ControlInput {...props} />;
}
export function Select({ label, options, value, defaultValue, onChange, name, disabled, required, className = "", icon, hideLabel = false }: {
  label: string; options: { value: string; label: string }[]; value?: string; defaultValue?: string;
  onChange?: (value: string) => void; name?: string; disabled?: boolean; required?: boolean; className?: string; icon?: ReactNode; hideLabel?: boolean;
}) {
  const container = useOverlayContainer();
  return <BaseSelect.Root items={options} value={value} defaultValue={defaultValue} onValueChange={next => { if (next !== null) onChange?.(next); }} name={name} disabled={disabled} required={required}>
    <div className={`ui-field ${className}`}>
      {!icon && !hideLabel && <BaseSelect.Label>{label}</BaseSelect.Label>}
      <BaseSelect.Trigger className="ui-control ui-select-trigger" aria-label={icon || hideLabel ? label : undefined}>
        {icon && <span className="ui-select-icon">{icon}</span>}<BaseSelect.Value className="ui-select-value" />
        <BaseSelect.Icon className="ui-select-arrow"><ChevronDown size={15} aria-hidden="true" /></BaseSelect.Icon>
      </BaseSelect.Trigger>
    </div>
    <BaseSelect.Portal container={container}><BaseSelect.Positioner className="ui-menu-position" sideOffset={5} align="end" alignItemWithTrigger={false}>
      <BaseSelect.Popup className="ui-select-popup"><BaseSelect.List>
        {options.map(option => <BaseSelect.Item key={option.value} value={option.value} className="ui-select-item" data-option={option.value}>
          <BaseSelect.ItemText>{option.label}</BaseSelect.ItemText>
          <BaseSelect.ItemIndicator><Check size={15} aria-hidden="true" /></BaseSelect.ItemIndicator>
        </BaseSelect.Item>)}
      </BaseSelect.List></BaseSelect.Popup>
    </BaseSelect.Positioner></BaseSelect.Portal>
  </BaseSelect.Root>;
}
export function Stack({ children, row = false, className = "" }: { children?: ReactNode; row?: boolean; className?: string }) {
  return <div className={`${row ? "row" : "ui-stack"}${className ? ` ${className}` : ""}`}>{children}</div>;
}
export function List({ children, empty }: { children?: ReactNode; empty?: string }) {
  const t = useTranslation();
  const items = Children.toArray(children);
  return items.length ? <ul className="plain">{items.map((item, index) => <li key={typeof item === "object" && "key" in item ? item.key ?? index : index}>{item}</li>)}</ul> : <p className="muted">{empty ?? t("没有。")}</p>;
}
export function Tabs({ items, value, onChange, label }: { items: { value: string; label: string }[]; value: string; onChange: (value: string) => void; label?: string }) {
  return <BaseTabs.Root value={value} onValueChange={next => onChange(String(next))}>
    <BaseTabs.List ref={list => revealActiveTab(list)} className="ui-tabs" aria-label={label}>{items.map(item => <BaseTabs.Tab key={item.value} value={item.value}>{item.label}</BaseTabs.Tab>)}</BaseTabs.List>
  </BaseTabs.Root>;
}
export function Table({ columns, rows, caption }: { columns: string[]; rows: ReactNode[][]; caption?: string }) {
  return <div className="ui-table"><table>{caption && <caption>{caption}</caption>}
    <thead><tr>{columns.map((column, index) => <th key={index} scope="col">{column}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, at) => <td key={at}>{cell}</td>)}</tr>)}</tbody>
  </table></div>;
}
export { Table as DataTable };
export function SplitPane({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  return <div className="ui-split"><div>{sidebar}</div><div>{children}</div></div>;
}
const markdownSanitizer = defaultRehypePlugins.sanitize;
if (!Array.isArray(markdownSanitizer)) throw new Error('Streamdown sanitizer configuration is missing');
const [sanitizeMarkdown, markdownSchema] = markdownSanitizer;
function filePlugins(images: boolean) {
const markdownWithFileLinks: NonNullable<React.ComponentProps<typeof Streamdown>['rehypePlugins']> = [
  () => tree => {
    // File URIs are callback targets. Keep them out of the browser's href.
    function visit(node: typeof tree.children[number]) {
      if (node.type !== 'element') return;
      const { href, src, alt } = node.properties;
      if (images && node.tagName === 'img' && typeof src === 'string' && src &&
          !/^(?:[a-z][a-z\d+.-]*:|[/\\]{2}|\/api\/)|[\p{Cc}\p{Cf}]/iu.test(src)) {
        // No browser URL until the owning application has resolved the file.
        node.tagName = 'span';
        node.properties = { dataImagePath: src, dataImageAlt: String(alt ?? '') };
        return;
      }
      if (node.tagName === 'a' && typeof href === 'string' && (/^file:\/\//i.test(href) || (images && !!href && !/^(?:[a-z][a-z\d+.-]*:|[\s#?\\/])|[\p{Cc}\p{Cf}]/iu.test(href)))) {
        node.properties.dataFileHref = href;
        node.properties.href = '#file-preview';
      }
      node.children.forEach(visit);
    }
    tree.children.forEach(visit);
  },
  [sanitizeMarkdown, { ...markdownSchema, attributes: { ...markdownSchema.attributes, a: [...markdownSchema.attributes.a, 'dataFileHref'], span: [...(markdownSchema.attributes.span ?? []), 'dataImagePath', 'dataImageAlt'] } }],
  defaultRehypePlugins.undoubleClobberPrefix,
  defaultRehypePlugins.harden,
];
return markdownWithFileLinks;
}
const markdownWithFileLinks = filePlugins(false);
const markdownWithImages = filePlugins(true);
type ImageRenderer = (path: string, alt: string) => ReactNode;
const markdownImageRenderer = createContext<ImageRenderer | undefined>(undefined);
function MarkdownSpan({node, children, ...props}: React.ComponentProps<'span'> & {node?: {properties: Record<string, unknown>}}) {
  const render = useContext(markdownImageRenderer);
  const path = node?.properties.dataImagePath;
  if (render && typeof path === 'string') return <>{render(path, String(node?.properties.dataImageAlt ?? ''))}</>;
  return <span {...props}>{children}</span>;
}

type MarkdownCodeRenderer = (language: string, source: string, fallback: ReactNode) => ReactNode;
type MarkdownTableRenderer = (input: MarkdownTableInput, fallback: ReactNode) => ReactNode;
const markdownCodeRenderer = createContext<MarkdownCodeRenderer | undefined>(undefined);
const markdownTableRenderer = createContext<MarkdownTableRenderer | undefined>(undefined);
const StreamdownTable = defaultComponents.table;
type MarkdownTableProps = React.ComponentProps<typeof StreamdownTable>;
type MarkdownElement = NonNullable<MarkdownTableProps["node"]>;

function tableElements(node: MarkdownElement | undefined, tag: string) {
  return node?.children.filter((child): child is MarkdownElement => child.type === "element" && child.tagName === tag) ?? [];
}
function cellText(node: MarkdownElement["children"][number]): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element") return "";
  if (node.tagName === "img") return String(node.properties.alt ?? "");
  if (node.tagName === "br") return "\n";
  return node.children.map(cellText).join("");
}
const markdownTablePreviewRows = 8;
const markdownTableFullRows = 12;

function MarkdownTablePreview(props: MarkdownTableProps) {
  const t = useTranslation();
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const rowCount = props.node ? tableElements(props.node, "tbody").reduce((count, body) => count + tableElements(body, "tr").length, 0) : 0;
  const collapsible = rowCount > markdownTableFullRows;
  let remaining = markdownTablePreviewRows;
  const children = expanded || !collapsible ? props.children : Children.map(props.children, child => {
    if (!isValidElement<{ children?: ReactNode }>(child) || child.type !== defaultComponents.tbody) return child;
    const rows = Children.toArray(child.props.children);
    const visible = rows.slice(0, remaining);
    remaining -= visible.length;
    return cloneElement(child, {}, visible);
  });
  return <div className="markdown-table-preview">
    <div id={id} className="markdown-table-scroll" tabIndex={0} role="region" aria-label={t("表格")}>
      <table data-streamdown="table" className={props.className}>{children}</table>
    </div>
    {collapsible && <Button variant="outline" size="sm" type="button"
      aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
      <ChevronDown size={16} aria-hidden="true" />
      {expanded ? t("收起表格") : t("展开剩余 {{rows}} 行", { rows: rowCount - markdownTablePreviewRows })}
    </Button>}
  </div>;
}

function MarkdownTable(props: MarkdownTableProps) {
  const renderTable = useContext(markdownTableRenderer);
  const fallback = <MarkdownTablePreview {...props} />;
  if (!renderTable || !props.node) return fallback;
  const head = tableElements(props.node, "thead")[0];
  const headers = tableElements(tableElements(head, "tr")[0], "th");
  if (!headers.length) return fallback;
  return renderTable({
    slot: "chat.markdown-table",
    headers: headers.map(cellText),
    rows: tableElements(props.node, "tbody").flatMap(body => tableElements(body, "tr").map(row => tableElements(row, "td").map(cellText))),
    alignments: headers.map(({ properties: { align } }) => align === "left" || align === "center" || align === "right" ? align : null),
  }, fallback);
}

function MarkdownPre({ children }: React.ComponentProps<"pre"> | (Record<string, unknown> & { children?: ReactNode })) {
  const renderCode = useContext(markdownCodeRenderer);
  const child = isValidElement<{ children?: ReactNode; className?: string }>(children) ? children : undefined;
  const code = child ? child.props.children : children;
  if (typeof code !== "string") return <pre>{children}</pre>;
  const fallback = <CodeBlock code={code} />;
  const language = child?.props.className?.match(/(?:^|\s)language-([^\s]+)/)?.[1]?.toLowerCase();
  return language && renderCode ? renderCode(language, code, fallback) : fallback;
}

export function Markdown({ content, onLinkClick, renderCode, renderTable, renderImage }: {
  renderImage?: ImageRenderer;
  content: string; onLinkClick?: (href: string, event: React.MouseEvent<HTMLAnchorElement>) => boolean | void;
  renderCode?: MarkdownCodeRenderer; renderTable?: MarkdownTableRenderer;
}) {
  return <markdownImageRenderer.Provider value={renderImage}><markdownCodeRenderer.Provider value={renderCode}><markdownTableRenderer.Provider value={renderTable}><Streamdown className="markdown" controls={false} linkSafety={{ enabled: false }} skipHtml rehypePlugins={renderImage ? markdownWithImages : onLinkClick ? markdownWithFileLinks : undefined} urlTransform={(url, key) => {
    if (key === "src") return url.startsWith("/api/web/") ? url : "";
    if (!onLinkClick) return /^https?:\/\/|^\/(?!\/)/.test(url) ? url : "";
    if (!url || /[\p{Cc}\p{Cf}]/u.test(url) || /^[\s\\]|^\/[/\\]/.test(url)) return "";
    if (/^(?:javascript|vbscript|data):/i.test(url)) return "";
    if (/^(?:https?:\/\/|mailto:|tel:)/i.test(url)) return url;
    if (/^[A-Za-z]:[/\\]/.test(url) || /^[^:?#]+:\d+(?::\d+|-\d+)?(?:#.*)?$/.test(url)) return url;
    return /^[a-z][a-z\d+.-]*:/i.test(url) ? "" : url;
  }} components={{ span: MarkdownSpan, pre: MarkdownPre, table: MarkdownTable, strong: ({ children }) => <strong>{children}</strong>, h1: ({ children }) => <h3>{children}</h3>, a: ({ children, href, node }) => {
    if (!href) return <span>{children}</span>;
    const fileHref = node?.properties.dataFileHref;
    const target = typeof fileHref === 'string' ? fileHref : href;
    const localOnly = onLinkClick && /^(?:file:|[A-Za-z]:[/\\]|(?!tel:|mailto:)[a-z][a-z\d+.-]*:\d)/i.test(target);
    return <a href={localOnly || fileHref ? "#file-preview" : href} onClick={onLinkClick ? event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (onLinkClick(target, event) === true || localOnly || fileHref) event.preventDefault();
    } : undefined}>{onLinkClick && (fileHref || localOnly) && <FileTypeIcon name={target.split(/[?#]/)[0]} />}{children}</a>;
  } }}>{content}</Streamdown></markdownTableRenderer.Provider></markdownCodeRenderer.Provider></markdownImageRenderer.Provider>;
}
