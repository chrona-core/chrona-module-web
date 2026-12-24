import { join } from "node:path";
import { expect, test } from "./browser-test.fixture";

test("[WEB-082] module settings retain drafts and send credentials only to the secrets endpoint", async ({ page }) => {
  const bundle = await Bun.build({ entrypoints: [join(import.meta.dir, "src/settings-inline.browser-test.tsx")], target: "browser", minify: true, define: { "process.env.NODE_ENV": '"production"' } });
  expect(bundle.success).toBe(true);
  const script = await bundle.outputs[0]!.text();
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: request => new URL(request.url).pathname === "/test.js"
    ? new Response(script, { headers: { "content-type": "text/javascript" } })
    : new Response('<!doctype html><html lang="zh"><body><script type="module" src="/test.js"></script></body></html>', { headers: { "content-type": "text/html" } }) });
  try {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(String(error)));
    await page.addInitScript(() => localStorage.setItem("chrona.web.language", "zh-CN"));
    await page.goto(server.url.href);
    await page.waitForFunction(() => "inlineSettingsTest" in window);
    const checks = await page.evaluate(() => (window as unknown as { inlineSettingsTest: { run: () => Promise<string[]> } }).inlineSettingsTest.run());
    expect(checks).toHaveLength(16);
    expect(errors).toEqual([]);
  } finally {
    await server.stop(true);
  }
});
