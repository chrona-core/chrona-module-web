import {
  BarChart3, Bell, Bot, Brain, Clock, Cpu, Database, Folder, FolderOpen, Globe, Hammer, Laptop,
  LayoutGrid, MessageSquare, MessagesSquare, Plug, Server, Store, Terminal, Wrench, Zap,
} from "lucide-react";
import type { Locale } from "../locale";
import type { PageMatch } from "../../extension-slots";

type PageText = { title: string; description?: string };
export type LocalizedPageText = PageText & { localizations?: Partial<Record<Locale, Partial<PageText>>> };
export function localizePage<T extends LocalizedPageText>(page: T, locale: Locale): T {
  const text = page.localizations?.[locale];
  return text ? { ...page, ...text } : page;
}

export const launcherIcons = new Map([
  ["bar-chart-3", BarChart3], ["bell", Bell], ["bot", Bot], ["brain", Brain], ["clock", Clock],
  ["cpu", Cpu], ["database", Database], ["folder", Folder], ["folder-open", FolderOpen], ["globe", Globe],
  ["hammer", Hammer], ["laptop", Laptop], ["message-square", MessageSquare], ["messages-square", MessagesSquare],
  ["plug", Plug], ["server", Server], ["store", Store], ["terminal", Terminal], ["wrench", Wrench], ["zap", Zap],
]);
export const pageIcon = (icon?: string) => launcherIcons.get(icon ?? "") ?? LayoutGrid;

/** Metadata returned by Web's page registry; ownership is the recorded module identity. */
export type RegisteredPage = LocalizedPageText & { module: string; moduleId: string; id: string; revision?: string; icon?: string; match?: PageMatch };
export function appLauncher(pages: RegisteredPage[] | undefined, app: PageOwner, locale: Locale) {
  const entries = pagesForApp(pages, app).filter(page => !page.match);
  const primary = entries.length === 1 ? entries[0] : entries.find(page => page.id === "main");
  return primary && localizePage(primary, locale);
}
export const appsTabValue = (page: Pick<RegisteredPage, "module" | "id">) => `${page.module}/${page.id}`;
export type PageOwner = { id: string; name: string; status: string; activeHash?: string | null };
export const settingsHref = (moduleId: string) => `/modules/${encodeURIComponent(moduleId)}?tab=settings`;
export const pageHref = (page: Pick<RegisteredPage, "module" | "id">) => `/p/${encodeURIComponent(page.module)}/${encodeURIComponent(page.id)}`;
export const pagesForApp = (pages: RegisteredPage[] | undefined, app: PageOwner) =>
  app.status === "active" && app.activeHash ? (pages ?? []).filter(page => page.moduleId === app.id && page.module === app.name) : [];
