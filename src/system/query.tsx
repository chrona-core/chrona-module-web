import { useTranslation } from "../locale";
import { Button as ShadcnButton } from "../controls";
import { useCallback, useContext } from "react";
import { useQuery as useCachedQuery } from "@tanstack/react-query";
import { SystemContext } from "./action";
export function useQuery<T>(tool: string, args: Record<string, unknown> = {}, _seconds = 0, enabled = true, refetchInterval: number | false = false) {
  const context = useContext(SystemContext)!;
  const result = useCachedQuery({ queryKey: ["system", tool, args], queryFn: () => context.call(tool, args) as Promise<T>, enabled, refetchInterval, refetchOnMount: refetchInterval ? "always" : true });
  const { refetch } = result;
  const retry = useCallback(() => { void refetch(); }, [refetch]);
  return { data: enabled ? result.data : undefined, error: enabled && result.error ? String(result.error) : "", retry };
}
export function QueryStatus({ query }: { query: { data: unknown; error: string; retry: () => void } }) {
  const t = useTranslation();
  return query.error ? <div role="alert"><p className="error">{t("读取失败：")}{query.error}</p><ShadcnButton type="button" onClick={query.retry}>{t("重试")}</ShadcnButton></div> : query.data === undefined ? <p role="status" className="muted">{t("加载中……")}</p> : null;
}
