import { Bell, Brain, LayoutGrid, MessageSquare, Folder, BarChart3, Bot, Cpu, Wrench } from "lucide-react";
import type { Locale } from "../locale";

type PageText = { title: string; description?: string };
export type LocalizedPageText = PageText & { localizations?: Partial<Record<Locale, Partial<PageText>>> };
export function localizePage<T extends LocalizedPageText>(page: T, locale: Locale): T {
  const text = page.localizations?.[locale];
  return text ? { ...page, ...text } : page;
}

const launcherIcons = new Map([["message-square", MessageSquare], ["brain", Brain], ["bell", Bell], ["folder", Folder], ["bar-chart-3", BarChart3], ["bot", Bot], ["cpu", Cpu], ["wrench", Wrench]]);
export const pageIcon = (icon?: string) => launcherIcons.get(icon ?? "") ?? LayoutGrid;

/** Metadata returned by Web's page registry; ownership is the recorded module identity. */
export type RegisteredPage = LocalizedPageText & { module: string; moduleId: string; id: string; revision?: string; icon?: string };
export type PageOwner = { id: string; name: string; status: string; activeHash?: string | null };
export const settingsHref = (moduleId: string) => `/modules/${encodeURIComponent(moduleId)}?tab=settings`;
export const pageHref = (page: Pick<RegisteredPage, "module" | "id">) => `/p/${encodeURIComponent(page.module)}/${encodeURIComponent(page.id)}`;
export const pagesForApp = (pages: RegisteredPage[] | undefined, app: PageOwner) =>
  app.status === "active" && app.activeHash ? (pages ?? []).filter(page => page.moduleId === app.id && page.module === app.name) : [];
