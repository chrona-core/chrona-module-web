import { useCallback, useState } from "react";
import { useMutation, type UseMutationOptions } from "@tanstack/react-query";
import { type Args, useModuleHost, WebRequestError } from "./module-host";
import { Button } from "./controls";
import { useTranslation } from "./locale";

type Receipt = { requestKey: string; tool: string; args: Args };
const prefix = "chrona.receipts/";
export function readPendingReceipts(storage: Storage, moduleId: string, tool: string) {
  const module = `${prefix}${moduleId}/`;
  const current = `${module}${tool}/`;
  const receipts = new Map<string, Receipt>();
  for (const key of Object.keys(storage)) {
    if (!key.startsWith(module)) continue;
    const relative = key.slice(module.length);
    const oldToolPrefix = relative.slice(relative.indexOf("/") + 1);
    const requestKey = key.startsWith(current) ? key.slice(current.length)
      : oldToolPrefix.startsWith(`${tool}/`) ? oldToolPrefix.slice(tool.length + 1) : undefined;
    if (!requestKey) continue;
    try {
      const raw = storage.getItem(key);
      if (raw === null) continue;
      const receipt = JSON.parse(raw) as Receipt;
      if (receipt.tool !== tool || receipt.requestKey !== requestKey || !receipt.args) continue;
      const stable = current + requestKey;
      if (key !== stable) {
        if (storage.getItem(stable) === null) storage.setItem(stable, raw);
        storage.removeItem(key);
      }
      receipts.set(requestKey, JSON.parse(storage.getItem(stable)!) as Receipt);
    } catch (error) {
      console.error(JSON.stringify({ component: "web", event: "receipt_read_failed", error: String(error) }));
    }
  }
  return [...receipts.values()];
}
const unknownResult = (error: Error) => !(error instanceof WebRequestError) || error.code === "unknown" || error.status >= 500;
type ReceiptOptions<T> = Omit<UseMutationOptions<T, Error, Args>, "mutationFn"> & {
  requestKeyField?: string;
  isSettled?: (value: T, args: Args) => boolean;
};
export function useIdempotentMutation<T>(tool: string, options?: ReceiptOptions<T>) {
  const { requestKeyField = "request-key", isSettled, ...callbacks } = options ?? {};
  const host = useModuleHost();
  const { moduleId } = host;
  const store = `${prefix}${moduleId}/${tool}/`;
  const read = useCallback(() => readPendingReceipts(sessionStorage, moduleId, tool), [moduleId, tool]);
  const [pending, setPending] = useState(read);
  const forget = useCallback((requestKey: string) => {
    sessionStorage.removeItem(`${store}${requestKey}`);
    setPending(read());
  }, [read, store]);
  const mutation = useMutation({
    ...callbacks,
    retry: callbacks.retry ?? ((count, error) => count < 3 && unknownResult(error)),
    mutationFn: async (args: Args) => host.call<T>(tool, args),
    onSuccess: async (value, args, result, context) => {
      if (!isSettled || isSettled(value, args)) forget(String(args[requestKeyField]));
      else setPending(read());
      await options?.onSuccess?.(value, args, result, context);
    },
    onError: async (error, args, result, context) => {
      console.error(JSON.stringify({ component: "web", event: "module_mutation_failed", tool, error: String(error) }));
      const pageChanged = error instanceof WebRequestError && error.code === "page_revision_changed";
      if (!pageChanged && !unknownResult(error)) forget(String(args[requestKeyField]));
      else setPending(read());
      await options?.onError?.(error, args, result, context);
    },
  });
  const prepare = (args: Args) => {
    const requestKey = String(args[requestKeyField] ?? crypto.randomUUID());
    const request = { ...args, [requestKeyField]: requestKey };
    sessionStorage.setItem(`${store}${requestKey}`, JSON.stringify({ requestKey, tool, args: request }));
    return request;
  };
  return { ...mutation, mutate: (args: Args) => mutation.mutate(prepare(args)), mutateAsync: (args: Args) => mutation.mutateAsync(prepare(args)), pendingReceipts: pending, forget, reconcile: (receipt: Receipt) => mutation.mutate(receipt.args) };
}
export function ReceiptStatus({ check, pending }: { check: () => void; pending?: boolean }) {
  const t = useTranslation();
  return <div className="row" role="status">{t("操作结果待核对")} <Button size="xs" loading={pending} onClick={check}>{t("立即核对")}</Button></div>;
}
