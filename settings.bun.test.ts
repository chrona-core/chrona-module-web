import { expect, test } from "bun:test";
import { settingsView, updateSettings } from "./settings";

type Args = Record<string, unknown>;
const kernel = { timezone: "UTC", runTimeoutMinutes: null, moduleModel: null, wake: { minIntervalMs: 60_000 }, modelUsage: [] };
function fixture() {
  const calls: [string, Args][] = [];
  const call = async (target: string, args: Args = {}): Promise<unknown> => {
    calls.push([target, args]);
    if (target === "settings.get") return kernel;
    if (target === "activity.usage") return { items: [], nextCursor: null };
    if (target === "settings.update") return {};
    throw new Error(`Unexpected ${target}`);
  };
  return { call, calls };
}
test("global settings reads kernel governance without application discovery or projections", async () => {
  const f = fixture();
  expect(await settingsView(f.call)).toEqual({ settings: kernel });
  expect(f.calls).toEqual([["settings.get", {}], ["activity.usage", { limit: 100 }]]);
});
test("global saves only supplied kernel settings and empty input is read-only", async () => {
  const f = fixture(), caps = { maxCallsPerEvent: 2, maxOutputTokens: 1000, dailyCalls: 20, eventTimeoutMs: 5000 };
  expect(await updateSettings(f.call, { timezone: "Asia/Shanghai", moduleModel: caps })).toEqual({ settings: kernel });
  expect(f.calls).toEqual([["settings.update", { timezone: "Asia/Shanghai", moduleModel: caps }], ["settings.get", {}], ["activity.usage", { limit: 100 }]]);
  f.calls.length = 0;
  await updateSettings(f.call, {});
  expect(f.calls).toEqual([["settings.get", {}], ["activity.usage", { limit: 100 }]]);
});
test.each([null, 1, 45, 525600])("global settings forwards explicit task timeout %j without changing other settings", async runTimeoutMinutes => {
  const f = fixture();
  const call = async (target: string, args?: Args) => target === "settings.get" ? { ...kernel, runTimeoutMinutes } : f.call(target, args);
  expect(await updateSettings(call, { runTimeoutMinutes })).toEqual({ settings: { ...kernel, runTimeoutMinutes } });
  expect(f.calls).toEqual([["settings.update", { runTimeoutMinutes }], ["activity.usage", { limit: 100 }]]);
});
test.each([0, -1, 1.5, 525601, NaN, Infinity, "45", "", false, {}, [], undefined])("global settings rejects invalid task timeout %j before a write", async runTimeoutMinutes => {
  const f = fixture();
  await expect(updateSettings(f.call, { timezone: "UTC", runTimeoutMinutes })).rejects.toMatchObject({ code: "invalid" });
  expect(f.calls).toEqual([]);
});
test("global settings forwards the wake interval and rejects retired caps", async () => {
  const f = fixture(), wake = { minIntervalMs: 90_500 };
  await updateSettings(f.call, { wake });
  expect(f.calls[0]).toEqual(["settings.update", { wake }]);
  f.calls.length = 0;
  await expect(updateSettings(f.call, { wake: { ...wake, dailyLimit: 1 } })).rejects.toMatchObject({ code: "invalid" });
  await expect(updateSettings(f.call, { wake: { minIntervalMs: 999 } })).rejects.toMatchObject({ code: "invalid" });
  expect(f.calls).toEqual([]);
});
test("global settings rejects app fields before any write, even mixed with valid kernel fields", async () => {
  for (const body of [null, [], { agent: {} }, { notifications: {} }, { timezone: "UTC", agent: { clear: true } }, { timezone: 1 }, { moduleModel: [] }, { moduleModel: { models: {} } }, { sessions: {} }]) {
    const f = fixture();
    await expect(updateSettings(f.call, body)).rejects.toMatchObject({ code: "invalid" });
    expect(f.calls).toEqual([]);
  }
});
test("kernel write and read failures propagate without touching applications", async () => {
  for (const failed of ["settings.update", "settings.get"]) {
    const f = fixture();
    await expect(updateSettings(async (target, args) => {
      if (target === failed) throw new Error("kernel failure");
      return f.call(target, args);
    }, { moduleModel: null })).rejects.toThrow("kernel failure");
    expect(f.calls.every(([target]) => target.startsWith("settings."))).toBe(true);
  }
});
