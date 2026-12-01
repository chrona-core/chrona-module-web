import { readItems } from "chrona";

type Args = Record<string, unknown>;
type Call = (target: string, args?: Args) => Promise<unknown>;
const invalid = () => Object.assign(new Error("设置参数无效"), { code: "invalid" });
const object = (value: unknown): value is Args => !!value && typeof value === "object" && !Array.isArray(value);
const wakePatch = (value: unknown) => object(value) && Object.keys(value).length === 1 &&
  typeof value.minIntervalMs === "number" && Number.isInteger(value.minIntervalMs) &&
  value.minIntervalMs >= 1000 && value.minIntervalMs <= 86_400_000;
const hardCaps = new Set(["maxCallsPerEvent", "maxOutputTokens", "dailyCalls", "eventTimeoutMs", "moduleDailyCalls"]);

/** Global Settings reads and writes kernel governance only. Applications own their pages and saves. */
export async function settingsView(call: Call) {
  const kernel = await call("settings.get") as Args;
  const usage = { items: await readItems(call, "activity.usage", { limit: 100 }) };
  return { settings: { timezone: kernel.timezone, runTimeoutMinutes: kernel.runTimeoutMinutes, moduleModel: kernel.moduleModel, wake: kernel.wake, modelUsage: usage.items } };
}
export async function updateSettings(call: Call, body: unknown) {
  if (!object(body) || Object.entries(body).some(([key, value]) => key === "timezone" ? typeof value !== "string"
    : key === "runTimeoutMinutes" ? value !== null && (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 525600)
    : key === "wake" ? !wakePatch(value)
    : key === "moduleModel" ? value !== null && (!object(value) || Object.keys(value).some(field => !hardCaps.has(field))) : true)) throw invalid();
  if (Object.keys(body).length) await call("settings.update", body);
  return settingsView(call);
}
