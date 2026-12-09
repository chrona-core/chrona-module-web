import type { SystemHost } from "./system/adapter";
import type { Args, ModuleHost } from "./module-host";
import type { PageMatch } from "../extension-slots";
import { assets } from "./module-loader";
import type { RegisteredPage } from "./system/registered-pages";

export type Page = RegisteredPage & { surface?: "page" | "modal" | "inline"; match?: PageMatch; layout?: "document" | "workspace"; revision: string; hash: string; javascript?: string; css?: string; hasStyle?: boolean; hasVendorJavascript?: boolean; props: Args; tools: string[]; keyed: string[]; content?: { tool: string } };
export type Deps = Pick<ModuleHost, "navigate" | "call" | "contentUrl" | "openSettings" | "openModal" | "openModalSlot" | "closeModal" | "renderInline">;
export function registeredDeps(page: Page, web: SystemHost["web"], navigate: ModuleHost["navigate"]): Deps {
  return {
    async call<T>(tool: string, args: Args = {}) {
      if (!page.tools.includes(tool)) throw new Error(`Undeclared page tool: ${tool}`);
      const input = page.keyed.includes(tool) && args["request-key"] === undefined ? { ...args, "request-key": crypto.randomUUID() } : args;
      const result = await web("/call", { method: "POST", body: { target: `${page.module}.${tool}`, args: input, page: { module: page.module, id: page.id, revision: page.revision } } });
      const error = failure(result);
      if (error) throw new Error(error);
      return result && typeof result === "object" && "json" in result && typeof result.json === "string" ? JSON.parse(result.json) as T : result as T;
    },
    navigate,
    contentUrl(ref) {
      if (!page.content) throw new Error("Page has no content tool");
      return `${assets(page, "content")}&ref=${encodeURIComponent(ref)}`;
    },
  };
}
export function failure(result: unknown) {
  if (!result || typeof result !== "object" || !("error" in result) || result.error == null) return null;
  const error = result.error;
  return typeof error === "object" && "message" in error ? String(error.message) : String(error);
}
