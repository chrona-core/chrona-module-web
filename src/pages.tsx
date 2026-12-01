import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { failure, type Deps } from "./registered-page";
import { systemCall, type SystemHost } from "./system/adapter";
import { SystemContext } from "./system/action";
import { SystemPage, type SystemParams } from "./system/page";
export function SystemView({ params, host, navigate, children }: { params: SystemParams; host: SystemHost; navigate: Deps["navigate"]; children?: ReactNode }) {
  return <SystemProviders host={host}><div className="system-page"><SystemPage params={params} />{children}</div></SystemProviders>;
}
export function SystemProviders({ host, children }: { host: SystemHost; children: ReactNode }) {
  const client = useQueryClient();
  const call = systemCall(host);
  return (
      <SystemContext.Provider
        value={{
          call: async (tool, args) => {
            const result = await call(`$web.${tool}`, args), error = failure(result);
            if (error) throw new Error(error);
            return result;
          },
          refresh: () => { void client.invalidateQueries({ queryKey: ["system"] }); },
        }}
      >
        {children}
      </SystemContext.Provider>
  );
}
