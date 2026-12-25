import { expect, test } from "bun:test";
import { declaredView, settingsView, updateSettings } from "./settings";

type Args = Record<string, unknown>;
const kernel = { timezone: "UTC", runTimeoutMinutes: null, moduleModel: null, wake: { minIntervalMs: 60_000 }, modelUsage: [] };
const base = { baseline: "b".repeat(64), revision: "r".repeat(64) };
const input = (settings: Args) => ({ ...base, settings });
const publish = (kernel: Args) => [["modules.compatibility", { generation: { ...base, kernel } }],
  ["modules.switch", { generation: { ...base, kernel }, planId: "reviewed" }]];
function fixture() {
  const calls: [string, Args][] = [];
  const call = async (target: string, args: Args = {}): Promise<unknown> => {
    calls.push([target, args]);
    if (target === "settings.get") return kernel;
    if (target === "activity.usage") return { items: [], nextCursor: null };
    if (target === "modules.compatibility") return { generation: { planId: "reviewed", revision: "new" } };
    if (target === "modules.switch") return {};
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
  expect(await updateSettings(f.call, input({ timezone: "Asia/Shanghai", moduleModel: caps }))).toEqual({ settings: kernel });
  expect(f.calls).toEqual([...publish({ timezone: "Asia/Shanghai", moduleModel: caps }), ["settings.get", {}], ["activity.usage", { limit: 100 }]]);
  f.calls.length = 0;
  await updateSettings(f.call, {});
  expect(f.calls).toEqual([["settings.get", {}], ["activity.usage", { limit: 100 }]]);
});
test.each([null, 1, 45, 525600])("global settings forwards explicit task timeout %j without changing other settings", async runTimeoutMinutes => {
  const f = fixture();
  const call = async (target: string, args?: Args) => target === "settings.get" ? { ...kernel, runTimeoutMinutes } : f.call(target, args);
  expect(await updateSettings(call, input({ runTimeoutMinutes }))).toEqual({ settings: { ...kernel, runTimeoutMinutes } });
  expect(f.calls).toEqual([...publish({ runTimeoutMinutes }), ["activity.usage", { limit: 100 }]]);
});
test.each([0, -1, 1.5, 525601, NaN, Infinity, "45", "", false, {}, [], undefined])("global settings rejects invalid task timeout %j before a write", async runTimeoutMinutes => {
  const f = fixture();
  await expect(updateSettings(f.call, input({ timezone: "UTC", runTimeoutMinutes }))).rejects.toMatchObject({ code: "invalid" });
  expect(f.calls).toEqual([]);
});
test("global settings forwards the wake interval and rejects retired caps", async () => {
  const f = fixture(), wake = { minIntervalMs: 90_500 };
  await updateSettings(f.call, input({ wake }));
  expect(f.calls.slice(0, 2)).toEqual(publish({ wake }));
  f.calls.length = 0;
  await expect(updateSettings(f.call, input({ wake: { ...wake, dailyLimit: 1 } }))).rejects.toMatchObject({ code: "invalid" });
  await expect(updateSettings(f.call, input({ wake: { minIntervalMs: 999 } }))).rejects.toMatchObject({ code: "invalid" });
  expect(f.calls).toEqual([]);
});
test("global settings rejects app fields before any write, even mixed with valid kernel fields", async () => {
  for (const body of [null, [], { agent: {} }, { notifications: {} }, { timezone: "UTC", agent: { clear: true } }, { timezone: 1 }, { moduleModel: [] }, { moduleModel: { models: {} } }, { sessions: {} }]) {
    const f = fixture();
    await expect(updateSettings(f.call, { ...base, settings: body })).rejects.toMatchObject({ code: "invalid" });
    expect(f.calls).toEqual([]);
  }
});
test("kernel write and read failures propagate without touching applications", async () => {
  for (const failed of ["modules.switch", "settings.get"]) {
    const f = fixture();
    await expect(updateSettings(async (target, args) => {
      if (target === failed) throw new Error("kernel failure");
      return f.call(target, args);
    }, input({ moduleModel: null }))).rejects.toThrow("kernel failure");
    expect(f.calls.every(([target]) => ["modules.compatibility", "modules.switch"].includes(target))).toBe(true);
  }
});

test("[WEB-084] declared lists replace comma-formatted settings by stable row key without losing live state", () => {
  const view = declaredView({ base, managed: true, hash: "h", schema: {
    channelTools: { type: "strings", apply: "next-task", description: "Tools" },
    accounts: { type: "collection", itemKey: "id", apply: "reload", description: "Accounts", fields: {
      id: { type: "string" }, keywords: { type: "strings", optional: true },
    } },
  }, values: { channelTools: ["files.read", "chat.list"], accounts: [{ id: "a", keywords: ["hello, world"] }, { id: "b", keywords: [] }] } }, {
    version: 1, sections: [{ id: "general", title: "General", fields: [
      { kind: "string", key: "channelTools", label: "Allowed tools", description: "Comma separated" },
      { kind: "collection", key: "accounts", label: "Accounts", itemKey: "id", itemTitleField: "id", fields: [
        { kind: "string", key: "keywords", label: "Keywords", description: "Comma separated" },
      ] },
    ] }], values: { channelTools: "files.read, chat.list", accounts: [{ id: "b", keywords: "" }, { id: "a", keywords: "hello, world", _secretConfigured: true }] },
  });
  expect(view.sections[0]!.fields).toMatchObject([
    { kind: "strings", label: "Allowed tools", description: "Tools" },
    { kind: "collection", fields: [{ kind: "strings", label: "Keywords" }] },
  ]);
  expect(view.values).toEqual({ channelTools: ["files.read", "chat.list"], accounts: [
    { id: "b", keywords: [] }, { id: "a", keywords: ["hello, world"], _secretConfigured: true },
  ] });
});
