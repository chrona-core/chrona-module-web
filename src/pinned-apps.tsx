import { Menu } from "@base-ui/react/menu";
import { Tooltip } from "@base-ui/react/tooltip";
import { Button } from "./controls";
import { FilterBar } from "./page-layout";
import { Badge, ItemRow } from "./steward-ui";
import { useRef, useState, useSyncExternalStore } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, Ellipsis, Pin, Plus, X } from "lucide-react";
import { useLocale, useTranslation } from "./locale";
import { Dialog } from "./overlays";
import { localizePage, pageHref, pageIcon, type RegisteredPage } from "./system/registered-pages";

export type Shortcut = { moduleId: string; pageId: string; title: string };
const storageKey = "chrona.web.pinned-apps";
const empty: Shortcut[] = [];
let pins = empty;
function readPins() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    pins = Array.isArray(value) ? value.filter(pin => pin && typeof pin.moduleId === "string" && typeof pin.pageId === "string" && pin.pageId && typeof pin.title === "string") : empty;
    if (Array.isArray(value) && pins.length !== value.length) localStorage.setItem(storageKey, JSON.stringify(pins));
  } catch (error) {
    console.error(JSON.stringify({ component: "web-shell", event: "read-pins-failed", error: String(error) }));
    pins = empty;
  }
}
if (typeof window !== "undefined") {
  readPins();
  window.addEventListener("storage", event => {
    if (event.key === storageKey || event.key === null) { readPins(); window.dispatchEvent(new Event(storageKey)); }
  });
}
const snapshot = () => pins;
function subscribe(listener: () => void) {
  window.addEventListener(storageKey, listener);
  return () => window.removeEventListener(storageKey, listener);
}
function save(next: Shortcut[]) {
  try { localStorage.setItem(storageKey, JSON.stringify(next)); }
  catch (error) { console.error(JSON.stringify({ component: "web-shell", event: "save-pins-failed", error: String(error) })); }
  pins = next;
  window.dispatchEvent(new Event(storageKey));
}
const samePin = (left: Shortcut, right: Shortcut) => left.moduleId === right.moduleId && left.pageId === right.pageId;
export const isCore = (page: RegisteredPage) => page.module === "chat" && page.id === "main";
const toPin = (page: RegisteredPage): Shortcut => ({ moduleId: page.moduleId, pageId: page.id, title: page.title });
export function shortcutTarget(pin: Shortcut, pages: RegisteredPage[]) {
  const page = pages.find(item => samePin(pin, toPin(item)));
  return { href: page ? pageHref(page) : undefined, title: page?.title ?? pin.title, Icon: pageIcon(page?.icon) };
}
function movePin(index: number, offset: number) {
  const next = [...pins], other = index + offset;
  if (other < 0 || other >= next.length) return;
  [next[index], next[other]] = [next[other]!, next[index]!];
  save(next);
}
export function usePinnedApps(pages: RegisteredPage[], path: string) {
  const shortcuts = useSyncExternalStore(subscribe, snapshot, () => empty);
  const exact = shortcuts.find(pin => shortcutTarget(pin, pages).href === path);
  return { shortcuts, active: exact };
}

export function PagePinToggle({ page }: { page: RegisteredPage }) {
  const t = useTranslation();
  const shortcuts = useSyncExternalStore(subscribe, snapshot, () => empty);
  if (isCore(page)) return null;
  const item = toPin(page);
  const pinned = shortcuts.some(pin => samePin(pin, item));
  const label = t(pinned ? "取消固定" : "固定到导航");
  return <Button size="icon-sm" variant="ghost" className="apps-pin-toggle" aria-label={label} title={label} aria-pressed={pinned}
    onClick={() => save(pinned ? pins.filter(pin => !samePin(pin, item)) : [...pins, item])}><Pin size={14} aria-hidden="true" /></Button>;
}

export function PinAppButton({ pages }: { pages: RegisteredPage[] }) {
  const t = useTranslation();
  const locale = useLocale();
  const shortcuts = useSyncExternalStore(subscribe, snapshot, () => empty);
  const choices = pages.filter(page => !isCore(page)).map(page => toPin(localizePage(page, locale)));
  if (!choices.length) return null;
  if (choices.length > 1) return <Menu.Root>
    <Menu.Trigger className="pin-app-button"><Pin size={14} aria-hidden="true" />{t("固定到导航")}<ChevronDown size={14} aria-hidden="true" /></Menu.Trigger>
    <Menu.Portal><Menu.Positioner align="end" sideOffset={4} className="ui-menu-position"><Menu.Popup className="shell-menu">
      {choices.map(choice => {
        const pinned = shortcuts.some(pin => samePin(pin, choice));
        return <Menu.Item key={choice.pageId} onClick={() => save(pinned ? pins.filter(pin => !samePin(pin, choice)) : [...pins, choice])}>
          {pinned ? <Check size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
          {choice.title} · {t(pinned ? "取消固定" : "固定到导航")}
        </Menu.Item>;
      })}
    </Menu.Popup></Menu.Positioner></Menu.Portal>
  </Menu.Root>;
  const item = choices[0]!;
  const pinned = shortcuts.some(pin => samePin(pin, item));
  return <Button variant="ghost" className="pin-app-button" type="button" aria-pressed={pinned} onClick={() => save(pinned ? pins.filter(pin => !samePin(pin, item)) : [...pins, item])}>
    <Pin size={14} aria-hidden="true" />{t(pinned ? "取消固定" : "固定到导航")}
  </Button>;
}

export function PinnedAppsDialog({ open, onClose, pages, shortcuts }: {
  open: boolean; onClose: () => void; pages: RegisteredPage[]; shortcuts: Shortcut[];
}) {
  const t = useTranslation();
  const [query, search] = useState("");
  const candidates = pages.filter(page => !isCore(page)).map(toPin);
  for (const pin of shortcuts) {
    if (!candidates.some(item => samePin(item, pin))) candidates.push(pin);
  }
  const term = query.trim().toLocaleLowerCase();
  const matches = candidates.filter(pin => pin.title.toLocaleLowerCase().includes(term) || pin.moduleId.toLocaleLowerCase().includes(term));
  return <Dialog open={open} title={t("添加应用到导航")} closeLabel={t("关闭")} className="shell-pin-dialog" onClose={() => { search(""); onClose(); }}>
    <div className="shell-pin-dialog-body">
      <FilterBar searchValue={query} onSearchChange={search} searchPlaceholder={t("名称、标识或说明")} searchLabel={t("搜索应用")} onReset={term ? () => search("") : undefined} />
      {matches.length ? <ul className="shell-pin-list">{matches.map(pin => {
        const { Icon } = shortcutTarget(pin, pages);
        const pinnedIndex = shortcuts.findIndex(item => samePin(item, pin));
        const pinned = pinnedIndex >= 0;
        return <li key={JSON.stringify([pin.moduleId, pin.pageId])}>
          <ItemRow
            icon={<Icon size={15} />}
            title={pin.title}
            badge={pinned ? <Badge variant="accent">{t("已固定应用")}</Badge> : undefined}
            primaryAction={<Button type="button" size="xs" variant={pinned ? "outline" : "primary"} aria-pressed={pinned} onClick={() => save(pinned ? pins.filter(item => !samePin(item, pin)) : [...pins, pin])}>{t(pinned ? "取消固定" : "固定到导航")}</Button>}
            menuLabel={t("管理{{value1}}", { value1: pin.title })}
            menuItems={pinned ? [
              { label: t("上移"), icon: <ArrowUp size={14} aria-hidden="true" />, disabled: pinnedIndex === 0, onClick: () => movePin(pinnedIndex, -1) },
              { label: t("下移"), icon: <ArrowDown size={14} aria-hidden="true" />, disabled: pinnedIndex === shortcuts.length - 1, onClick: () => movePin(pinnedIndex, 1) },
            ] : undefined}
          />
        </li>;
      })}</ul> : <p className="muted" role="status">{t("没有匹配的应用。")}</p>}
    </div>
  </Dialog>;
}

export function PinnedApps({ pages, active, shortcuts, onOpenManage }: {
  pages: RegisteredPage[]; active?: Shortcut; shortcuts: Shortcut[]; onOpenManage: () => void;
}) {
  const t = useTranslation();
  const trigger = useRef<HTMLButtonElement>(null);
  return <div className="shell-pinned">
    {shortcuts.length > 0 && <>
      <p className="shell-pinned-label">{t("已固定应用")}</p>
      <ul>{shortcuts.map((pin, index) => {
        const item = shortcutTarget(pin, pages);
        const label = !item.href ? `${item.title} · ${t("页面暂不可用")}` : item.title;
        const anchor = <a href={item.href} aria-disabled={item.href ? undefined : true} aria-current={active === pin ? "page" : undefined} aria-label={label}><item.Icon aria-hidden="true" size={16} /><span>{item.title}{!item.href && <small>{t("页面暂不可用")}</small>}</span></a>;
        return <li key={JSON.stringify([pin.moduleId, pin.pageId])}>
          <Tooltip.Root><Tooltip.Trigger render={anchor} /><Tooltip.Portal><Tooltip.Positioner side="right" sideOffset={8} className="ui-menu-position"><Tooltip.Popup className="ui-tooltip">{label}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root>
          <Menu.Root>
            <Menu.Trigger className="ui-button shell-pin-manage" data-variant="ghost" data-size="icon-sm" aria-label={t("管理{{value1}}", { value1: item.title })}><Ellipsis size={14} aria-hidden="true" /></Menu.Trigger>
            <Menu.Portal><Menu.Positioner className="ui-menu-position" side="right" sideOffset={6}><Menu.Popup className="shell-menu">
              <Menu.Item disabled={index === 0} onClick={() => movePin(index, -1)}><ArrowUp size={14} aria-hidden="true" />{t("上移")}</Menu.Item>
              <Menu.Item disabled={index === shortcuts.length - 1} onClick={() => movePin(index, 1)}><ArrowDown size={14} aria-hidden="true" />{t("下移")}</Menu.Item>
              <Menu.Item data-danger="true" onClick={() => { save(pins.filter(item => !samePin(item, pin))); trigger.current?.focus(); }}><X size={14} aria-hidden="true" />{t("取消固定")}</Menu.Item>
            </Menu.Popup></Menu.Positioner></Menu.Portal>
          </Menu.Root>
        </li>;
      })}</ul>
    </>}
    <Tooltip.Root>
      <Tooltip.Trigger render={<Button variant="ghost" className="shell-pin-add" ref={trigger} type="button" aria-label={t("添加应用到导航")} onClick={onOpenManage}><Plus size={16} aria-hidden="true" /><span>{t("添加应用到导航")}</span></Button>} />
      <Tooltip.Portal><Tooltip.Positioner side="right" sideOffset={8} className="ui-menu-position"><Tooltip.Popup className="ui-tooltip">{t("添加应用到导航")}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal>
    </Tooltip.Root>
  </div>;
}
