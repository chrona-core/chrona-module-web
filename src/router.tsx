import { useEffect, useSyncExternalStore } from "react";
import { useConfirmation } from "./overlays";
import { translate as t } from "./locale";

const listeners = new Set<() => void>();
const blockers = new Set<() => boolean>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const current = () => location.pathname + location.search + location.hash;
const browser = typeof window !== "undefined";
let locationSnapshot = browser ? current() : "/";
let cursor: number = browser ? history.state?.chronaIndex ?? 0 : 0;
if (browser) history.replaceState({ ...history.state, chronaIndex: cursor }, "", locationSnapshot);
let restoring: (() => void) | undefined;
let bypass = false;
let confirmNavigation: () => Promise<boolean> = async () => false;
const changed = () => { locationSnapshot = current(); for (const listener of listeners) listener(); };
export const dirty = () => [...blockers].some(check => check());
export const confirmDiscard = () => dirty() ? confirmNavigation() : Promise.resolve(true);
export function navigate(path: string, replace = false, confirmed = false) {
  const url = new URL(path, location.href);
  if (url.origin !== location.origin) throw new Error("Navigation must stay on this origin");
  const commit = () => {
    if (!replace) cursor++;
    history[replace ? "replaceState" : "pushState"]({ ...history.state, chronaIndex: cursor }, "", url);
    changed();
  };
  if (!confirmed && dirty()) { void confirmNavigation().then(proceed => { if (proceed) commit(); }); }
  else commit();
}
const dirtyListeners = new Set<() => void>();
export const useDirty = () => useSyncExternalStore(listener => {
  dirtyListeners.add(listener);
  return () => { dirtyListeners.delete(listener); };
}, dirty, () => false);
const register = (check: () => boolean) => {
  blockers.add(check);
  for (const listener of dirtyListeners) listener();
  return () => {
    blockers.delete(check);
    for (const listener of dirtyListeners) listener();
  };
};
export function useUnsavedChanges(isDirty: boolean) {
  useEffect(() => isDirty ? register(() => true) : undefined, [isDirty]);
}
export const useLocation = () => useSyncExternalStore(subscribe, () => locationSnapshot, () => "/");
export function useRouter() {
  const confirm = useConfirmation();
  useEffect(() => {
    confirmNavigation = () => confirm({ title: t("放弃未保存的修改？"), message: t("当前页面有未保存的修改，离开后这些修改将会丢失。"), cancel: t("继续编辑"), action: t("放弃修改并离开"), danger: true });
    const click = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="/"]') : null;
      if (!link || link.hasAttribute("download") || link.target || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (new URL(link.href).origin !== location.origin) return;
      event.preventDefault();
      navigate(link.href);
    };
    const pop = () => {
      if (restoring) { const resume = restoring; restoring = undefined; resume(); return; }
      const next = history.state?.chronaIndex ?? 0;
      const delta = next - cursor;
      if (!bypass && delta && dirty()) {
        restoring = () => { void confirmNavigation().then(proceed => { if (proceed) { bypass = true; history.go(delta); } }); };
        history.go(-delta);
        return;
      }
      bypass = false;
      cursor = next;
      changed();
    };
    const unload = (event: BeforeUnloadEvent) => { if (dirty()) { event.preventDefault(); event.returnValue = ""; } };
    document.addEventListener("click", click);
    window.addEventListener("popstate", pop);
    window.addEventListener("beforeunload", unload);
    return () => {
      document.removeEventListener("click", click);
      window.removeEventListener("popstate", pop);
      window.removeEventListener("beforeunload", unload);
    };
  }, [confirm]);
}
