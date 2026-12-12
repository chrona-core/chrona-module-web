import { createHash } from "node:crypto";
import { lstat, readdir, readFile, unlink } from "node:fs/promises";
import { join, win32 } from "node:path";
import { compile, optimize } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import { runtimeImports } from "./runtime-map";
// This build script is part of the exported source: it must run without the Chrona repository.
// The release packager validates the generated record against the shared host contract.
const MODULE_MATERIAL_FILE = "chrona-material.json", MODULE_SOURCE_MAX_BYTES = 2 * 1024 * 1024;
function isModuleMaterialPath(path: string) {
  return path.length <= 1024 && !/[\\\\:\p{Cc}]/u.test(path) && !path.split("/").some(part => !part || part === "." || part === ".." || part === ".git");
}

// Helper-only mode deliberately leaves browser artifacts and their material record untouched.
// Its validators come from this checkout; the emitted .mjs can then travel independently.
if (process.argv[2] === "--registration-test-only") {
  if (process.argv.length !== 4) throw new Error("Usage: bun build.ts --registration-test-only /absolute/support-directory");
  const { buildRegistrationTest } = await import("./registration-test-build");
  console.log(await buildRegistrationTest(process.argv[3]!));
} else {
  await buildWeb();
}

async function buildWeb() {
  const root = import.meta.dirname;
  const browser = await Bun.build({ entrypoints: [join(root, "src/main.tsx"), ...Object.values(runtimeImports).map(path => join(root, "src", path.slice(1).replace(/\.js$/, ".ts")))], outdir: join(root, "runtime"), naming: { entry: "[name].js", chunk: "chunk-[hash].js" }, target: "browser", format: "esm", splitting: true, minify: true, define: { "process.env.NODE_ENV": '"production"' } });
  if (!browser.success) throw new AggregateError(browser.logs, "Cannot build browser runtime");
  const outputNames = new Set(browser.outputs.map(output => win32.basename(output.path)));
  for (const name of await readdir(join(root, "runtime"))) {
    if (/^chunk-[a-z0-9]+\.js$/.test(name) && !outputNames.has(name)) await unlink(join(root, "runtime", name));
  }
  const pageSdk = await Bun.build({ entrypoints: [join(root, "sdk/build-page.ts")], target: "bun", format: "esm" });
  if (!pageSdk.success) throw new AggregateError(pageSdk.logs, "Cannot build Web page SDK");
  await Bun.write(join(root, "sdk/build-page.js"), await pageSdk.outputs[0]!.text());

  const runtime = await Bun.build({ entrypoints: [join(root, "index.ts")], target: "bun", format: "esm", packages: "bundle", external: ["chrona"] });
  if (!runtime.success) throw new AggregateError(runtime.logs, "Cannot build Web runtime");
  await Bun.write(join(root, "web-runtime.js"), await runtime.outputs[0]!.text());

  const theme = await compile(await readFile(join(root, "src/tailwind.css"), "utf8"), { base: root, onDependency: () => undefined });
  const classes = new Scanner({ sources: [{ base: join(root, "src"), pattern: "**/*.tsx", negated: false }] }).scan();
  const utilities = optimize(theme.build(classes), { minify: true }).code.replaceAll(/#0000\b/g, "transparent");
  const css = await Promise.all(["src/tokens.css", "src/base.css", "src/pages.css", "shell.css"].map(path => readFile(join(root, path), "utf8")));
  await Bun.write(join(root, "style.css"), ["@layer reset, tokens, base, components, module-custom, utilities;", ...css, utilities].join("\n"));
  const artifactPaths = ["sdk/build-page.js", "style.css", "web-runtime.js", ...[...outputNames].sort().map(name => `runtime/${name}`)];
  const ignored = new Set([".git", ".pi", ".serena", "node_modules", "runtime", "pages.js", ".venv", ".chrona", "test-results"]);
  const source: string[] = [];
  let sourceBytes = 0;
  async function collectSource(relative = "") {
    for (const entry of await readdir(join(root, relative), { withFileTypes: true })) {
      if (!relative && entry.name.endsWith(".browser-test.ts")) continue; // Browser fixtures run from the workspace.
      if (relative === "integration" && entry.name === "desktop-demo") continue; // The demo has its own module material.
      if (!relative && (ignored.has(entry.name) || entry.name === MODULE_MATERIAL_FILE)) continue;
      const path = relative ? `${relative}/${entry.name}` : entry.name;
      if (artifactPaths.includes(path)) continue;
      if (!isModuleMaterialPath(path)) throw new Error(`Unsafe Web material path: ${path}`);
      if (entry.isDirectory()) await collectSource(path);
      else if (entry.isFile()) {
        source.push(path);
        sourceBytes += (await lstat(join(root, path))).size;
      } else throw new Error(`Web material must contain regular files and directories only: ${path}`);
    }
  }
  await collectSource();
  const artifacts = [];
  for (const path of artifactPaths) {
    const bytes = await readFile(join(root, path)), stat = await lstat(join(root, path));
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Unsafe Web artifact: ${path}`);
    artifacts.push({ path, sha256: createHash("sha256").update(bytes).digest("hex"), executable: !!(stat.mode & 0o111) });
  }
  if (!source.includes("module.json") || source.length > 199) throw new Error("Invalid Web source selection");
  const record = {
    schema: 1, source: source.sort((a, b) => a.localeCompare(b)), artifacts,
    build: { commands: ["bun run build.ts"], toolchain: `Bun ${Bun.version}`, target: "browser" },
  };
  const bytes = JSON.stringify(record, null, 2) + "\n";
  if (sourceBytes + Buffer.byteLength(bytes) > MODULE_SOURCE_MAX_BYTES) throw new Error("Web source and material record exceed 2 MiB");
  await Bun.write(join(root, MODULE_MATERIAL_FILE), bytes);
}
