import assert from "node:assert/strict";
import { copyFile, cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildModule, prepareModule } from "../../Chrona/apps/cli/src/config";
import { testProviderManifest } from "../../Chrona/packages/kernel/src/__testing__/test-provider-process";
import { createDirectoryBrowser } from "../../chrona-provider-kit/src/transport/directories";
import { describePreviewPath, streamPreviewFile } from "../../chrona-provider-kit/src/transport/files";
import { createPreviewBridge, previewRequest } from "../../chrona-provider-kit/src/transport/preview-bridge";
import { createInitialInstallationInstance } from "./initial-installation.fixture";

export const diagram = "flowchart LR\n  A[Original diagram] --> B[Complete]";
export const toolDiagram = "flowchart LR\n  A[Tool result] --> B[Complete]";
export const invalidDiagram = "not-a-diagram";
export const contents = "项目预览 café\nRead this line\n";
export const prompt = "Show the local tool examples";
export const setupKey = "synthetic-i11-web-bootstrap";
export const password = "synthetic-i11-browser-password";
export const providerId = "i11-synthetic";

export const applications = {
  mermaid: { entry: "page.tsx", before: "Source", after: "Diagram source", marker: "'Source'" },
  "files": { entry: "preview.tsx", before: "Copy path", after: "Copy file path", marker: "'Copy path'" },
} as const;
export type ToolApp = keyof typeof applications;

const release = (name: string) => resolve(import.meta.dir, "../../release", name);

export async function createToolAppsInstance() {
  const instance = await createInitialInstallationInstance("chrona-i11-", 0.25);
  const bridge = createPreviewBridge();
  let receiver: ReturnType<typeof Bun.serve> | undefined;
  const reports: Array<{ runId: string; prompt: string }> = [];
  const project = join(instance.root, "preview-project");
  try {
    const folder = join(project, "sample-files");
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, "report.txt"), contents);
    await writeFile(join(folder, "empty.txt"), "");
    await writeFile(join(folder, "raw.bin"), Buffer.from([0, 1, 2, 255]));
    const directories = await createDirectoryBrowser(project, [project]);
    receiver = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(request) {
      if (request.method !== "POST") return new Response(null, { status: 405 });
      const input = await request.json();
      if (new URL(request.url).pathname === "/start") {
        reports.push(input);
        return Response.json({ ok: true });
      }
      if (new URL(request.url).pathname !== "/preview") return new Response(null, { status: 404 });
      const args = previewRequest.parse(input);
      return Response.json(bridge.offer(async signal => {
        if (args.action === "list") return Response.json(await directories.list(args.path, false, true));
        if (args.action === "content") {
          assert(args.revision);
          return streamPreviewFile(directories, args, args.revision, signal, args.range);
        }
        return Response.json(await describePreviewPath(directories, args));
      }));
    } });

    const provider = join(instance.root, testProviderManifest.name);
    await mkdir(provider);
    const at = new Date().toISOString();
    const block = (source: string) => `\`\`\`mermaid\n${source}\n\`\`\``;
    const text = `${block(diagram)}\n\n${block(invalidDiagram)}\n\n [Sample files](${folder})\n\n [Open report](${join(folder, "report.txt")})\n\n [Open missing file](${join(project, "recover.txt")})`;
    const transcript = [
      { kind: "text", id: "tool-apps-reply", at, text },
      { kind: "tool", id: "tool-apps-call", at, tool: "m_mermaid_preview", callId: "diagram", args: JSON.stringify({ source: toolDiagram }) },
      { kind: "result", id: "tool-apps-result", at, tool: "m_mermaid_preview", callId: "diagram", text: JSON.stringify({ source: toolDiagram }), error: false },
    ];
    await copyFile(join(import.meta.dir, "tool-apps-provider.fixture.ts"), join(provider, "index.ts"));
    await Bun.write(join(provider, "fixture.json"), JSON.stringify({ receiver: receiver.url.href, project, providerId, transcript }));
    const string = { type: "string" };
    await Bun.write(join(provider, "module.json"), JSON.stringify({ ...testProviderManifest, activated: true, tests: [], tools: [
      ...testProviderManifest.tools.filter(tool => tool.name !== "complete").map(tool => tool.name === "transcript"
        ? { ...tool, parameters: { ...tool.parameters, properties: { ...tool.parameters.properties, runId: string } } } : tool),
      { name: "inspect", description: "Inspect the isolated I11 provider", visibility: ["kernel"],
        parameters: { type: "object", required: ["query", "version", "args"], properties: { query: string, version: { type: "number" },
          args: { type: "object", properties: {}, additionalProperties: true }, providerId: string, operationId: string, configurationRevision: string } }, output: {} },
    ] }));
    await Bun.write(join(provider, "chrona-material.json"), JSON.stringify({ schema: 1, source: ["index.ts", "module.json", "fixture.json"],
      artifacts: [], build: { commands: [], toolchain: "Bun", target: "host" } }));

    return {
      ...instance, reports, project, providerName: testProviderManifest.name,
      async prepare() {
        await instance.prepareReleases({ mermaid: release("mermaid"), files: release("files"), chat: release("chat"), [testProviderManifest.name]: provider });
      },
      async stageUpgrade(name: ToolApp) {
        const directory = join(instance.root, name);
        await cp(resolve(import.meta.dir, "../../chrona-module-" + name), directory, { recursive: true,
          filter: path => ![".git", "node_modules", ".chrona"].includes(path.split("/").at(-1)!) });
        const { entry, before, after, marker } = applications[name];
        const path = join(directory, entry);
        const source = await readFile(path, "utf8");
        assert(source.includes(marker), name + " version marker missing");
        await writeFile(path, source.replaceAll(marker, marker.replace(before, after)));
        const cache = process.env.CHRONA_TEST_BUILD_CACHE ?? join(instance.root, "build-cache");
        const output = directory + "-release";
        await prepareModule(directory, cache);
        await buildModule(directory, output, { cache, webSdk: join(release("web"), "sdk/build-page.js") });
        return instance.refreshRelease(name, output);
      },
      async dispose() {
        try { await instance.dispose(); }
        finally { receiver?.stop(true); bridge.stop(); }
      },
    };
  } catch (error) {
    receiver?.stop(true);
    bridge.stop();
    await instance.dispose();
    throw error;
  }
}
