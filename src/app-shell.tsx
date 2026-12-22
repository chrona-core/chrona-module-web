import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ellipsis, Search, CircleUser, House, Grid2X2, MessageCircle, Settings2, PanelLeftClose, PanelLeftOpen, Monitor, Moon, Sun, Cpu } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { Tooltip } from "@base-ui/react/tooltip";
import { Button, ControlInput } from "./controls";
import { Dialog } from "./overlays";
import { useSelectionMotion } from "./workspace";
import { navigate } from "./router";
import { ItemRow } from "./steward-ui";
import { useLocale, useTranslation } from "./locale";
import { LanguageSelect } from "./language-select";
import { isCore, PinnedApps, PinnedAppsDialog, shortcutTarget, usePinnedApps } from "./pinned-apps";
import { localizePage, pageHref, pageIcon, type RegisteredPage } from "./system/registered-pages";

const primaryNavigation = [
  { href: "/", label: "今日", Icon: House },
  { href: "/chat", label: "对话", Icon: MessageCircle },
  { href: "/apps", label: "应用", Icon: Grid2X2 },
  { href: "/settings/providers", label: "模型", Icon: Cpu },
];
const mobileNavigation = [...primaryNavigation, { href: "/settings", label: "设置", Icon: Settings2 }];
function FindPage({ pages, close }: { pages: RegisteredPage[]; close(): void }) {
  const t = useTranslation();
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const results = [
    ...[...mobileNavigation, { href: "/activity", label: "系统与活动", Icon: Monitor }].map(item => ({
      ...item, label: t(item.label), keywords: item.label + (item.href === "/settings/providers" ? " API Provider 模型配置" : ""),
    })),
    ...pages.filter(page => !isCore(page)).map(page => ({
      href: pageHref(page), label: localizePage(page, locale).title, Icon: pageIcon(page.icon), keywords: page.module,
    })),
  ].filter(item => [item.label, item.keywords, item.href].some(value => value.toLowerCase().includes(term)));
  return <Dialog open title={t("搜索应用和设置")} closeLabel={t("关闭")} onClose={close}>
    <ControlInput autoFocus type="search" aria-label={t("搜索应用和设置")} placeholder={t("搜索应用和设置")} value={query}
      onChange={event => setQuery(event.target.value)} onKeyDown={event => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing && results.length) {
          event.preventDefault();
          navigate(results[0].href);
          close();
        }
      }} />
    <div onClick={event => { if ((event.target as Element).closest("a")) close(); }}>
      {results.map(({ href, label, Icon }) => <ItemRow key={href} href={href} title={label} icon={<Icon size={16} />} />)}
      {!results.length && <p className="muted" role="status">{t("没有匹配结果。")}</p>}
    </div>
  </Dialog>;
}

function activeNavigation(path: string) {
  if (path === "/" || path === "/today") return "/";
  if (path.startsWith("/chat") || path === "/p/chat/main") return "/chat";
  if (path === "/settings/providers") return "/settings/providers";
  if (path.startsWith("/settings")) return "/settings";
  if (/^\/(activity|history|sessions|modules)(\/|$)/.test(path)) return "/activity";
  return "/apps";
}
type Theme = "system" | "light" | "dark";
function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) meta.content = theme === "system" ? "light dark" : theme;
}
function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("chrona.theme");
    return saved === "light" || saved === "dark" ? saved : "system";
  });
  useEffect(() => {
    applyTheme(theme);
    try { localStorage.setItem("chrona.theme", theme); }
    catch (error) { console.error(JSON.stringify({ component: "web", event: "theme_save_failed", error: String(error) })); }
  }, [theme]);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== "chrona.theme" && event.key !== null) return;
      const next = localStorage.getItem("chrona.theme");
      setTheme(next === "light" || next === "dark" ? next : "system");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return {theme, setTheme};
}
function ThemePicker({theme, setTheme}: ReturnType<typeof useTheme>) {
  const t = useTranslation();
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  return <Menu.Root>
    <Menu.Trigger className="ui-button" data-variant="ghost" data-size="icon" aria-label={t("主题")}><Icon size={17} /></Menu.Trigger>
    <Menu.Portal><Menu.Positioner align="end" sideOffset={6} className="ui-menu-position"><Menu.Popup className="shell-menu">
      <Menu.RadioGroup value={theme} onValueChange={value => setTheme(value as Theme)}>
        {([ ["system", "跟随系统"], ["light", "浅色"], ["dark", "深色"] ] as const).map(([value, label]) => <Menu.RadioItem key={value} value={value}>{t(label)}</Menu.RadioItem>)}
      </Menu.RadioGroup>
    </Menu.Popup></Menu.Positioner></Menu.Portal>
  </Menu.Root>;
}
function RailLink({ href, label, current, Icon, className }: { href: string; label: string; current?: boolean; Icon: typeof House; className?: string }) {
  const anchor = <a className={className} href={href} aria-label={label} aria-current={current ? "page" : undefined}><Icon size={17} aria-hidden="true" /><span>{label}</span></a>;
  return <Tooltip.Root><Tooltip.Trigger render={anchor} /><Tooltip.Portal><Tooltip.Positioner side="right" sideOffset={8} className="ui-menu-position"><Tooltip.Popup className="ui-tooltip">{label}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root>;
}
export function AppShell({ authenticated, path, pageTitle, pageActions, layout, navigationPages, links, logout, children }: {
  authenticated: boolean; path: string; pageTitle?: string; pageActions?: ReactNode; layout: "document" | "workspace"; navigationPages: RegisteredPage[];
  links: { href: string; label: string }[]; logout(): Promise<void>; children: ReactNode;
}) {
  const t = useTranslation();
  const { active, shortcuts } = usePinnedApps(navigationPages, path);
  const [railPreference, setRailPreference] = useState(() => localStorage.getItem("chrona.navCollapsed"));
  const [finding, setFinding] = useState(false);
  useEffect(() => {
    if (!authenticated) return;
    function openSearch(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" || event.isComposing || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      setFinding(true);
    }
    window.addEventListener("keydown", openSearch);
    return () => window.removeEventListener("keydown", openSearch);
  }, [authenticated]);
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 1120px)').matches);
  const [preview, setPreview] = useState(false);
  const rail = useRef<HTMLElement>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const media = matchMedia('(max-width: 1120px)');
    const update = () => setNarrow(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const media = matchMedia('(max-width: 767px)');
    const sync = () => setMobile(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  const theme = useTheme();
  const [appearance, setAppearance] = useState(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const current = activeNavigation(path);
  useSelectionMotion(rail, '.shell-nav [aria-current="page"]', path);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!main.current?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const style = getComputedStyle(main.current);
    const animation = main.current.animate([{ opacity: .72 }, { opacity: 1 }], {
      duration: parseFloat(style.getPropertyValue('--motion-page')), easing: style.getPropertyValue('--motion-ease').trim(),
    });
    return () => animation.cancel();
  }, [path]);
  const compact = railPreference === null ? current === "/chat" || narrow : railPreference === "true";
  const title = mobileNavigation.find(item => item.href === current)?.label ?? "系统与活动";
  const context = pageTitle ? `${t("应用")} / ${pageTitle}` : path.startsWith("/modules/") || path === "/settings/providers" ? t(title) : "";
  useEffect(() => { document.title = authenticated ? `${pageTitle ?? t(title)} · Chrona` : "Chrona"; }, [authenticated, pageTitle, title, t]);
  function dismiss() { clearTimeout(timer.current); setPreview(false); }
  useEffect(() => { dismiss(); return () => clearTimeout(timer.current); }, [path, compact, narrow]);
  useEffect(() => {
    if (!preview) return;
    function outside(event: Event) {
      const target = event.target as Element;
      if (!rail.current?.contains(target) && !target.closest('[role=menu], [data-base-ui-portal]')) dismiss();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[role=menu]')) dismiss();
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [preview]);
  function chooseRail(value: string | null) {
    dismiss(); setRailPreference(value);
    try { if (value === null) localStorage.removeItem('chrona.navCollapsed'); else localStorage.setItem('chrona.navCollapsed', value); }
    catch (error) { console.error(JSON.stringify({ component: 'web', event: 'rail_save_failed', error: String(error) })); }
  }
  return <div className={authenticated ? "web-shell-app" : "web-shell-login"} data-compact={compact && !preview} data-preview={compact && preview} data-layout={layout}>
    <a className="shell-skip" href="#main">{t("跳到正文")}</a>
    {authenticated && <aside className="shell-rail" ref={rail} onPointerEnter={() => clearTimeout(timer.current)}
      onPointerLeave={() => {
        clearTimeout(timer.current);
        if (preview) timer.current = window.setTimeout(() => {
          if (!rail.current?.matches(':focus-within') && !rail.current?.querySelector('[data-popup-open]')) dismiss();
        }, 350);
      }} onClick={event => { if ((event.target as Element).closest('a')) dismiss(); }}>
      <a className="shell-brand" href="/" aria-label="Chrona"><House size={18} aria-hidden="true" /><span>Chrona</span></a>
      <Tooltip.Provider delay={300}><nav className="shell-nav" aria-label={t("主导航")}>
        <Button variant="ghost" type="button" className="shell-pin-add" aria-label={t("搜索应用和设置")} title={t("搜索应用和设置") + " (Ctrl/⌘ K)"} onClick={() => setFinding(true)}><Search size={17} /><span>{t("搜索应用和设置")}</span></Button>
        {primaryNavigation.map(({ href, label, Icon }) => <RailLink key={href} href={href} label={t(label)} Icon={Icon} current={current === href && (!active || href !== "/apps")} />)}
        <PinnedApps pages={navigationPages} active={active} shortcuts={shortcuts} onOpenManage={() => setPinDialogOpen(true)} />
        <div className="shell-nav-footer">
          <RailLink className="shell-system" href="/activity" label={t("系统与活动")} Icon={Monitor} current={current === "/activity"} />
          <RailLink href="/settings" label={t("设置")} Icon={Settings2} current={current === "/settings"} />
        </div>
      </nav></Tooltip.Provider>
      <div className="rail-controls">
        <Button className="rail-toggle" variant="ghost" size="icon" aria-expanded={!compact || preview} aria-label={t(compact ? "展开导航" : "收起导航")}
          onPointerEnter={event => {
            if (compact && event.pointerType === 'mouse' && matchMedia('(hover: hover)').matches) timer.current = window.setTimeout(() => setPreview(true), 250);
          }} onPointerLeave={() => { if (!preview) clearTimeout(timer.current); }}
          onClick={() => { if (compact && !preview && matchMedia('(hover: none)').matches) setPreview(true); else chooseRail(String(!compact)); }}>
          {compact ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </Button>
        <Menu.Root><Menu.Trigger className="ui-button" data-variant="ghost" data-size="icon-sm" aria-label={t('导航显示方式')} title={t('导航显示方式')}><Ellipsis size={16} /></Menu.Trigger>
          <Menu.Portal><Menu.Positioner className="ui-menu-position" sideOffset={6}><Menu.Popup className="shell-menu">
            {([null, 'false', 'true'] as const).map(value => <Menu.Item key={String(value)} onClick={() => chooseRail(value)}>
              {railPreference === value && '✓ '}{t(value === null ? '自动' : value === 'false' ? '始终展开' : '始终收起')}
            </Menu.Item>)}
          </Menu.Popup></Menu.Positioner></Menu.Portal>
        </Menu.Root>
      </div>
    </aside>}
    <header className="shell-header">
      <span className="shell-title">{authenticated ? context : "Chrona"}</span>
      <div className="shell-actions">{pageActions}
        {authenticated && <Button className="shell-mobile-search" variant="ghost" size="icon-sm" aria-label={t("搜索应用和设置")} onClick={() => setFinding(true)}><Search size={16} /></Button>}
        {(!authenticated || !mobile) && <><LanguageSelect /><ThemePicker {...theme} /></>}
        {authenticated && <Menu.Root><Menu.Trigger className="ui-button" data-variant="ghost" data-size="icon-sm" aria-label={t("导航与账户")} title={t("导航与账户")}><CircleUser size={16} strokeWidth={1.5} aria-hidden="true" /></Menu.Trigger>
          <Menu.Portal><Menu.Positioner align="end" sideOffset={6} className="ui-menu-position"><Menu.Popup className="shell-menu">
            {shortcuts.length > 0 && <div className="shell-menu-label">{t("已固定应用")}</div>}
            {shortcuts.map(pin => {
              const item = shortcutTarget(pin, navigationPages);
              return item.href && <Menu.LinkItem key={`${pin.moduleId}:${pin.pageId}`} href={item.href}><item.Icon size={14} aria-hidden="true" />{item.title}</Menu.LinkItem>;
            })}
            {mobile && <Menu.Item onClick={() => setAppearance(true)}>{t('语言')} · {t('主题')}</Menu.Item>}
            <Menu.Item onClick={() => setPinDialogOpen(true)}><Grid2X2 size={14} aria-hidden="true" />{t("添加应用到导航")}</Menu.Item>
            <div className="shell-menu-separator" role="separator" />
            <Menu.LinkItem href="/activity"><Monitor size={14} aria-hidden="true" />{t("系统与活动")}</Menu.LinkItem>
            {links.map(link => <Menu.LinkItem key={link.href} href={link.href}>{t(link.label)}</Menu.LinkItem>)}
            <div className="shell-menu-separator" role="separator" />
            <Menu.Item data-danger="true" onClick={() => void logout()}>{t("退出登录")}</Menu.Item>
          </Menu.Popup></Menu.Positioner></Menu.Portal></Menu.Root>}
      </div>
    </header>
    <main ref={main} id="main" tabIndex={-1}>{children}</main>
    {authenticated && <nav className="shell-mobile" aria-label={t("主导航")}>
      {mobileNavigation.map(({ href, label, Icon }) => <span key={href}><a href={href} aria-label={t(label)} aria-current={current === href ? "page" : undefined}><Icon size={18} aria-hidden="true" /><span>{t(label)}</span></a></span>)}
    </nav>}
    {mobile && appearance && <Dialog open closeLabel={t('关闭')} title={t('语言') + ' · ' + t('主题')} onClose={() => setAppearance(false)}>
      <div className="ui-actions"><LanguageSelect /><ThemePicker {...theme} /></div>
    </Dialog>}
    {authenticated && finding && <FindPage pages={navigationPages} close={() => setFinding(false)} />}
    {authenticated && <PinnedAppsDialog open={pinDialogOpen} onClose={() => setPinDialogOpen(false)} pages={navigationPages} shortcuts={shortcuts} />}
  </div>;
}
