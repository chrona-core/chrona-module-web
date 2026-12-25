import { useTranslation } from "../locale";
import { StatusBanner } from "../page-layout";
import { Button as ShadcnButton } from "../controls";
import { useCallback, useContext } from "react";
import { useQuery as useCachedQuery } from "@tanstack/react-query";
import { SystemContext } from "./action";
export function useQuery<T>(tool: string, args: Record<string, unknown> = {}, cache: number | "fresh" = 0, enabled = true, refetchInterval: number | false = false) {
  const context = useContext(SystemContext)!;
  const result = useCachedQuery({
    queryKey: ["system", tool, args], queryFn: () => context.call(tool, args) as Promise<T>, enabled, refetchInterval,
    refetchOnMount: refetchInterval ? "always" : true, ...(cache === "fresh" && { staleTime: 0 }),
  });
  const { refetch } = result;
  const retry = useCallback(() => { void refetch(); }, [refetch]);
  const available = enabled && (cache !== "fresh" || (result.isFetchedAfterMount && result.isSuccess));
  return { data: available ? result.data : undefined, error: enabled && result.error ? String(result.error) : "", retry };
}
export function QueryStatus({ query }: { query: { data: unknown; error: string; retry: () => void } }) {
  const t = useTranslation();
  if (query.error) return <StatusBanner tone="danger" title={t("读取失败：") + t(query.error)}
    action={<ShadcnButton size="sm" type="button" onClick={query.retry}>{t("重试")}</ShadcnButton>} />;
  return query.data === undefined ? <StatusBanner title={t("加载中……")} /> : null;
}
