import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, symlink, truncate, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { contentRefSchema } from "@chrona/contracts/steward";
import { testDb } from "../../Chrona/packages/kernel/src/__testing__/test-db";
import webManifest from "../../release/web/module.json";
import type { StewardPorts } from "../../Chrona/packages/kernel/src/ports";
import { readWorkspaceFile, FILE_MAX_BYTES } from "../../Chrona/packages/kernel/src/workspace-files";
import { readRunContent } from "../../Chrona/packages/kernel/src/execution/run-content";
import { registerWorkspaceModule } from "../../Chrona/packages/kernel/src/execution/local-workspace";
import { runtimeCall } from "../../Chrona/packages/kernel/src/execution/local-runtime";
import { createAttachments } from "../attachments";
import { contextRunImages } from "../../Chrona/packages/kernel/src/agent/agent-context-read";

async function fixture() {
  const db = testDb(), root = await mkdtemp(join(tmpdir(), "chrona-file-ownership-"));
  const workspace = await db.workspace.create({ data: { name: "files" } });
  const module = await db.module.create({ data: { workspaceId: workspace.id, name: "web", activeHash: "approved", status: "active" } });
  await db.moduleVersion.create({ data: { moduleId: module.id, hash: "approved", status: "approved", source: "user", intent: {}, report: {}, manifest: webManifest } });
  const ports: StewardPorts = { db, dataDir: root, now: () => new Date(), publicUrl: null };
  const content = join(root, "platform/content", module.id);
  await mkdir(content, { recursive: true });
  const cwd = join(root, "project"); await mkdir(cwd);
  return { db, root, ports, content, cwd, workspaceId: workspace.id, moduleId: module.id, async close() { await db.$disconnect(); await rm(root, { recursive: true, force: true }); } };
}

test("[WEB-054] Web uploads preserve image MIME through the owning Agent receipt", async () => {
  const f = await fixture();
  try {
    const base64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jvXkAAAAASUVORK5CYII=";
    const storage = createAttachments(f.content);
    const image = await storage.upload({ name: "no-extension", mime: "image/png", base64 });
    expect(image.ref).toEndWith(".png");
    await f.db.run.create({ data: { id: "image-run", workspaceId: f.workspaceId, lane: "foreground", trigger: "source", provider: "fake", tokenHash: "image", prompt: "", cwd: f.cwd } });
    await f.db.agentRunAdmission.create({ data: { runId: "image-run", moduleId: f.moduleId, hash: "approved", targets: [], attachments: (await storage.accept([image])).map(file => file.ref) } });
    expect(await contextRunImages(f.ports, { id: "image-run", workspaceId: f.workspaceId })).toEqual([{ mime: "image/png", base64 }]);
  } finally { await f.close(); }
});
