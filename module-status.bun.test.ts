import { allowReadRetry } from "./src/module-recovery";
import { WebRequestError } from "./src/module-host";
import type { Page } from "./src/registered-page";
import { expect, test } from "bun:test";
import { moduleStatus, timeline } from "./src/system/module-status";
import type { App, Diagnostic } from "./src/system/detail-types";

test.each([
  ["list", "unavailable", true], ["write", "unavailable", false], ["keyed", "unavailable", false], ["list", "unknown", false],
] as const)("[WEB-074] only retry declared reads after a recoverable error %s %s", (tool, code, expected) => {
  const page = { reads: ["list", "keyed"], keyed: ["keyed"] } as Page;
  expect(allowReadRetry(page, ["chrona-module", "app", "v1", tool], new WebRequestError("error", 503, code))).toBe(expected);
});

test("[WEB-075] an explicit request key prevents replay even for a declared read", () => {
  const page = { reads: ["list"], keyed: [] } as Page;
  const key = ["chrona-module", "app", "v1", "list", { "request-key": "once" }];
  expect(allowReadRetry(page, key, new WebRequestError("error", 503, "unavailable"))).toBe(false);
});

const at = "2026-12-16T11:57:49Z";
const failure = { activationId: "new", hash: "v2", code: "forbidden", tool: "settings", at };
const app = { name: "example", activeHash: "v2", status: "active", versions: [], health: { runtime: { state: "running" },
  activation: { activationId: "new", hash: "v2", status: "verified", observedCapabilities: ["tool:list"] },
  recentCallFailures: [failure] } } as unknown as App;

test.each([
  [failure, true], [{ ...failure, activationId: "old" }, false], [{ ...failure, hash: "v1" }, false],
  [{ ...failure, succeededAt: at }, false],
] as const)("[WEB-074] running and unrelated verification cannot clear a current call failure %p", (row, problem) => {
  const state = moduleStatus({ ...app, health: { ...app.health, recentCallFailures: [row] } });
  expect(state.problem).toBe(problem);
  expect(state.label.includes("settings")).toBe(problem);
});

test("[WEB-075] failed registration stays visible after successful tool verification", () => {
  const health = { ...app.health, recentCallFailures: [], registration: { at, attempts: 1, state: "retrying" as const, reason: "not_dispatched", nextAt: at } };
  expect(moduleStatus({ ...app, health }).problem).toBe(true);
  expect(moduleStatus({ ...app, health: { ...health, registration: { state: "ready", attempts: 2 } } }).problem).toBe(false);
});

test("[WEB-074] idle is normal and version observation time is distinct from activation", () => {
  expect(moduleStatus({ ...app, health: { runtime: { state: "idle" } } }).problem).toBe(false);
  const activatedAt = "2026-12-16T11:57:20Z", updatedAt = "2026-12-16T11:57:54Z";
  const events = timeline(app, { incidents: [], recentCallFailures: [failure],
    evolution: [{ status: "verified", candidateHash: "v2", activatedAt, updatedAt }] } as Diagnostic);
  expect(events.map(row => row.at)).toEqual([updatedAt, at, activatedAt]);
  expect(events[1]?.detail).toContain("settings");
});
