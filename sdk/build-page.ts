import { realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { parse } from "es-module-lexer/js";
import { importedNames, inlineReact, pageCustomCssLimit, pageJavascriptLimit, runtimeImports } from "../runtime-map";


type VendorImports = Readonly<Record<string, readonly string[]>>;
const vendorSpecifier = /^(?:@[\w-][\w.-]*\/)?[\w-][\w.-]*(?:\/[\w-][\w.-]*)*$/;
const exportName = /^(?:[$A-Z_a-z][$\w]*|\*)$/;
const javascriptLoaders = new Set(["js", "jsx", "ts", "tsx"]);
const browserBuild = { format: "esm", target: "browser", minify: true,
  external: Object.keys(runtimeImports), define: { "process.env.NODE_ENV": '"production"' } } as const;

const vendorEntry = (index: number) => `vendor-${index}.js`;

export async function buildChronaVendorJavascript(root: string, imports: VendorImports): Promise<Record<string, string>> {
  const entries = Object.entries(imports).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  if (!entries.length) return {};
  if (!await Bun.file(join(root, "bun.lock")).exists()) throw new Error("Vendor JavaScript requires bun.lock");
  const { dependencies, devDependencies, chronaPageSharedChunks } = await Bun.file(join(root, "package.json")).json();
  const dependencyRoot = join(await realpath(root), "node_modules") + "/";
  const files: Record<string, string> = {};
  for (const [index, [specifier, names]] of entries.entries()) {
    const packageName = specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
    const version = dependencies?.[packageName] ?? devDependencies?.[packageName];
    if (!vendorSpecifier.test(specifier) || Object.hasOwn(runtimeImports, specifier) ||
        typeof version !== "string" || !/^(?:npm:(?:@[\w.-]+\/)?[\w.-]+@)?[~^<>=*\dA-Za-z][\w.+~^<>=* |\-]*$/.test(version) ||
        !Array.isArray(names) || !names.length || names.some(name => typeof name !== "string" || !exportName.test(name)) ||
        new Set(names).size !== names.length || names.includes("*") && names.length !== 1) {
      throw new Error(`Invalid vendor JavaScript declaration: ${specifier}`);
    }
    const path = await realpath(Bun.resolveSync(specifier, root));
    if (!path.startsWith(dependencyRoot)) throw new Error(`Vendor JavaScript must resolve inside node_modules: ${specifier}`);
    const binding = names[0] === "*" ? "*" : `{ ${names.join(", ")} }`;
    files[join(root, vendorEntry(index))] = `export ${binding} from ${JSON.stringify(specifier)};`;
  }
  // Split shared modules once. CodeMirror extensions and the view require identical state classes.
  const result = await Bun.build({ ...browserBuild, entrypoints: Object.keys(files), files, root,
    splitting: chronaPageSharedChunks === true && entries.length > 1, naming: { entry: "[name].js", chunk: "chunk-[hash].js" } });
  if (!result.success || result.outputs.some(output => !['entry-point', 'chunk'].includes(output.kind) || !javascriptLoaders.has(output.loader))) {
    throw new AggregateError(result.logs, "Vendor JavaScript must build to browser modules");
  }
  const names = new Map(result.outputs.filter(o => o.kind === 'chunk').map(o => basename(o.path)).sort()
    .map((name, index) => [name, vendorEntry(entries.length + index)]));
  return Object.fromEntries(await Promise.all(result.outputs.map(async output => {
    const name = basename(output.path);
    const source = (await output.text()).replace(/"\.\/(chunk-[\w-]+\.js)"/g, (original, chunk) =>
      names.has(chunk) ? JSON.stringify('./' + names.get(chunk)) : original);
    return [names.get(name) ?? name, source];
  })));
}

declare const CHRONA_RUNTIME_EXPORTS: string;
// The published builder travels alone in the catalog. Keep the icon inventory compressed.
const runtimeExports: Record<string, string[]> | undefined = typeof CHRONA_RUNTIME_EXPORTS === "undefined" ? undefined :
  JSON.parse(new TextDecoder().decode(Bun.gunzipSync(Buffer.from(CHRONA_RUNTIME_EXPORTS, "base64"))));
function checkRuntimeImports(source: string) {
  if (!runtimeExports) return;
  const [imports] = parse(source);
  for (const item of imports) {
    if (item.d !== -1 || !item.n || !Object.hasOwn(runtimeExports, item.n)) continue;
    const exports = runtimeExports[item.n]!;
    const missing = importedNames(source.slice(item.ss, item.s - 1)).filter(name => !exports.includes(name));
    if (missing.length) throw new Error(`${item.n} does not export ${missing.join(", ")}`);
  }
}

export async function buildChronaPage({ entry, module, css, vendorStyles = [], vendorRoot }: {
  entry: string; module: string; css?: string; vendorStyles?: readonly string[]; vendorRoot?: string;
}) {
  if (!/^[a-z][a-z0-9-]{0,40}$/.test(module)) throw new Error("Invalid Chrona module name");
  const root = vendorRoot === undefined ? undefined : resolve(vendorRoot);
  const vendorImports: VendorImports = root ? (await Bun.file(join(root, "package.json")).json()).chronaPageVendorJavascript : {};
  if (!vendorImports || typeof vendorImports !== "object" || Array.isArray(vendorImports)) throw new Error("Declare chronaPageVendorJavascript in package.json");
  const vendorPaths = new Map(Object.keys(vendorImports).sort().map((specifier, index) => [specifier, `./${vendorEntry(index)}`]));
  const result = await Bun.build({ ...browserBuild, entrypoints: [entry], plugins: root ? [{ name: "chrona-page-vendor", setup(build) {
    build.onResolve({ filter: /^[\w@-]/ }, ({ path, kind }) => {
      if ((kind as string) === "entry-point" || Object.hasOwn(runtimeImports, path) || path.endsWith(".css")) return;
      const output = vendorPaths.get(path);
      if (!output) throw new Error(`Undeclared page dependency: ${path}`);
      if (kind === "require-call") throw new Error(`Import vendor JavaScript with ESM: ${path}`);
      return { path: output, external: true };
    });
  } }] : [] });
  if (!result.success) throw new AggregateError(result.logs, "Cannot build Chrona page");
  const javascript = await result.outputs.find(output => output.kind === "entry-point")!.text();
  const styles = await Promise.all(result.outputs.filter(output => output.loader === "css").map(output => output.text()));
  if (css) styles.push(css);
  const source = new Bun.Transpiler({ loader: "js" }).scan(javascript);
  const allowed = new Set([...Object.keys(runtimeImports), ...vendorPaths.values()]);
  if (!source.exports.includes("default") || source.imports.some(item => !allowed.has(item.path)) || inlineReact.test(javascript)) throw new Error("Page must export a component and use declared dependencies and the shared runtime");
  if (Buffer.byteLength(javascript) > pageJavascriptLimit) throw new Error("Page JavaScript exceeds 256 KiB");
  if (styles.some(style => /@import\b/i.test(style))) throw new Error("Bundle CSS imports before scoping");
  const stylesheet = styles.join("\n").trim();
  if (Buffer.byteLength(stylesheet) > pageCustomCssLimit) throw new Error("Custom page CSS exceeds 64 KiB");
  const vendorParts = await Promise.all(vendorStyles.map(async specifier => {
    if (!/^(?:@[\w.-]+\/)?[\w-][\w.-]*\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*\.css$/.test(specifier)) throw new Error("Vendor CSS must name a package stylesheet export");
    const path = Bun.resolveSync(specifier, dirname(resolve(entry)));
    if (!isAbsolute(path) || !path.includes("/node_modules/") || !path.endsWith(".css")) throw new Error("Vendor CSS must resolve inside node_modules");
    const build = await Bun.build({ entrypoints: [path], target: "browser", minify: true });
    if (!build.success || build.outputs.length !== 1 || build.outputs[0]?.loader !== "css") throw new Error(`Vendor CSS must build as a single stylesheet: ${specifier}`);
    return build.outputs[0].text();
  }));
  const vendorCss = vendorParts.join("\n").trim();
  if (/@(?:import|scope)\b/i.test(vendorCss)) throw new Error("Bundle vendor CSS before Web applies its scope");
  const vendorJavascript = root && vendorPaths.size ? await buildChronaVendorJavascript(root, vendorImports) : undefined;
  checkRuntimeImports(javascript);
  for (const source of Object.values(vendorJavascript ?? {})) checkRuntimeImports(source);
  return { javascript, ...(stylesheet ? { css: stylesheet } : {}), ...(vendorCss ? { vendorCss } : {}), ...(vendorJavascript ? { vendorJavascript } : {}) };
}
