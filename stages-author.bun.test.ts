import { expect, test } from "bun:test";
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { writeWorkspaceShims } from "../chrona-module-author/workspace-sdk";

for (const name of ["web", "mcp"]) test(`${name} stage 5/6/7 SDK author test`, async () => {
  const root = await mkdtemp("/tmp/chrona-stages567-author-");
  try {
    const source = resolve(import.meta.dir, name === "web" ? "." : "../chrona-module-mcp");
    const code = join(root, name), data = join(root, "data"), content = join(root, "content");
    await cp(source, code, {
      recursive: true,
      // Leave Web's test runner config behind so Author can generate the SDK preload config.
      filter: path => !(name === "web" && path === join(source, "bunfig.toml"))
        && !path.split("/").some(part => [".git", ".serena"].includes(part)),
    });
    const sdkDir = resolve(import.meta.dir, "../Chrona/packages/app-sdk");
    const previousSdk = process.env.CHRONA_SDK;
    process.env.CHRONA_SDK = sdkDir;
    try {
      await writeWorkspaceShims(code, { async call(target) {
        if (target === "workspace-local.calls") {
          return { declaration: await Bun.file(join(sdkDir, "calls.d.ts")).text() };
        }
        return { sdk: {
          buildPageJs: await Bun.file(resolve(import.meta.dir, "sdk/build-page.js")).text(),
          buildPageDts: await Bun.file(resolve(import.meta.dir, "sdk/build-page.d.ts")).text(),
          webUiDts: await Bun.file(resolve(import.meta.dir, "sdk/web-ui.d.ts")).text(),
        } };
      } });
    } finally {
      if (previousSdk === undefined) delete process.env.CHRONA_SDK;
      else process.env.CHRONA_SDK = previousSdk;
    }
    await mkdir(data); await mkdir(content);
    const clock = join(root, "clock.js");
    await writeFile(clock, `const RealDate = Date; const fixed = RealDate.parse("2026-11-08T00:00:00Z"); globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [fixed])); } static now() { return fixed; } };`);
    const child = Bun.spawn([process.execPath, "--no-install", "test.ts"], { cwd: code, env: { ...process.env, BUN_OPTIONS: `${process.env.BUN_OPTIONS ?? ""} --preload ${clock}`, CHRONA_MODULE: code, CHRONA_DATA: data, CHRONA_CONTENT: content, DATABASE_URL: `file:${join(root, "test.sqlite")}`, CHRONA_NOW: "2026-11-08T00:00:00Z" }, stdout: "pipe", stderr: "pipe" });
    const output = await new Response(child.stdout).text(), error = await new Response(child.stderr).text();
    expect(await child.exited, output + error).toBe(0);
  } finally { await rm(root, { recursive: true, force: true }); }
}, 120_000);
