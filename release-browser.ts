import { createHash } from "node:crypto";
import { readdir, readFile, unlink } from "node:fs/promises";
import { join, win32 } from "node:path";
import { compile, optimize } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import { parse } from "es-module-lexer/js";
import { runtimeImports } from "./runtime-map";

const root = import.meta.dirname;
const browser = await Bun.build({ entrypoints: [join(root, "src/main.tsx"), ...Object.values(runtimeImports).map(path => join(root, "src", path.slice(1).replace(/\.js$/, ".ts")))], outdir: join(root, "runtime"), naming: { entry: "[name].js", chunk: "chunk-[hash].js" }, target: "browser", format: "esm", splitting: true, minify: true, define: { "process.env.NODE_ENV": '"production"' } });
if (!browser.success) throw new AggregateError(browser.logs, "Cannot build browser runtime");
const outputNames = new Set(browser.outputs.map(output => win32.basename(output.path)));
for (const name of await readdir(join(root, "runtime"))) {
  if (/^chunk-[a-z0-9]+\.js$/.test(name) && !outputNames.has(name)) await unlink(join(root, "runtime", name));
}
const bindings = await Promise.all(Object.entries(runtimeImports).map(async ([name, path]) => {
  const [, exports] = parse(await readFile(join(root, path), "utf8"));
  return [name, exports.map(item => item.n).sort()] as const;
}));
const exportsBase64 = Buffer.from(Bun.gzipSync(Buffer.from(JSON.stringify(Object.fromEntries(bindings))))).toString("base64");
const pageSdk = await Bun.build({ entrypoints: [join(root, "sdk/build-page.ts")], target: "bun", format: "esm",
  packages: "bundle", minify: true, define: { CHRONA_RUNTIME_EXPORTS: JSON.stringify(exportsBase64) } });
if (!pageSdk.success) throw new AggregateError(pageSdk.logs, "Cannot build Web page SDK");
await Bun.write(join(root, "sdk/build-page.js"), await pageSdk.outputs[0]!.text());

const theme = await compile(await readFile(join(root, "src/tailwind.css"), "utf8"), { base: root, onDependency: () => undefined });
const classes = new Scanner({ sources: [{ base: join(root, "src"), pattern: "**/*.tsx", negated: false }] }).scan();
const utilities = optimize(theme.build(classes), { minify: true }).code.replaceAll(/#0000\b/g, "transparent");
const css = await Promise.all(["src/tokens.css", "src/base.css", "src/pages.css", "shell.css"].map(path => readFile(join(root, path), "utf8")));
await Bun.write(join(root, "style.css"), ["@layer reset, tokens, base, components, module-custom, utilities;", ...css, utilities].join("\n"));

const files = ["index.html", "sdk/build-page.js", "sdk/build-page.d.ts", "sdk/web-ui.d.ts", "style.css",
  ...[...outputNames].sort().map(name => "runtime/" + name)];
const assets = await Promise.all(files.map(async path => ({ path,
  sha256: createHash("sha256").update(await readFile(join(root, path))).digest("hex") })));
await Bun.write(join(root, "browser-assets.ts"), "export const browserAssets = " + JSON.stringify(assets, null, 2) + ";\n");
