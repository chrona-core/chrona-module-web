import assert from "node:assert/strict";
import { applicationCall, chrona, on } from "chrona";
import type { RuntimeStart } from "../../Chrona/packages/contracts/src/steward";

// Only the fixture release supplies this loopback address.
const receiver = await Bun.file(new URL("./receiver.txt", import.meta.url)).text();
const providerId = "e05-synthetic";
const name = "E05 synthetic provider";
const model = "e05/model";
const inspected = ["environment", "models"];
type Outcome = { outcome: "finished" | "failed"; sessionId: string; error: string | null };
type Transcript = { kind: "text"; id: string; at: string; text: string };
const operations = new Map<string, Outcome | null>();
const transcripts = new Map<string, Transcript[]>();

async function report(path: string, data: object) {
  const response = await fetch(new URL(path, receiver), { method: "POST", body: JSON.stringify(data) });
  assert(response.ok, `E05 receiver ${path}: ${response.status}`);
}

async function execute(request: RuntimeStart) {
  const { runId, operationId, callbacks, prompt, lane, sessionDir } = request;
  assert(callbacks);
  async function invoke(tool: string, input: object) {
    const binding = request.tools?.find(entry => entry.name === `m_mind_${tool}`);
    assert(binding?.direct, `Missing directly bound Mind tool ${tool}`);
    const result = await applicationCall<{ json: string }>("tool-delegation.invoke", {
      reference: binding.reference, key: `e05-${tool}`, args: { input: JSON.stringify(input) },
    });
    const output = JSON.parse(result.json);
    assert(!output.error, JSON.stringify(output));
    await report("/tool", { runId, tool, output });
    return output;
  }
  let outcome: Outcome;
  try {
    if (lane === "foreground") {
      await report("/foreground", { runId, prompt });
      const transcript = transcripts.get(sessionDir) ?? [];
      transcript.push({ kind: "text", id: `${runId}-reply`, at: new Date().toISOString(), text: `E05 synthetic reply: ${prompt}` });
      transcripts.set(sessionDir, transcript);
    } else if (request.tools?.some(tool => tool.name === "m_mind_verdict")) {
      const { completionCriteria, evidence, artifacts, fullArtifacts } = JSON.parse(prompt.split("\nData:\n").at(-1)!);
      const requestId = /requestId:"([a-f0-9-]+)"/.exec(prompt)?.[1];
      assert(requestId);
      const [document] = fullArtifacts;
      const original = evidence.find((item: { actor: string }) => item.actor === "user");
      assert(original?.content?.text);
      assert.equal(document.body, `Recorded result: ${original.content.text}`);
      assert.equal(document.digest, artifacts[0].digest);
      assert.equal(document.ref, artifacts[0].ref);
      await invoke("verdict", { requestId, decision: "accepted", observations: completionCriteria.map((criterion: string) => ({
        criterion, satisfied: true, observation: document.body, artifactRefs: [document.ref], excerpt: document.body,
      })) });
    } else if (request.tools?.some(tool => tool.name === "m_mind_progress")) {
      const { pursuit, requestEvidence } = JSON.parse(prompt.split("\nData:\n").at(-1)!);
      const original = requestEvidence.find((evidence: { evidenceId: string }) => evidence.evidenceId === pursuit.evidenceRefs[0]);
      assert(original?.text);
      const { id: pursuitId, evidenceRefs } = pursuit;
      const body = `Recorded result: ${original.text}`;
      const document = await invoke("action", { pursuitId, actionKey: `${pursuitId}:e05-document`, target: "document",
        document: { title: `${pursuit.goal} document`, body, format: "text" } });
      await invoke("progress", { pursuitId, actionKey: `${pursuitId}:e05-progress`, summary: body,
        evidenceRefs, artifactRefs: [document.ref], originalReceiptRef: document.ref, desiredStatus: "done" });
    } else {
      assert.match(prompt, /understanding|organize/i);
    }
    outcome = { outcome: "finished", sessionId: sessionDir, error: null };
  } catch (error) {
    await report("/error", { runId, message: String(error), stack: error instanceof Error ? error.stack : undefined });
    outcome = { outcome: "failed", sessionId: sessionDir, error: String(error) };
  }
  operations.set(operationId, outcome);
  await applicationCall("runtime-callback.event", { callbackId: callbacks, event: { kind: "settled", operationId, outcome } });
  if (lane === "foreground") await report("/settled", { runId, prompt });
}

on("activated", async () => {
  await applicationCall("agent.register", { id: providerId, name, protocolVersion: 1,
    capabilities: { conversation: true, completion: false, native: false, images: false, interactions: false, resume: true, liveTranscript: true },
    endpoints: { health: "health", start: "start", status: "status", inject: "inject", abort: "abort", release: "release", transcript: "transcript", inspect: "inspect" },
    inspections: inspected.map(query => ({ query, scope: "provider", version: 1 })),
  });
  return {};
});

on("tool", async ({ id, args }) => {
  const operationId = String(args.operationId);
  switch (id) {
    case "health": return { result: { name, available: true, complete: false, supportsRunModel: true, sandboxed: false, error: null } };
    case "inspect": {
      const query = String(args.query);
      assert(inspected.includes(query));
      const data = query === "models" ? { defaultModel: model, nextCursor: null, models: [{ id: model, label: name, effort: null }] }
        : { locality: "local", hostId: "e05", hostName: name, driver: "e05", driverLabel: name, defaultCwd: chrona.paths.data,
          homeDir: chrona.paths.data, directoryPolicy: { mode: "roots", roots: [chrona.paths.data] }, platform: process.platform };
      return { result: { query, version: args.version, data } };
    }
    case "start": {
      if (!operations.has(operationId)) {
        operations.set(operationId, null);
        void execute(args as RuntimeStart).catch(error => report("/error", { operationId, message: String(error) }));
      }
      return { result: { operationId } };
    }
    case "status": return { result: { operationId, outcome: operations.get(operationId) ?? null, failure: false } };
    case "transcript": return { result: (transcripts.get(String(args.sessionDir)) ?? []).slice(-Number(args.limit)) };
    case "abort": return { result: { requested: true } };
    case "release": return { result: { released: true } };
    default: throw Error(`Unexpected E05 Provider tool ${id}`);
  }
});
