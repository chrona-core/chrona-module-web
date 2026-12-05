import { expect, spyOn, test } from "bun:test";
import { createFilePreview } from "./file-preview";

test("[WEB-036] a preview expires at its original two-minute deadline", async () => {
  const now = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(now);
  const reference = crypto.randomUUID();
  const file = { kind: "text", path: "/project/report.txt", name: "report.txt", size: 5, revision: "r1", mime: "text/plain" };
  const replies = [Response.json(file), new Response("hello", { headers: { "content-type": "text/plain" } })];
  const bridge = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => replies.shift() ?? new Response(null, { status: 500 }) });
  let inspections = 0;
  const preview = createFilePreview(async () => {
    inspections++;
    return { data: { port: bridge.port, ref: reference } };
  });
  const headers = { cookie: "session=fixture", "content-type": "application/json" };
  const origin = "http://localhost";
  try {
    const opened = await preview.open(new Request(`${origin}/api/web/file-preview`, { method: "POST", headers,
      body: JSON.stringify({ providerId: "fixture", action: "stat", path: file.path }) }));
    expect(opened.status).toBe(200);
    const { url } = await opened.json() as { url: string };
    const ref = url.split("/").at(-1)!;
    const read = () => preview.content(new Request(`${origin}${url}`, { headers }), ref);
    clock.mockReturnValue(now + 119_999);
    const last = await read();
    expect(last.status).toBe(200);
    expect(await last.text()).toBe("hello");
    clock.mockReturnValue(now + 120_000);
    const expired = await read();
    expect(expired.status).toBe(404);
    expect(await expired.json()).toEqual({ code: "preview_expired" });
    expect(inspections).toBe(2);
  } finally {
    clock.mockRestore();
    bridge.stop(true);
  }
});
