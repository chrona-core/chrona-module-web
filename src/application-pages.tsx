import { useMemo, useRef, type ReactNode } from "react";
import { LoadedPage, ModuleErrorBoundary, pageKey } from "./module-loader";
import { ModuleHostProvider } from "./module-host";
import { OverlayContainer } from "./overlay-container";
import type { Deps, Page } from "./registered-page";
import { additiveInlineSlots, matchesInlineSlot, type InlineInput } from "../extension-slots";

export function PageView({ page, deps, fallback, loadingFallback = fallback }: { page: Page; deps: Deps; fallback?: ReactNode; loadingFallback?: ReactNode }) {
  const scopedHost = useMemo(() => ({ ...deps, module: page.module, moduleId: page.moduleId, id: page.id, hash: page.hash, revision: page.revision, props: page.props }), [page, deps]);
  const container = useRef<HTMLDivElement>(null);
  return <div ref={container} className="chrona-app-surface" data-chrona-app={page.module} data-layout={page.layout} data-chrona-surface={page.surface} data-chrona-revision={page.revision}>
    <OverlayContainer.Provider value={container}>
      <ModuleHostProvider value={scopedHost}><ModuleErrorBoundary key={pageKey(page)} page={page} fallback={fallback}>
        {attempt => <LoadedPage page={page} attempt={attempt} fallback={loadingFallback} />}
      </ModuleErrorBoundary></ModuleHostProvider>
    </OverlayContainer.Provider>
  </div>;
}

export function renderInlineSlot(pages: Page[] | undefined, input: InlineInput, fallback: ReactNode, deps: (page: Page) => Deps) {
  const matches = pages?.filter(page => matchesInlineSlot(page.match, input)) ?? [];
  const render = (page: Page, unavailable: ReactNode) => <PageView key={pageKey(page)}
    page={{ ...page, props: { ...page.props, input } }} fallback={unavailable} deps={deps(page)} />;
  if (additiveInlineSlots.some(slot => slot === input.slot)) {
    return <>{fallback}{matches.sort((a, b) => a.module.localeCompare(b.module, "en") || a.id.localeCompare(b.id, "en"))
      .map(page => render(page, null))}</>;
  }
  return matches.length === 1 ? render(matches[0]!, fallback) : fallback;
}
