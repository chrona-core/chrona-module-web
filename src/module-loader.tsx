import { Component, createElement, lazy, Suspense, type ComponentType, type ReactNode } from "react";
import type { Page } from "./registered-page";
import { Button } from "./controls";
import { translate as t } from "./locale";

const components = new Map<string, ComponentType>();
const styles = new Map<string, Promise<void>>();
export const pageKey = (page: Page) => `${page.moduleId}:${page.id}:${page.revision}`;
export const assets = (page: Page, kind: "source" | "style" | "content") => `/api/web/pages/${encodeURIComponent(page.module)}/${encodeURIComponent(page.id)}/${kind}?revision=${encodeURIComponent(page.revision)}`;
function styleFor(page: Page) {
  if (!page.hasStyle && !page.css) return;
  const url = assets(page, "style");
  if (!styles.has(url)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = url;
    styles.set(url, new Promise<void>((resolve, reject) => {
      link.onload = () => resolve();
      link.onerror = () => { link.remove(); styles.delete(url); reject(new Error(t("页面样式读取失败"))); };
    }));
    document.head.append(link);
  }
  return styles.get(url);
}
function pageComponent(page: Page, attempt: number) {
  const key = `${pageKey(page)}:${attempt}`;
  // Keep the same React component type after the lazy import resolves.
  const cached = components.get(key);
  if (cached) return cached;
  const component = lazy(async () => {
    const url = page.hasVendorJavascript
      ? `/api/web/pages/${encodeURIComponent(page.module)}/${encodeURIComponent(page.id)}/${encodeURIComponent(page.revision)}/source${attempt ? `?attempt=${attempt}` : ""}`
      : `${assets(page, "source")}${attempt ? `&attempt=${attempt}` : ""}`;
    const [module] = await Promise.all([import(url), styleFor(page)]);
    if (typeof module.default !== "function") throw new Error(t("页面需要默认导出 React 组件"));
    return { default: module.default };
  });
  components.set(key, component);
  return component;
}
export function PageSkeleton({ layout }: { layout?: Page["layout"] }) {
  return <div className="page-skeleton" data-layout={layout} role="status"><span>{t("正在读取应用页面……")}</span><i /><i /><i /></div>;
}
export class ModuleErrorBoundary extends Component<{ page: Page; children: (attempt: number) => ReactNode; fallback?: ReactNode }, { error: Error | null; attempt: number }> {
  state = { error: null, attempt: 0 };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) {
    console.error(JSON.stringify({ component: "web", event: "module_render_failed", page: pageKey(this.props.page), error: String(error) }));
  }
  render() {
    if (this.state.error && this.props.fallback !== undefined) return this.props.fallback;
    if (this.state.error) return <section className="ui-card" role="alert">
      <h2>{t("页面暂时无法打开")}</h2><p>{this.props.page.title}</p>
      <div className="row"><Button onClick={() => this.setState(state => ({ error: null, attempt: state.attempt + 1 }))}>{t("重试加载页面")}</Button>
        <a href={`/modules/${encodeURIComponent(this.props.page.moduleId)}`}>{t("查看应用状态")}</a></div>
    </section>;
    return this.props.children(this.state.attempt);
  }
}
export function LoadedPage({ page, attempt, fallback }: { page: Page; attempt: number; fallback?: ReactNode }) {
  return <Suspense fallback={fallback === undefined ? <PageSkeleton layout={page.layout} /> : fallback}>{createElement(pageComponent(page, attempt))}</Suspense>;
}
