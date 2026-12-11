import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "es-module-lexer/js";
import { z } from "zod";

export const resourceDigest = z.string().regex(/^[a-f0-9]{64}$/);
export const vendorJavascriptFile = /^vendor-(?:0|[1-9]\d*)\.js$/;
export const pageResources = z.strictObject({
  javascript: resourceDigest, css: resourceDigest.optional(), vendorCss: resourceDigest.optional(),
  vendorJavascript: z.record(z.string().regex(vendorJavascriptFile), resourceDigest).optional(),
});
type Resources = {
  javascript: string; css?: string; vendorCss?: string; vendorJavascript?: Record<string, string>;
};
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
export const vendorBundle = (vendors: Record<string, string>) => digest(JSON.stringify(Object.entries(vendors).sort(([a], [b]) => a.localeCompare(b))));

export function createPageResources(dataDir: string) {
  const directory = join(dataDir, "page-resources");
  const path = (hash: string) => join(directory, hash);
  async function store(text: string) {
    const hash = digest(text), target = path(hash);
    if (await Bun.file(target).exists()) return hash;
    const temporary = `${target}.${crypto.randomUUID()}`;
    try {
      await writeFile(temporary, text, { flag: "wx", mode: 0o600 });
      await rename(temporary, target);
    } finally { await rm(temporary, { force: true }); }
    return hash;
  }
  const read = (hash: string) => readFile(path(hash), "utf8");
  async function map(input: Resources, resource: (value: string) => Promise<string>): Promise<Resources> {
    const [javascript, css, vendorCss, vendorJavascript] = await Promise.all([
      resource(input.javascript), input.css === undefined ? undefined : resource(input.css),
      input.vendorCss === undefined ? undefined : resource(input.vendorCss),
      input.vendorJavascript && Promise.all(Object.entries(input.vendorJavascript).map(async ([name, value]) => [name, await resource(value)] as const)),
    ]);
    return { javascript, ...(css === undefined ? {} : { css }), ...(vendorCss === undefined ? {} : { vendorCss }),
      ...(vendorJavascript && { vendorJavascript: Object.fromEntries(vendorJavascript) }) };
  }
  return {
    async store(input: Resources) {
      await mkdir(directory, { recursive: true });
      return map(input, store);
    },
    read,
    readAll: (resources: Resources) => map(resources, read),
  };
}

export function shareVendorImports(javascript: string, vendors: Record<string, string>) {
  const bundle = vendorBundle(vendors);
  const [imports] = parse(javascript);
  for (const { n, d, s, e } of imports.toReversed()) {
    const name = n?.startsWith("./") && n.slice(2);
    if (!name || !Object.hasOwn(vendors, name)) continue;
    const url = `/api/web/page-vendors/${bundle}/${name}`;
    javascript = javascript.slice(0, s) + (d < 0 ? url : JSON.stringify(url)) + javascript.slice(e);
  }
  return javascript;
}
