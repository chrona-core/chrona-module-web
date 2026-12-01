import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SystemView } from "./pages";
import { ConfirmationProvider } from "./overlays";
import type { Deps } from "./registered-page";
import type { SystemParams } from "./system/page";
import type { SystemHost } from "./system/adapter";

export function mountSystem(element: HTMLElement, params: SystemParams, host: SystemHost, navigate: Deps["navigate"], client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const root = createRoot(element);
  root.render(<QueryClientProvider client={client}><ConfirmationProvider><SystemView params={params} host={host} navigate={navigate} /></ConfirmationProvider></QueryClientProvider>);
  return () => { root.unmount(); client.clear(); };
}
