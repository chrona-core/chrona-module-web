import { createHash } from "node:crypto";
import { join } from "node:path";
import { importMap, runtimeImports } from "./runtime-map";

const bootScript = 'try{const m=document.querySelector(\'meta[name="color-scheme"]\'),t=localStorage.getItem("chrona.theme");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;if(m)m.content=t}const l=localStorage.getItem("chrona.web.language");document.documentElement.lang=l==="zh-CN"||l==="en"?l:(navigator.languages||[]).some(x=>/^zh\\b/i.test(x))?"zh-CN":"en"}catch{}';
const scripts = new Set(["/runtime/main.js", ...Object.values(runtimeImports)]);
const importMapHash = createHash("sha256").update(importMap).digest("base64");
const bootScriptHash = createHash("sha256").update(bootScript).digest("base64");
const headers = { "cache-control": "no-cache", "x-content-type-options": "nosniff", "referrer-policy": "same-origin",
  "content-security-policy": `default-src 'self'; script-src 'self' blob: 'sha256-${importMapHash}' 'sha256-${bootScriptHash}'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; frame-src blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'` };

export function webAssets(root: string) {
  const tags = new Map<string, string>();
  return async (request: Request) => {
    const path = new URL(request.url).pathname;
    const chunk = /^\/runtime\/chunk-([A-Za-z0-9]+)\.js$/.exec(path);
    const script = scripts.has(path) || !!chunk;
    const style = path === "/style.css";
    const name = script || style ? path.slice(1) : "index.html";
    const file = Bun.file(join(root, name));
    if (!(await file.exists())) return new Response("Not found", { status: 404 });
    const body = name === "index.html" ? (await file.text()).replace("<!--CHRONA_IMPORT_MAP-->", `<script type="importmap">${importMap}</script>`) : file;
    const mime = script ? "text/javascript" : style ? "text/css" : "text/html";
    const output = new Headers({ ...headers, "content-type": `${mime}; charset=utf-8` });
    if (script || style) {
      let tag = tags.get(path);
      if (!tag) {
        tag = `"${chunk?.[1] ?? createHash("sha256").update(await file.bytes()).digest("hex")}"`;
        tags.set(path, tag);
      }
      if (chunk) output.set("cache-control", "public, max-age=31536000, immutable");
      output.set("etag", tag);
      if (request.headers.get("if-none-match")?.split(/,\s*/).includes(tag)) return new Response(null, { status: 304, headers: output });
    }
    return new Response(request.method === "HEAD" ? null : body, { headers: output });
  };
}
