import { Button } from "./controls";
import { Combobox } from "@base-ui/react/combobox";
import { Search, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "./locale";

export type PickerGroup<T> = {
  id: string;
  label?: ReactNode;
  badge?: ReactNode;
  notice?: ReactNode;
  items: readonly T[];
};

export type FilterablePickerProps<T> = {
  groups: readonly PickerGroup<T>[];
  value?: T | null;
  onSelect: (item: T) => void;
  getKey: (item: T) => string;
  getSearchText?: (item: T) => string;
  isItemDisabled?: (item: T) => boolean;
  isItemEqual?: (a: T, b: T) => boolean;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder: string;
  searchLabel?: string;
  autoFocusSearch?: boolean;
  emptyText: ReactNode;
  loading?: boolean;
  loadingText?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  renderItem: (item: T, state: { selected: boolean }) => {
    icon?: ReactNode;
    title: ReactNode;
    subtitle?: ReactNode;
    badges?: ReactNode;
    trailing?: ReactNode;
  };
  className?: string;
};

export function FilterablePicker<T>({
  groups, value = null, onSelect, getKey, getSearchText, isItemDisabled, isItemEqual,
  searchValue, onSearchChange, searchPlaceholder, searchLabel, autoFocusSearch, emptyText,
  loading, loadingText, toolbar, footer, renderItem, className,
}: FilterablePickerProps<T>) {
  const t = useTranslation();
  const [query, setQuery] = useState("");
  const viewportRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrolled = useRef(false);
  const search = searchValue ?? query;
  const term = search.trim().toLocaleLowerCase();
  const equal = isItemEqual ?? ((a, b) => getKey(a) === getKey(b));
  const matchText = getSearchText ?? (searchValue === undefined ? getKey : undefined);
  const visible = loading ? [] : groups.map(group => ({ ...group, items: term && matchText
    ? group.items.filter(item => matchText(item).toLocaleLowerCase().includes(term)) : group.items,
  })).filter(group => group.items.length || group.notice != null);
  useEffect(() => {
    if (loading || scrolled.current || value === null) return;
    const target = viewportRef.current?.querySelector<HTMLElement>("[data-selected]");
    if (!target) return;
    scrolled.current = true;
    target.scrollIntoView({ block: "nearest" });
  }, [loading, value, visible]);
  const clearSearch = () => {
    if (searchValue === undefined) setQuery("");
    onSearchChange?.("");
    inputRef.current?.focus();
  };
  return <div className={className ? `ui-picker ${className}` : "ui-picker"}>
    {toolbar != null && <div className="ui-picker-toolbar">{toolbar}</div>}
    <Combobox.Root<T> inline open items={groups} filteredItems={visible} value={value}
      itemToStringValue={getKey} isItemEqualToValue={equal} inputValue={search}
      onInputValueChange={(next, details) => {
        if (details.reason === "item-press") return;
        if (searchValue === undefined) setQuery(next);
        onSearchChange?.(next);
      }} onValueChange={item => { if (item != null && !loading && !isItemDisabled?.(item)) onSelect(item); }}>
      <div className="ui-picker-box">
        <div className="ui-picker-search">
          <Search size={15} aria-hidden="true" />
          <Combobox.Input ref={inputRef} autoFocus={autoFocusSearch} aria-label={searchLabel ?? searchPlaceholder} placeholder={searchPlaceholder} />
          {search && <Button variant="ghost" type="button" className="ui-picker-clear" aria-label={t("清空筛选")} onClick={clearSearch}><X size={14} aria-hidden="true" /></Button>}
        </div>
        <div ref={viewportRef} className="ui-picker-viewport" aria-busy={loading || undefined}>
          {loading ? <div className="ui-picker-notice" role="status">{loadingText}</div> : !visible.some(group => group.items.length) && <div className="ui-picker-notice" role="status">{emptyText}</div>}
          <Combobox.List className="ui-picker-list">{(group: PickerGroup<T>) => <Combobox.Group key={group.id} items={group.items}>
            {(group.label != null || group.badge != null) && <Combobox.GroupLabel className="ui-picker-group-label">{group.label}<span>{group.badge}</span></Combobox.GroupLabel>}
            {group.notice != null && <div className="ui-picker-notice">{group.notice}</div>}
            <Combobox.Collection>{(item: T) => {
              const row = renderItem(item, { selected: value !== null && equal(item, value) });
              return <Combobox.Item key={getKey(item)} value={item} disabled={isItemDisabled?.(item)} className="ui-picker-item" data-icon={row.icon != null || undefined}>
                {row.icon != null && <span>{row.icon}</span>}
                <span className="ui-picker-item-copy"><span>{row.title}</span>{row.subtitle != null && <small>{row.subtitle}</small>}</span>
                <span className="ui-picker-item-meta">{row.badges}{row.trailing}</span>
              </Combobox.Item>;
            }}</Combobox.Collection>
          </Combobox.Group>}</Combobox.List>
        </div>
      </div>
    </Combobox.Root>
    {footer != null && <div className="ui-picker-footer">{footer}</div>}
  </div>;
}
