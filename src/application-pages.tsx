import { useMemo, type ReactNode } from "react";
import { LoadedPage, ModuleErrorBoundary, pageKey } from "./module-loader";
import { ModuleHostProvider } from "./module-host";
import type { Deps, Page } from "./registered-page";

export function PageView({ page, deps, fallback }: { page: Page; deps: Deps; fallback?: ReactNode }) {
  const scopedHost = useMemo(() => ({ ...deps, module: page.module, moduleId: page.moduleId, id: page.id, hash: page.hash, revision: page.revision, props: page.props }), [page, deps]);
  return <div className="chrona-app-surface" data-chrona-app={page.module} data-layout={page.layout} data-chrona-revision={page.revision}>
    <ModuleHostProvider value={scopedHost}><ModuleErrorBoundary key={pageKey(page)} page={page} fallback={fallback}>
      {attempt => <LoadedPage page={page} attempt={attempt} fallback={fallback} />}
    </ModuleErrorBoundary></ModuleHostProvider>
  </div>;
}
