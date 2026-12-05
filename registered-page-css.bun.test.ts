import { expect, test } from "bun:test";

test("page builder accepts bounded CSS and rejects CSS exceeding 64 KiB", async () => {
  const { buildChronaPage } = await import("./sdk/build-page");
  const { mkdtemp, rm, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const temp = await mkdtemp(join(tmpdir(), "chrona-css-gate-"));
  try {
    const entry = join(temp, "page.tsx");
    await writeFile(entry, 'import { defineChronaPage, PageShell } from "@chrona/web-ui"; export default defineChronaPage(() => <PageShell>ok</PageShell>);');
    const css = ".a { font-size: 11px; color: #ff0000; }\n" + ".b { padding: 4px; }\n".repeat(400);
    expect((await buildChronaPage({ entry, module: "demo", css })).css).toBe(css.trim());
    await expect(buildChronaPage({ entry, module: "demo", css: css.repeat(10) })).rejects.toThrow("exceeds 64 KiB");
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
