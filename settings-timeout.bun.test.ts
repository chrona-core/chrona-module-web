import { join } from "node:path";
import { expect, test, viewports } from "./browser-test.fixture";

test("[WEB-043] [WEB-083] global Settings saves and clears the optional task timeout and timer interval across viewports", async ({ context }) => {
  const bundle = await Bun.build({ entrypoints: [join(import.meta.dir, "src/settings-timeout.browser-test.tsx")], target: "browser", minify: true, define: { "process.env.NODE_ENV": '"production"' } });
  expect(bundle.success).toBe(true);
  const [script, base, primitives, shell] = await Promise.all([
    bundle.outputs[0]!.text(), Bun.file(join(import.meta.dir, "style.css")).text(),
    Bun.file(join(import.meta.dir, "src/pages.css")).text(), Bun.file(join(import.meta.dir, "shell.css")).text(),
  ]);
  const style = `${base.split("/* Shared renderer primitives:")[0]!.split("/* Web shell theme:")[0]}\n${primitives}\n${shell}`;
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: request => {
    const path = new URL(request.url).pathname;
    if (path === "/test.js") return new Response(script, { headers: { "content-type": "text/javascript" } });
    if (path === "/style.css") return new Response(style, { headers: { "content-type": "text/css" } });
    return new Response('<!doctype html><html lang="zh"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><script type="module" src="/test.js"></script></body></html>', { headers: { "content-type": "text/html" } });
  } });
  try {
    for (const viewport of viewports) {
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(String(error)));
      try {
        await page.setViewportSize(viewport);
        await page.addInitScript(() => localStorage.setItem("chrona.web.language", "zh-CN"));
        await page.goto(server.url.href);
        await page.waitForFunction(() => "timeoutSettingsTest" in window);
        const checks = await page.evaluate(() => (window as unknown as { timeoutSettingsTest: { run: () => Promise<string[]> } }).timeoutSettingsTest.run());
        expect(checks.length).toBe(26);
        expect(errors).toEqual([]);
      } finally { await page.close(); }
    }
  } finally {
    await server.stop(true);
  }
});
