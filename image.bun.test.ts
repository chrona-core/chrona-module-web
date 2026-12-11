import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWebRequestHandler } from "./http";

test("the existing API authentication rejects anonymous image requests before forwarding", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "chrona-image-auth-"));
  try {
    let forwarded = false;
    const handle = await createWebRequestHandler({ dataDir, apiKey: "image-auth-fixture", async serve() {
      forwarded = true;
      return new Response("forwarded");
    } });
    const path = "http://localhost/api/web/pages/files/images/content?ref=files%2Fa.png";
    expect((await handle(new Request(path))).status).toBe(401);
    expect(forwarded).toBe(false);
    expect((await handle(new Request(path, { headers: { authorization: "Bearer image-auth-fixture" } }))).status).toBe(200);
    expect(forwarded).toBe(true);
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});
