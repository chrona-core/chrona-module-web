import { expect, spyOn, test } from "bun:test";
import { createHttpTransfers } from "chrona/transport";
import { createFilePreview, fileRoots } from "./file-preview";

test('[FILES-107] project shortcuts never mix remote hosts or promote Run-only providers',()=>{
  const host={locality:'remote',hostId:'one',hostName:'test'};
  const config={environment:{...host,defaultCwd:'/work',directoryPolicy:{allowedRoots:['/work']}}};
  const roots=fileRoots({json:JSON.stringify({configs:{one:config,two:config},providers:['one','two'].map(id=>({id,available:true,
    inspections:[{query:'preview',version:2,scope:id==='one'?'provider':'run'}]})),projects:[
      {name:'correct',binding:{...host,path:'/work'}}, {name:'wrong',binding:{...host,hostId:'two',path:'/other'}},
    ]})});
  expect(roots).toEqual([{providerId:'one',host:'test',binding:JSON.stringify(['remote','one']),path:'/work',project:'correct'}]);
});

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
  }, async () => ({ items: [{ id: "fixture", inspections: [{ query: "preview", version: 1, scope: "provider" }] }] }));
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

test('[WEB-036] preview v3 delivers small text with one authenticated inspection', async () => {
  const bridge = createHttpTransfers();
  let calls = 0;
  const preview = createFilePreview(async ({version,args}) => {
    calls++;
    expect(version).toBe(3);
    return { data: bridge.offer('GET', () => Response.json({kind:'text', path:'/a', name:'a', size:3, revision:'one', mime:'text/plain', text:'好'}), String(args.token)) };
  }, async args => {
    expect(args).toEqual({id:'fixture',declarationsOnly:true});
    return {items:[{id:'fixture',inspections:[{query:'preview',scope:'provider',version:3}]}]};
  });
  try {
    const response = await preview.open(new Request('http://localhost/', {method:'POST',body:JSON.stringify({providerId:'fixture',path:'/a',action:'stat'})}));
    expect(await response.json()).toMatchObject({text:'好',revision:'one'});
    expect(calls).toBe(1);
  } finally { bridge.close(); }
});

test("[WEB-035] [WEB-036] v2 uses fresh credentials for metadata and content without falling back to v1", async () => {
  const bridge = createHttpTransfers();
  const file = { kind: "text", path: "/project/report.txt", name: "report.txt", size: 5, revision: "r1", mime: "text/plain" };
  const inspections: { version: number; args: { action: string; token: string; revision?: string; range?: string } }[] = [];
  let failure: "credential" | "expiry" | "offline" | "metadata" | undefined;
  const clock = spyOn(Date, "now");
  const now = Date.now();
  clock.mockReturnValue(now);
  const preview = createFilePreview(async raw => {
    const inspection = raw as typeof inspections[number];
    const { version, args } = inspection;
    inspections.push(inspection);
    expect(version).toBe(2);
    expect(args.token).toMatch(/^[0-9a-f]{64}$/);
    const { port } = bridge.offer("GET", () => {
      if (failure === "offline") return Response.json({ code: "provider_offline" }, { status: 503 });
      if (failure === "metadata") return Response.json({});
      if (args.action === "stat") return Response.json(file);
      return new Response("el", { status: 206, headers: { "content-type": "text/plain", "content-range": "bytes 1-2/5" } });
    }, failure === "credential" ? "0".repeat(64) : args.token);
    if (failure === "expiry") clock.mockReturnValue(now + 15_000);
    return { data: { port } };
  }, async () => ({ items: [{ id: "fixture", inspections: [1, 2].map(version => ({ query: "preview", version, scope: "provider" })) }] }));
  const origin = "http://localhost";
  const headers = { cookie: "session=fixture" };
  const open = () => preview.open(new Request(`${origin}/api/web/file-preview`, { method: "POST", headers,
    body: JSON.stringify({ providerId: "fixture", action: "stat", path: file.path }) }));
  try {
    const metadata = await open();
    expect(metadata.status).toBe(200);
    const { url, ...entry } = await metadata.json();
    expect(entry).toEqual({...file,expires:now+120_000});
    const content = await preview.content(new Request(`${origin}${url}`, { headers: { ...headers, range: "bytes=1-2" } }), url.split("/").at(-1)!);
    expect(content.status).toBe(206);
    expect(await content.text()).toBe("el");
    expect(inspections[1]?.args).toMatchObject({ action: "content", revision: "r1", range: "bytes=1-2" });
    for (const [mode, status] of [["credential", 404], ["offline", 503], ["expiry", 404]] as const) {
      failure = mode;
      expect((await open()).status).toBe(status);
    }
    failure = "metadata";
    await expect(open()).rejects.toThrow();
    expect(inspections.map(item => item.version)).toEqual([2, 2, 2, 2, 2, 2]);
    expect(new Set(inspections.map(item => item.args.token)).size).toBe(6);
  } finally {
    clock.mockRestore();
    bridge.close();
  }
});
