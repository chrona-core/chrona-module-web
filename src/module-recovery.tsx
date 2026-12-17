import { useEffect, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient, type Query } from "@tanstack/react-query";
import { useTranslation } from "./locale";
import { WebRequestError } from "./module-host";
import type { Page } from "./registered-page";
import { dirty, useDirty } from "./router";
import type { SystemHost } from "./system/adapter";
import type { App } from "./system/detail-types";
import { diagnosticsHref, moduleStatus, statusHref, timestamp } from "./system/module-status";
import { Button, StatusBanner } from "./ui";

function belongs(query: Query, page: Page) {
  const [scope, id, version] = query.queryKey;
  return scope === "chrona-module" && id === page.moduleId && version === page.hash ||
    scope === "system" && id === "module-settings" && (version as { id?: string })?.id === page.moduleId;
}

export function safeModuleRead(page: Page, key: readonly unknown[]) {
  const tool = String(key[3]), args = key[4];
  if (args && typeof args === "object" && Object.hasOwn(args, "request-key")) return false;
  return !!page.reads?.includes(tool) && !page.keyed.includes(tool);
}

export function allowReadRetry(page: Page, key: readonly unknown[], error: unknown) {
  if (!(error instanceof WebRequestError) || error.code === "unknown") return false;
  if (error.status < 500 && error.status !== 403 && error.code !== "page_revision_changed") return false;
  if (key[0] === "system") return key[1] === "module-settings";
  return safeModuleRead(page, key);
}

export function ModuleRecovery({ name, page, host, pinned, loading, inventoryError, retryLoad }: {
  name: string; page?: Page; retryLoad?: () => void; host: SystemHost; pinned: boolean; loading: boolean; inventoryError: boolean;
}) {
  const t = useTranslation();
  const client = useQueryClient(), cache = client.getQueryCache();
  const unsaved = useDirty();
  const failure = useSyncExternalStore(listener => cache.subscribe(listener), () => page && cache.findAll({
    predicate: query => belongs(query, page) && query.isActive() && query.state.status === "error" &&
      query.state.error instanceof WebRequestError && (query.state.error.status >= 500 || query.state.error.status === 403 || query.state.error.code === "page_revision_changed"),
  })[0]);
  const [retrying, setRetrying] = useState(false);
  const visible = !loading && (!page || !!retryLoad || pinned || !!failure || inventoryError || retrying);
  const status = useQuery({ queryKey: ["system", "modules", {}], enabled: visible, staleTime: 0,
    queryFn: () => host.web("/modules") as Promise<App[]>, refetchInterval: visible ? 5_000 : false });
  const app = status.data?.find(item => item.name === name && (!page || page.moduleId === item.id));
  const summary = app && moduleStatus(app);
  const [attempt, setAttempt] = useState(0);
  const reconnect = async (manual = false) => {
    if (dirty()) return;
    setRetrying(true);
    try {
      await client.invalidateQueries({ queryKey: ["system", "pages"] });
      if (!page || dirty()) return;
      if (retryLoad) {
        if (manual) retryLoad();
        return;
      }
      await client.refetchQueries({ type: "active", predicate: query => belongs(query, page) &&
        !!allowReadRetry(page, query.queryKey, query.state.error) });
    } finally { setRetrying(false); }
  };
  useEffect(() => {
    if (!visible) { setAttempt(0); return; }
    if (retrying || unsaved || attempt >= 3 || app?.status === "paused") return;
    const timer = window.setTimeout(() => { void reconnect(); setAttempt(value => value + 1); }, [2000, 5000, 10000][attempt]);
    return () => window.clearTimeout(timer);
  }, [visible, retrying, unsaved, attempt, app?.status, page?.revision]);
  if (loading) return <div role="status">{t("加载中……")}</div>;
  if (!visible) return null;
  function notice() {
    if (retryLoad) return t("页面暂时无法打开");
    if (retrying) return t("正在重新连接");
    if (pinned) return t("应用已更新，请先保存修改。");
    if (inventoryError) return t("应用目录读取失败");
    if (failure) return t("读取失败：") + String(failure.queryKey[1] === "module-settings" ? t("设置") : failure.queryKey[3]);
    return name === "chat" ? t("Chat 暂不可用") : t("该应用页面尚未登记或暂不可用。");
  }
  return <div className="module-recovery">
    <StatusBanner tone={summary?.updating ? "info" : "danger"} title={notice()} action={<>
      <Button size="sm" variant="outline" disabled={unsaved || retrying} onClick={() => { void reconnect(true); void status.refetch(); }}>{t(retryLoad ? "重试加载页面" : "重新连接")}</Button>
      {app && <a href={diagnosticsHref(app.id)}>{t("查看诊断")}</a>}
      <a href={statusHref}>{t("运行状态")}</a>
      {!page && <a href="/apps">{t("检查应用")}</a>}
    </>}>
      {status.isError ? t("状态读取失败") : summary && [name, summary.label, summary.at && timestamp(summary.at)].filter(Boolean).join(" · ")}
      {unsaved ? !pinned && t("请先保存修改再重新连接。") : !retrying && attempt < 3 && app?.status !== "paused" && t(retryLoad ? "将自动检查页面更新。" : "将自动尝试重新连接。")}
    </StatusBanner>
  </div>;
}
