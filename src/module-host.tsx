import { createContext, useContext, useEffect, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { keepPreviousData, useMutation, useQuery, type UseMutationOptions, type UseQueryOptions } from "@tanstack/react-query";
import { getLocale, subscribeLocale } from "./locale";
import type { ChatFilePreviewInput, InlineInput, ModalMatch } from "../extension-slots";

export type Args = Record<string, unknown>;
export type ModuleEvent = { type: "module.event"; moduleId: string; module: string; topic: string; payload: unknown; at: string };
type ModuleModalOptions = { title?: string; description?: string; size?: "md" | "lg" | "xl"; fallbackCopyText?: string };
export type ModuleModalRequest = ModuleModalOptions & { module: string; id: string; props?: Args };
export type ModuleModalSlotRequest = ModuleModalOptions & ModalMatch & { props: ChatFilePreviewInput };
export type ModuleRoute = {
  segments: readonly string[];
  query: URLSearchParams;
  navigate(segments: readonly string[], options?: { query?: URLSearchParams; replace?: boolean }): void;
};
export const EventsDisconnected = createContext(false);
export type ModuleHost = {
  eventsDisconnected?: boolean;
  module: string; moduleId: string; hash: string; id: string; revision: string;
  /** Registered props. Web sets embedded to true when the page renders in apps.tab. */
  props: Args;
  call<T = unknown>(tool: string, args?: Args): Promise<T>;
  navigate(path: string, replace?: boolean): void;
  route?: ModuleRoute;
  contentUrl(ref: string): string;
  fileUrl(ref: string, download?: boolean): string;
  uploadFile<T = unknown>(ref: string, file: File, signal?: AbortSignal): Promise<T>;
  openSettings?: () => void;
  openModal?: (request: ModuleModalRequest) => void;
  openModalSlot?: (request: ModuleModalSlotRequest) => void;
  closeModal?: () => void;
  chatActions?: readonly import("../extension-slots").ChatAction[];
  offerDraftText?: (text: string) => void;
  renderSidebar?: (options: import("../extension-slots").SidebarOptions) => ReactNode;
  fileHandlers?: import("../extension-slots").FileHandler[];
  renderInline?: (input: InlineInput, fallback: ReactNode) => ReactNode;
};
export const ModuleHostContext = createContext<ModuleHost | null>(null);
export const ModuleHostProvider = ModuleHostContext.Provider;
export function useModuleHost() {
  const host = useContext(ModuleHostContext);
  if (!host) throw new Error("A module host is required");
  return host;
}
export function useModuleRoute() {
  const { route } = useModuleHost();
  if (!route) throw new Error("Module subroutes require a standalone page");
  return route;
}
export function InlineRenderer({ input, fallback = null }: { input: InlineInput; fallback?: ReactNode }) {
  const host = useContext(ModuleHostContext);
  return host?.renderInline ? host.renderInline(input, fallback) : fallback;
}
export function useModuleModal() {
  const { openModal, openModalSlot, closeModal } = useModuleHost();
  return { openModal, openModalSlot, closeModal };
}
export const defineChronaPage = (component: ComponentType) => component;
const watchers = new Set<(event: ModuleEvent) => void>();
export function emitModuleEvent(event: ModuleEvent) { for (const watcher of watchers) watcher(event); }
export function useModuleEvent(topic: string, listener: (event: ModuleEvent) => void) {
  const { moduleId } = useModuleHost();
  useEffect(() => {
    const watcher = (event: ModuleEvent) => { if (event.moduleId === moduleId && event.topic === topic) listener(event); };
    watchers.add(watcher);
    return () => { watchers.delete(watcher); };
  }, [moduleId, topic, listener]);
}
export const useLocale = () => useSyncExternalStore(subscribeLocale, getLocale, getLocale);
export function useModuleTranslation<Key extends string>(dictionary: { en: Record<Key, string>; "zh-CN"?: Partial<Record<Key, string>> }) {
  const locale = useLocale();
  return (key: Key, values?: Record<string, string | number>) => {
    const message = dictionary[locale]?.[key] ?? dictionary.en[key];
    return message.replace(/\{\{([\w-]+)\}\}/g, (placeholder, name: string) => String(values?.[name] ?? placeholder));
  };
}
export function useModuleQuery<TQueryFnData = unknown, TData = TQueryFnData>(
  tool: string,
  args: Args = {},
  options?: Omit<UseQueryOptions<TQueryFnData, Error, TData>, "queryKey" | "queryFn">,
) {
  const host = useModuleHost();
  return useQuery<TQueryFnData, Error, TData>({
    placeholderData: keepPreviousData as UseQueryOptions<TQueryFnData, Error, TData>["placeholderData"],
    ...options,
    queryKey: ["chrona-module", host.moduleId, host.hash, tool, args],
    queryFn: () => host.call<TQueryFnData>(tool, args),
  });
}
export function useModuleMutation<T>(tool: string, options?: Omit<UseMutationOptions<T, Error, Args>, "mutationFn">) {
  const host = useModuleHost();
  return useMutation({ ...options, mutationFn: (args: Args) => host.call<T>(tool, args) });
}
export class WebRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}
