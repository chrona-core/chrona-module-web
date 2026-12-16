import { readItems } from "chrona";
type Call = (target: string, args?: Record<string, unknown>) => Promise<unknown>;
type App = { id: string; name: string; description: string | null; status: string; builtin: boolean; activeHash: string | null; origin: string; capabilities: unknown; health: Health };
type Health = { module: string; moduleId: string; open: boolean; incident: { status: string; lastAt: string } | null; contractFailureCount: number; nextAction: string | null; truncated: boolean };
function problems(apps: App[]) {
  // Both APIs use the same current-health projection, including truncated facts.
  // Match the public modules.health route's ID order before the stable newest-incident sort.
  const facts = apps.map(app => app.health).sort((a, b) => a.moduleId < b.moduleId ? -1 : a.moduleId > b.moduleId ? 1 : 0);
  return facts.filter(item => item.open).map(item => ({ module: item.module, moduleId: item.moduleId,
    incidentStatus: item.incident?.status === "recovered" ? null : item.incident?.status ?? null,
    contractFailures: item.contractFailureCount, nextAction: item.nextAction, since: item.incident?.lastAt ?? null,
  })).sort((a, b) => (b.since ?? "").localeCompare(a.since ?? "")).slice(0, 20);
}
async function optionalSource(call: Call, target: string, args?: Record<string, unknown>) {
  try { return await call(target, args); }
  catch (error) {
    // An optional app can disappear between the inventory read and the call.
    if ((error as { code?: string } | null)?.code !== "not_found") {
      console.error(JSON.stringify({ component: "web", event: "today_source_failed", target, error: String(error) }));
    }
    return null;
  }
}
export async function todayView(call: Call, sessionsView: () => Promise<unknown[]>, includeRuntime = true) {
  const inventory = readItems<App>(call, "modules.list", { detail: true });
  const activeApps = inventory.then(apps => new Set(apps.filter(app => app.status === "active" && app.activeHash).map(app => app.name)));
  function readOptional(target: string, args?: Record<string, unknown>) {
    return activeApps.then(active => active.has(target.split(".")[0]!) ? optionalSource(call, target, args) : null);
  }
  const [runtime, approvals, notifications, sessions, apps, notificationStatus, schedule, issues] = await Promise.all([
    includeRuntime ? call("activity.runtime") : null, readItems(call, "approvals.list"), readOptional("notify.list", { limit: 20 }),
    sessionsView().then(items => items.slice(0, 20)), inventory, includeRuntime ? readOptional("notify.counts") : null,
    readOptional("remind.list", { upcoming: true }), readOptional("notify.list", { failedOnly: true, limit: 20 }),
  ]) as [{ at: string; [key: string]: unknown } | null, unknown[], { items: { format?: string; [key: string]: unknown }[] } | null, unknown[], App[], { queued: number; failed: number } | null, { reminders: {label: string|null; text: string; nextAt: string}[] } | null, { items: { format?: string; [key: string]: unknown }[] } | null];
  const updates = new Map((notifications?.items ?? []).map(row => [row.id, row]));
  for (const row of issues?.items ?? []) {
    if (row.status === "failed" || row.status === "uncertain") updates.set(row.id, row);
  }
  const { at, ...health } = runtime ?? { at: new Date().toISOString() };
  return { generatedAt: at, approvals, upcoming: (schedule?.reminders ?? []).map(row => ({ label: row.label || row.text, at: row.nextAt })),
    scheduleAvailable: !!schedule, notificationsAvailable: !!notifications, updates: [...updates.values()].map(({ format: _format, ...item }) => item),
    apps: apps.map(({ id, name, description, status, builtin, activeHash, origin, capabilities }) => ({ id, name, description, status, builtin, activeHash, origin, capabilities })),
    problems: problems(apps), sessions, ...(runtime ? { health: { ...health, queuedNotifications: notificationStatus?.queued ?? 0, failedNotifications: notificationStatus?.failed ?? 0 } } : {}) };
}
