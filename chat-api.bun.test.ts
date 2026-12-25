import { describe, test, expect } from "bun:test";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createScriptSandbox } from "../Chrona/packages/host/src/runtime/script-sandbox";

// Real Web HTTP routes and SDK test peer; stubs never reach a model, database or remote service.
describe("[WEB-001] bootstrap, [WEB-009] Today, [WEB-012] Recent Chat, [WEB-013] approvals, [WEB-014] activity, [WEB-016] tools, [WEB-027] page ownership, [WEB-028] catalog, [WEB-032] page assets, [WEB-035] file preview selection, [WEB-036] file preview content, [WEB-037] SSE, [WEB-038] static assets", () => {
  test("[WEB-017] [WEB-076] [WEB-080] [WEB-081] [WEB-075] [WEB-074] [WEB-020] [WEB-021] [WEB-083] [WEB-084] Web routes owner requests through the SDK and rejects retired chat endpoints", async () => {
    const root = await mkdtemp(join(tmpdir(), "chrona-entry-api-"));
    try {
      const dataDir = join(root, "data"), contentDir = join(root, "content"); await mkdir(dataDir); await mkdir(contentDir);
      const sandbox = createScriptSandbox({ executionMode: "trusted-local", dataDir: root,
        moduleSdk: resolve(import.meta.dir, "../Chrona/packages/app-sdk") });
      const result = await sandbox.runModule({ codeDir: resolve(import.meta.dir, "../release/web"), dataDir, contentDir, entry: "test.ts", input: {}, timeoutMs: 30_000 });
      expect(result, [result.error, result.output].filter(Boolean).join("\n")).toMatchObject({ status: "succeeded", exitCode: 0 });
    } finally { await rm(root, { recursive: true, force: true }); }
  }, 40_000);
});
