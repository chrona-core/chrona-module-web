import assert from "node:assert/strict";
import { applicationCall, on } from "chrona";
import type { RuntimeStart } from "../../Chrona/packages/contracts/src/steward";

const { receiver, project, providerId, transcript } = await Bun.file(new URL("./fixture.json", import.meta.url)).json();
const name = "I11 synthetic provider";
const model = "i11/model";
const outcomes = new Map<string, { outcome: "finished"; sessionId: string; error: null }>();

async function localRequest(path: string, body: unknown) {
  const response = await fetch(new URL(path, receiver), { method: "POST", body: JSON.stringify(body) });
  assert(response.ok, `I11 provider ${path}: HTTP ${response.status}`);
  return response.json();
}

on("activated", async () => {
  await applicationCall("agent.register", { id: providerId, name, protocolVersion: 1,
    capabilities: { conversation: true, completion: false, native: false, images: false, interactions: false, resume: true, liveTranscript: true },
    endpoints: { health: "health", start: "start", status: "status", inject: "inject", abort: "abort", release: "release", transcript: "transcript", inspect: "inspect" },
    inspections: ["environment", "models", "preview"].map(query => ({ query, scope: "provider", version: 1 })),
  });
  return {};
});

on("tool", async ({ id, args }) => {
  const operationId = String(args.operationId);
  switch (id) {
    case "health": return { result: { name, available: true, complete: false, supportsRunModel: true, sandboxed: false, error: null } };
    case "inspect": {
      const { query, version } = args;
      let data: unknown;
      if (query === "models") data = { defaultModel: model, nextCursor: null, models: [{ id: model, label: name, effort: null }] };
      else if (query === "environment") data = { locality: "local", hostId: "i11", hostName: name, driver: "fixture", driverLabel: "Fixture",
        defaultCwd: project, homeDir: project, directoryPolicy: { mode: "roots", allowedRoots: [project] }, platform: process.platform };
      else {
        assert.equal(query, "preview");
        data = await localRequest("/preview", args.args);
      }
      return { result: { query, version, data } };
    }
    case "start": {
      const request = args as RuntimeStart;
      assert(request.callbacks);
      const callbackId = request.callbacks;
      const outcome = { outcome: "finished", sessionId: request.sessionDir, error: null } as const;
      void localRequest("/start", { runId: request.runId, prompt: request.prompt }).then(async () => {
        outcomes.set(operationId, outcome);
        await applicationCall("runtime-callback.event", { callbackId, event: { kind: "settled", operationId, outcome } });
      }).catch(error => console.error(JSON.stringify({ component: "i11-test-provider", event: "settlement_failed", error: String(error) })));
      return { result: { operationId } };
    }
    case "status": return { result: { operationId, outcome: outcomes.get(operationId) ?? null, failure: false } };
    case "transcript": return { result: transcript.slice(-Number(args.limit)) };
    case "abort": return { result: { requested: true } };
    case "release": return { result: { released: true } };
    default: throw new Error(`Unexpected I11 Provider tool ${id}`);
  }
});
