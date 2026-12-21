import { Component, createElement, lazy, Suspense, useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import type { Page } from "./registered-page";
import { Button } from "./controls";
import { diagnosticsHref } from "./system/module-status";
import { translate as t } from "./locale";

const components = new Map<string, ComponentType>();
const importAttempts = new Map<string, number>();
const styles = new Map<string, { link: HTMLLinkElement; ready: Promise<void>; mounts: number }>();
export const pageKey = (page: Page) => `${page.moduleId}:${page.id}:${page.revision}`;
export const assets = (page: Page, kind: "source" | "style" | "content" | "file") => `/api/web/pages/${encodeURIComponent(page.module)}/${encodeURIComponent(page.id)}/${kind}?revision=${encodeURIComponent(page.revision)}`;
function retainStyle(url: string) {
  let style = styles.get(url);
  if (!style) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = url;
    const ready = new Promise<void>((resolve, reject) => {
      link.onload = () => resolve();
      link.onerror = () => reject(new Error(t("页面样式读取失败")));
    });
    style = { link, ready, mounts: 0 };
    styles.set(url, style);
    document.head.append(link);
  }
  style.mounts++;
  return { ready: style.ready, release() {
    if (--style.mounts === 0) { style.link.remove(); styles.delete(url); }
  } };
}
function sourceUrl(page: Page, sequence = 0) {
  return page.hasVendorJavascript
    ? `/api/web/pages/${encodeURIComponent(page.module)}/${encodeURIComponent(page.id)}/${encodeURIComponent(page.revision)}/source${sequence ? `?attempt=${sequence}` : ""}`
    : `${assets(page, "source")}${sequence ? `&attempt=${sequence}` : ""}`;
}
// Only prepare registered assets. File reads still start on user selection.
export function prepareWorkspace(page: Page) {
  const key = pageKey(page) + ':0';
  // Import the dependency graph too. A modulepreload alone can leave vendor requests until first click.
  if (!components.has(key)) {
    const loading = loadComponent(page, key);
    components.set(key, lazy(() => loading));
    void loading.then(module => components.set(key, module.default), () => {});
  }
  const style = page.hasStyle || page.css ? retainStyle(assets(page, 'style')) : undefined;
  let released = false;
  function release() {
    if (released) return;
    released = true;
    style?.release();
  }
  void style?.ready.catch(release);
  return release;
}
function pageComponent(page: Page, attempt: number) {
  const revision = pageKey(page), key = `${revision}:${attempt}`;
  // Keep the same React component type after the lazy import resolves.
  const cached = components.get(key);
  if (cached) return cached;
  const component = lazy(() => loadComponent(page, key));
  components.set(key, component);
  return component;
}
async function loadComponent(page: Page, key: string) {
  const revision = pageKey(page);
  const sequence = importAttempts.get(revision) ?? 0;
  importAttempts.set(revision, sequence + 1);
  const url = sourceUrl(page, sequence);
  try {
    const module = await import(url);
    if (typeof module.default !== 'function') throw new Error(t('页面需要默认导出 React 组件'));
    return { default: module.default };
  } catch (error) {
    components.delete(key);
    throw error;
  }
}
export function PageSkeleton({ layout }: { layout?: Page["layout"] }) {
  return <div className="page-skeleton" data-layout={layout} role="status"><span>{t("正在读取应用页面……")}</span><i /><i /><i /></div>;
}
export class ModuleErrorBoundary extends Component<{ page: Page; recover?: (retry: () => void) => ReactNode; children: (attempt: number) => ReactNode; fallback?: ReactNode }, { error: Error | null; attempt: number }> {
  state = { error: null, attempt: 0 };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) {
    console.error(JSON.stringify({ component: "web", event: "module_render_failed", page: pageKey(this.props.page), error: String(error) }));
  }
  render() {
    if (this.state.error && this.props.fallback !== undefined) return this.props.fallback;
    if (this.state.error && this.props.recover) return this.props.recover(() => this.setState(state => ({ error: null, attempt: state.attempt + 1 })));
    if (this.state.error) return <section className="ui-card" role="alert">
      <h2>{t("页面暂时无法打开")}</h2><p>{this.props.page.title}</p>
      <div className="row"><Button onClick={() => this.setState(state => ({ error: null, attempt: state.attempt + 1 }))}>{t("重试加载页面")}</Button>
        <a href={diagnosticsHref(this.props.page.moduleId)}>{t("查看诊断")}</a></div>
    </section>;
    return this.props.children(this.state.attempt);
  }
}
export function LoadedPage({ page, attempt, fallback }: { page: Page; attempt: number; fallback?: ReactNode }) {
  const component = useMemo(() => pageComponent(page, attempt), [pageKey(page), attempt]);
  const styleUrl = page.hasStyle || page.css ? assets(page, "style") : undefined;
  const [style, setStyle] = useState<{ url: string; attempt: number; error?: Error }>();
  useEffect(() => {
    if (!styleUrl) return;
    const resource = retainStyle(styleUrl);
    let mounted = true;
    void resource.ready.then(() => { if (mounted) setStyle({ url: styleUrl, attempt }); }, error => {
      if (mounted) setStyle({ url: styleUrl, attempt, error });
    });
    return () => { mounted = false; resource.release(); };
  }, [styleUrl, attempt]);
  const loading = fallback === undefined ? <PageSkeleton layout={page.layout} /> : fallback;
  if (styleUrl) {
    if (style?.url !== styleUrl || style.attempt !== attempt) return loading;
    if (style.error) throw style.error;
  }
  return <Suspense fallback={loading}>{createElement(component)}</Suspense>;
}
