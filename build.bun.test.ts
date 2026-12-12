import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const root = import.meta.dir;

test("Web keeps generated chunks and records portable paths when Bun reports Windows output paths", async () => {
  const fixture = await mkdtemp(join(tmpdir(), "chrona-web-build-"));
  try {
    const { source } = await Bun.file(join(root, "chrona-material.json")).json() as { source: string[] };
    for (const path of source) {
      const destination = join(fixture, path);
      await mkdir(dirname(destination), { recursive: true });
      await copyFile(join(root, path), destination);
    }
    await symlink(await realpath(join(root, "node_modules")), join(fixture, "node_modules"), "junction");
    await mkdir(join(fixture, ".pi"));
    await writeFile(join(fixture, ".pi", "mcp.json"), "{}");
    await mkdir(join(fixture, "runtime"));
    await writeFile(join(fixture, "runtime", "chunk-obsolete.js"), "export {};");
    const preload = join(fixture, ".windows-output-paths.ts");
    await writeFile(preload, `const build = Bun.build;
Bun.build = async options => {
  const result = await build(options);
  if (options.outdir) {
    for (const output of result.outputs) {
      Object.defineProperty(output, "path", { value: output.path.replaceAll("/", "\\\\") });
    }
  }
  return result;
};
`);
    const command = [process.execPath, "--preload", preload, "build.ts"];
    const build = Bun.spawnSync(command, { cwd: fixture, stderr: "pipe" });
    expect({ code: build.exitCode, stderr: build.stderr.toString() }).toEqual({ code: 0, stderr: "" });

    const { source: inputs, artifacts } = await Bun.file(join(fixture, "chrona-material.json")).json() as {
      source: string[]; artifacts: { path: string; sha256: string }[];
    };
    expect(inputs).not.toContain(".pi/mcp.json");
    const runtime = artifacts.filter(({ path }) => path.startsWith("runtime/"));
    expect(runtime.some(({ path }) => /^runtime\/chunk-[a-z0-9]+\.js$/.test(path))).toBe(true);
    const outputs = await readdir(join(fixture, "runtime"));
    expect(outputs).not.toContain("chunk-obsolete.js");
    expect(runtime.map(({ path }) => path).sort()).toEqual(outputs.map(name => `runtime/${name}`).sort());
    for (const { path, sha256 } of runtime) {
      const contents = await Bun.file(join(fixture, path)).arrayBuffer();
      expect(sha256).toBe(createHash("sha256").update(Buffer.from(contents)).digest("hex"));
    }
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
}, 30_000);
