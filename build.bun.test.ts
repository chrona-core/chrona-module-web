import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { browserAssets } from "./browser-assets";

const root = join(import.meta.dir, "../release/web");

test("[WEB-024] the standalone runtime includes the pinned browser SDK and every portable chunk", async () => {
  const { artifacts, build } = await Bun.file(join(root, "chrona-material.json")).json();
  expect(build.commands).toEqual([]);
  const runtime = browserAssets.filter(item => item.path.startsWith("runtime/"));
  expect(runtime.some(({ path }) => /^runtime\/chunk-[a-z0-9]+\.js$/.test(path))).toBe(true);
  const outputs = await readdir(join(root, "runtime"));
  expect(runtime.map(({ path }) => path).sort()).toEqual(outputs.map(name => "runtime/" + name).sort());
  for (const { path, sha256 } of browserAssets) {
    expect(artifacts).toContainEqual(expect.objectContaining({ path, sha256 }));
    const contents = await Bun.file(join(root, path)).bytes();
    expect(createHash("sha256").update(contents).digest("hex")).toBe(sha256);
  }
});
