import type { SystemHost } from "./system/adapter";
import { WebRequestError, type Args, type ModuleHost, type ModuleRoute } from "./module-host";
import { assets } from "./module-loader";
import type { RegisteredPage } from "./system/registered-pages";

export type Page = RegisteredPage & { surface?: "page" | "modal" | "inline"; layout?: "document" | "workspace"; revision: string; hash: string; javascript?: string; css?: string; hasStyle?: boolean; hasVendorJavascript?: boolean; props: Args; tools: string[]; keyed: string[]; reads?: string[]; content?: { tool: string }; transfer?: { tool: string } };
export type Deps = Pick<ModuleHost, "navigate" | "route" | "call" | "contentUrl" | "fileUrl" | "uploadFile" | "openSettings" | "openModal" | "openModalSlot" | "closeModal" | "renderSidebar" | "fileHandlers" | "renderInline" | "chatActions" | "offerDraftText">;
export function registeredRoute(url: URL, root: string, navigate: ModuleHost["navigate"]): ModuleRoute {
  const segments = url.pathname.slice(root.length).split("/").filter(Boolean).map(segment => {
    try { return decodeURIComponent(segment); }
    catch (error) {
      console.error(JSON.stringify({ component: "web", event: "invalid_module_subroute", error: String(error) }));
      return segment;
    }
  });
  const query = url.searchParams;
  return { segments, query, navigate(next, options) {
    if (next.some(segment => !segment || segment === "." || segment === ".." || /[/\\\p{Cc}]/u.test(segment))) {
      throw new Error("Invalid module subroute segment");
    }
    const path = [root, ...next.map(encodeURIComponent)].join("/");
    const search = (options?.query ?? query).toString();
    const destination = `${path}${search ? `?${search}` : ""}${url.hash}`;
    if (destination !== url.pathname + url.search + url.hash) navigate(destination, options?.replace);
  } };
}

export function registeredDeps(page: Page, web: SystemHost["web"], navigate: ModuleHost["navigate"]): Deps {
  function fileUrl(ref: string, download = false) {
    if (!page.transfer) throw new Error("Page has no file transfer tool");
    return `${assets(page, "file")}&${new URLSearchParams({ ref, ...(download && { download: "1" }) })}`;
  }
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
    fileUrl,
    async uploadFile<T>(ref: string, file: File, signal?: AbortSignal) {
      const response = await fetch(`${fileUrl(ref)}&${new URLSearchParams({ name: file.name })}`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": file.type || "application/octet-stream" },
        body: file, signal,
      });
      if (!response.ok) {
        const error = await response.json().catch(reason => {
          console.error(JSON.stringify({ component: "web", event: "upload_error_response_invalid", error: String(reason) }));
          return {};
        });
        throw new WebRequestError(error.message ?? `File upload failed (${response.status})`, response.status, error.code);
      }
      return await response.json() as T;
    },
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
