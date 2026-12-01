import { QueryClient } from "@tanstack/react-query";
import { mountSystem } from "./system-test-mount";
import type { SystemHost } from "./system/adapter";

async function until(check: () => boolean, label: string) {
  for (let i = 0; i < 180; i++) {
    if (check()) return;
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  }
  throw new Error(`Module settings did not settle: ${label}`);
}
async function run() {
  const checks: string[] = [];
  const assert = (condition: unknown, label: string) => { if (!condition) throw new Error(label); checks.push(label); };
  const element = document.body.appendChild(document.createElement("main"));
  const requests: { path: string; body: unknown }[] = [];
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const app = { id: "alpha-id", name: "alpha", status: "active", activeHash: "v1", origin: "external", capabilities: {}, health: {} };
  let preference = "original";
  const host: SystemHost = { tool: async () => { throw new Error("Unexpected tool"); }, web: async (path, options) => {
    if (path === "/pages") return [];
    if (path === "/modules/alpha-id/summary") return { app };
    if (options?.method === "POST") {
      requests.push({ path, body: options.body });
      if (path === "/modules/alpha-id/settings") {
        const body = options.body as { values?: { preference: string } };
        if (body.values) preference = body.values.preference;
      }
    }
    if (path === "/secrets/provider_tokens") return { ok: true };
    if (path !== "/modules/alpha-id/settings") throw new Error(`Unexpected ${path}`);
    return { supported: true, credentials: [{ name: "provider_tokens", configured: false }], view: {
      version: 1, values: { preference, hosts: [] }, sections: [{ id: "main", title: "Alpha", fields: [
        { key: "preference", kind: "string", label: "Preference" },
        { key: "hosts", kind: "collection", label: "Hosts", itemKey: "slug", itemTitleField: "slug", addLabel: "Add host", fields: [{ key: "slug", kind: "string", label: "Slug", required: true }],
          secretBinding: { secretName: "provider_tokens", fieldFromItemKey: true, inputLabel: "Token", requiredOnCreate: true } },
      ] }],
    } };
  } };
  const input = () => element.querySelector<HTMLInputElement>('input[name="preference"]');
  const unmount = mountSystem(element, { name: "app", id: "alpha-id", tab: "settings", session: "" }, host, () => {}, client);
  try {
    await until(() => input()?.value === "original", "load");
    assert(element.querySelector('main iframe') === null, "settings render inline");
    const control = input()!;
    control.value = "draft";
    await client.invalidateQueries({ queryKey: ["system"] });
    assert(control === input() && input()?.value === "draft", "refresh preserves the draft");
    control.form!.requestSubmit();
    await until(() => preference === "draft", "save");
    assert(requests[0]?.path === "/modules/alpha-id/settings", "writes are scoped to the module ID");
    const add = () => [...element.querySelectorAll("button")].find(button => button.textContent === "Add host");
    await until(() => !!add() && !add()!.disabled, "save completion");
    add()!.click();
    const slug = () => document.querySelector<HTMLInputElement>('input[name="slug"]');
    await until(() => !!slug(), "editor");
    slug()!.value = "fixture";
    document.querySelector<HTMLInputElement>('input[data-settings-credential]')!.value = "fake-test-value";
    slug()!.form!.requestSubmit();
    await until(() => requests.length === 3, "collection writes");
    assert(requests[1]?.path === "/secrets/provider_tokens", "credential writes go through the secrets endpoint first");
    assert(requests[2]?.path === "/modules/alpha-id/settings" && !JSON.stringify(requests[2]?.body).includes("fake-test-value"), "module input carries no credential value");
    return checks;
  } finally { unmount(); element.remove(); }
}
Object.assign(window, { inlineSettingsTest: { run } });
