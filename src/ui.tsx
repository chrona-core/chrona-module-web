import { Select as BaseSelect } from "@base-ui/react/select";
import { ChevronDown, Check } from "lucide-react";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { Field as BaseField } from "@base-ui/react/field";
import { Streamdown } from "streamdown";
import { Children, isValidElement, type InputHTMLAttributes, type ReactNode } from "react";
import { CodeBlock } from "./steward-ui";
import { useTranslation } from "./locale";
import { ControlInput } from "./controls";

export { Button, Disclosure, Textarea } from "./controls";
export { Dialog, AlertDialog, Sheet, Sheet as Drawer } from "./overlays";
export { Workspace, WorkspaceHeader, ViewTabs, Composer, Panel, ScrollArea, Message, CodeDiff, ActionOption } from "./workspace";
export { Time, CollapsedText } from "./display";
export { PageShell, PageHeader, FilterBar, PageGrid, SectionCard, SectionPanel, StatusBanner } from "./page-layout";
export { FilterablePicker, type FilterablePickerProps, type PickerGroup } from "./picker";
export { Combobox } from "@base-ui/react/combobox";
export { Switch } from "@base-ui/react/switch";
export { Checkbox } from "@base-ui/react/checkbox";
export { RadioGroup } from "@base-ui/react/radio-group";
export { Radio } from "@base-ui/react/radio";
export { ToggleGroup } from "@base-ui/react/toggle-group";
export { Toggle } from "@base-ui/react/toggle";
export { Separator } from "@base-ui/react/separator";
export { Popover } from "@base-ui/react/popover";
export { Menu as DropdownMenu } from "@base-ui/react/menu";
export { Tooltip } from "@base-ui/react/tooltip";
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
  return <BaseSelect.Root items={options} value={value} defaultValue={defaultValue} onValueChange={next => { if (next !== null) onChange?.(next); }} name={name} disabled={disabled} required={required}>
    <div className={`ui-field ${className}`}>
      {!icon && !hideLabel && <BaseSelect.Label>{label}</BaseSelect.Label>}
      <BaseSelect.Trigger className="ui-control ui-select-trigger" aria-label={icon || hideLabel ? label : undefined}>
        {icon && <span className="ui-select-icon">{icon}</span>}<BaseSelect.Value className="ui-select-value" />
        <BaseSelect.Icon className="ui-select-arrow"><ChevronDown size={15} aria-hidden="true" /></BaseSelect.Icon>
      </BaseSelect.Trigger>
    </div>
    <BaseSelect.Portal><BaseSelect.Positioner className="ui-menu-position" sideOffset={5} align="end" alignItemWithTrigger={false}>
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
    <BaseTabs.List className="ui-tabs" aria-label={label}>{items.map(item => <BaseTabs.Tab key={item.value} value={item.value}>{item.label}</BaseTabs.Tab>)}</BaseTabs.List>
  </BaseTabs.Root>;
}
export function Table({ columns, rows, caption }: { columns: string[]; rows: ReactNode[][]; caption?: string }) {
  return <div className="ui-table"><table>{caption && <caption>{caption}</caption>}
    <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, at) => <td key={at}>{cell}</td>)}</tr>)}</tbody>
  </table></div>;
}
export { Table as DataTable };
export function SplitPane({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  return <div className="ui-split"><div>{sidebar}</div><div>{children}</div></div>;
}
export function Markdown({ content }: { content: string }) {
  return <Streamdown className="markdown" controls={false} linkSafety={{ enabled: false }} skipHtml urlTransform={(url, key) => key === "src" ? (url.startsWith("/api/web/") ? url : "") : (/^https?:\/\/|^\/(?!\/)/.test(url) ? url : "")} components={{ pre: ({ children }) => {
    const code = isValidElement<{ children?: ReactNode }>(children) ? children.props.children : children;
    return typeof code === "string" ? <CodeBlock code={code} /> : <pre>{children}</pre>;
  }, strong: ({ children }) => <strong>{children}</strong>, h1: ({ children }) => <h3>{children}</h3>, a: ({ children, href }) => href ? <a href={href}>{children}</a> : <span>{children}</span> }}>{content}</Streamdown>;
}
