import { createContext, useContext, useEffect, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { keepPreviousData, useMutation, useQuery, type UseMutationOptions, type UseQueryOptions } from "@tanstack/react-query";
import { getLocale, subscribeLocale } from "./locale";
import type { ChatFilePreviewInput, InlineInput, ModalMatch } from "../extension-slots";

export type Args = Record<string, unknown>;
export type ModuleEvent = { type: "module.event"; moduleId: string; module: string; topic: string; payload: unknown; at: string };
type ModuleModalOptions = { title?: string; description?: string; size?: "md" | "lg" | "xl"; fallbackCopyText?: string };
export type ModuleModalRequest = ModuleModalOptions & { module: string; id: string; props?: Args };
export type ModuleModalSlotRequest = ModuleModalOptions & ModalMatch & { props: ChatFilePreviewInput };
export type ModuleHost = {
  module: string; moduleId: string; hash: string; id: string; revision: string;
  /** Registered props. Web sets embedded to true when the page renders in apps.tab. */
  props: Args;
  call<T = unknown>(tool: string, args?: Args): Promise<T>;
  navigate(path: string, replace?: boolean): void;
  contentUrl(ref: string): string;
  openSettings?: () => void;
  openModal?: (request: ModuleModalRequest) => void;
  openModalSlot?: (request: ModuleModalSlotRequest) => void;
  closeModal?: () => void;
  renderInline?: (input: InlineInput, fallback: ReactNode) => ReactNode;
};
export const ModuleHostContext = createContext<ModuleHost | null>(null);
export const ModuleHostProvider = ModuleHostContext.Provider;
export function useModuleHost() {
  const host = useContext(ModuleHostContext);
  if (!host) throw new Error("A module host is required");
  return host;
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
export const useLocale = () => useSyncExternalStore(subscribeLocale, getLocale);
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
