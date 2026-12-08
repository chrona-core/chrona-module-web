import { useEffect, useState, type ReactNode } from "react";
import { CircleUser, House, Grid2X2, MessageCircle, Settings2, PanelLeftClose, PanelLeftOpen, Monitor, Moon, Sun, Cpu } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { Tooltip } from "@base-ui/react/tooltip";
import { Button } from "./controls";
import { useTranslation } from "./locale";
import { LanguageSelect } from "./language-select";
import { PinnedApps, PinnedAppsDialog, shortcutTarget, usePinnedApps } from "./pinned-apps";
import { type RegisteredPage } from "./system/registered-pages";

const primaryNavigation = [
  { href: "/", label: "今日", Icon: House },
  { href: "/chat", label: "对话", Icon: MessageCircle },
  { href: "/apps", label: "应用", Icon: Grid2X2 },
  { href: "/settings/providers", label: "模型", Icon: Cpu },
];
const mobileNavigation = [...primaryNavigation, { href: "/settings", label: "设置", Icon: Settings2 }];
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
function ThemePicker() {
  const t = useTranslation();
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
  const [compact, setCompact] = useState(() => localStorage.getItem("chrona.navCollapsed") === "true");
  const [tabletExpanded, setTabletExpanded] = useState(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const current = activeNavigation(path);
  const title = mobileNavigation.find(item => item.href === current)?.label ?? "系统与活动";
  const context = pageTitle ? `${t("应用")} / ${pageTitle}` : path.startsWith("/modules/") || path === "/settings/providers" ? t(title) : "";
  useEffect(() => { document.title = authenticated ? `${pageTitle ?? t(title)} · Chrona` : "Chrona"; }, [authenticated, pageTitle, title, t]);
  const toggleRail = () => {
    if (window.matchMedia("(min-width: 768px) and (max-width: 1120px)").matches) {
      setTabletExpanded(prev => !prev);
      return;
    }
    const next = !compact;
    try { localStorage.setItem("chrona.navCollapsed", String(next)); }
    catch (error) { console.error(JSON.stringify({ component: "web", event: "rail_save_failed", error: String(error) })); }
    setCompact(next);
  };
  return <div className={authenticated ? "web-shell-app" : "web-shell-login"} data-compact={compact} data-expanded={tabletExpanded ? "true" : undefined} data-layout={layout}>
    <a className="shell-skip" href="#main">{t("跳到正文")}</a>
    {authenticated && <aside className="shell-rail">
      <a className="shell-brand" href="/" aria-label="Chrona"><House size={18} aria-hidden="true" /><span>Chrona</span></a>
      <Tooltip.Provider delay={300}><nav className="shell-nav" aria-label={t("主导航")}>
        {primaryNavigation.map(({ href, label, Icon }) => <RailLink key={href} href={href} label={t(label)} Icon={Icon} current={current === href && (!active || href !== "/apps")} />)}
        <PinnedApps pages={navigationPages} active={active} shortcuts={shortcuts} onOpenManage={() => setPinDialogOpen(true)} />
        <div className="shell-nav-footer">
          <RailLink className="shell-system" href="/activity" label={t("系统与活动")} Icon={Monitor} current={current === "/activity"} />
          <RailLink href="/settings" label={t("设置")} Icon={Settings2} current={current === "/settings"} />
        </div>
      </nav></Tooltip.Provider>
      <Button className="rail-toggle" variant="ghost" size="icon" aria-label={t(compact && !tabletExpanded ? "展开导航" : "收起导航")} onClick={toggleRail}>{compact && !tabletExpanded ? <PanelLeftOpen size={16} strokeWidth={1.5} /> : <PanelLeftClose size={16} strokeWidth={1.5} />}</Button>
    </aside>}
    <header className="shell-header">
      <span className="shell-title">{authenticated ? context : "Chrona"}</span>
      <div className="shell-actions">{pageActions}<LanguageSelect /><ThemePicker />
        {authenticated && <Menu.Root><Menu.Trigger className="ui-button" data-variant="ghost" data-size="icon-sm" aria-label={t("导航与账户")} title={t("导航与账户")}><CircleUser size={16} strokeWidth={1.5} aria-hidden="true" /></Menu.Trigger>
          <Menu.Portal><Menu.Positioner align="end" sideOffset={6} className="ui-menu-position"><Menu.Popup className="shell-menu">
            {shortcuts.length > 0 && <div className="shell-menu-label">{t("已固定应用")}</div>}
            {shortcuts.map(pin => {
              const item = shortcutTarget(pin, navigationPages);
              return item.href && <Menu.LinkItem key={`${pin.moduleId}:${pin.pageId}`} href={item.href}><item.Icon size={14} aria-hidden="true" />{item.title}</Menu.LinkItem>;
            })}
            <Menu.Item onClick={() => setPinDialogOpen(true)}><Grid2X2 size={14} aria-hidden="true" />{t("添加应用到导航")}</Menu.Item>
            <div className="shell-menu-separator" role="separator" />
            <Menu.LinkItem href="/activity"><Monitor size={14} aria-hidden="true" />{t("系统与活动")}</Menu.LinkItem>
            {links.map(link => <Menu.LinkItem key={link.href} href={link.href}>{t(link.label)}</Menu.LinkItem>)}
            <div className="shell-menu-separator" role="separator" />
            <Menu.Item data-danger="true" onClick={() => void logout()}>{t("退出登录")}</Menu.Item>
          </Menu.Popup></Menu.Positioner></Menu.Portal></Menu.Root>}
      </div>
    </header>
    <main id="main" tabIndex={-1}>{children}</main>
    {authenticated && <nav className="shell-mobile" aria-label={t("主导航")}>
      {mobileNavigation.map(({ href, label, Icon }) => <span key={href}><a href={href} aria-label={t(label)} aria-current={current === href ? "page" : undefined}><Icon size={18} aria-hidden="true" /><span>{t(label)}</span></a></span>)}
    </nav>}
    {authenticated && <PinnedAppsDialog open={pinDialogOpen} onClose={() => setPinDialogOpen(false)} pages={navigationPages} shortcuts={shortcuts} />}
  </div>;
}
