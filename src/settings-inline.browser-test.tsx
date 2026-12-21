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
  let failSetting = true, failSecond = true;
  let firstSaved = false, secondSaved = false, deleteFailed = false;
  let mailbox = true;
  const host: SystemHost = { tool: async () => { throw new Error("Unexpected tool"); }, web: async (path, options) => {
    if (path === "/pages") return [];
    if (path === "/modules/alpha-id/summary") return { app };
    if (options?.method === "POST") {
      requests.push({ path, body: options.body });
      if (path === "/modules/alpha-id/settings") {
        const body = options.body as { action: string; values?: { preference: string } };
        if (body.action === "validate") return { ok: true, message: "" };
        if (body.action === "delete-item") mailbox = false;
        if (body.values) {
          if (failSetting) { failSetting = false; throw new Error("Fixture settings failure"); }
          preference = body.values.preference;
        }
      }
    }
    if (path === "/secrets/provider_tokens") return { ok: true };
    if (path === "/secrets/mail_oauth/authorize") return { url: "https://provider.test/authorize", redirectUri: "https://chrona.test/callback" };
    if (path === "/secrets/mail_password/remove") {
      if (!deleteFailed) { deleteFailed = true; throw new Error("Fixture cleanup failure"); }
      return { ok: true };
    }
    if (path === "/secrets/mail_oauth/remove") return { ok: true };
    if (path === "/secrets/first_token") { firstSaved = true; return { ok: true }; }
    if (path === "/secrets/second_token") {
      if (failSecond) { failSecond = false; throw new Error("Fixture credential failure"); }
      secondSaved = true; return { ok: true };
    }
    if (path !== "/modules/alpha-id/settings") throw new Error(`Unexpected ${path}`);
    return { supported: true, credentials: [{ name: "provider_tokens", configured: false }, { name: "first_token", configured: firstSaved }, { name: "second_token", configured: secondSaved }, { name: "mail_password", configured: false }, { name: "mail_oauth", configured: true }], view: {
      managedCredentials: ["provider_tokens", "first_token", "second_token", "mail_password", "mail_oauth"],
      version: 1, values: { preference, hosts: [], accounts: mailbox ? [{ id: "work", auth: "oauth", _oauthAccount: "account_fixture" }] : [] }, sections: [{ id: "main", title: "Alpha", fields: [
        { key: "preference", kind: "string", label: "Preference" },
        { key: "first", kind: "secret", label: "First token", secretName: "first_token", secretField: "token", required: true, configured: firstSaved },
        { key: "second", kind: "secret", label: "Second token", secretName: "second_token", secretField: "token", required: true, configured: secondSaved },
        { key: "hosts", kind: "collection", label: "Hosts", itemKey: "slug", itemTitleField: "slug", addLabel: "Add host", fields: [{ key: "slug", kind: "string", label: "Slug", required: true }, { key: "enabled", kind: "boolean", label: "Enabled", defaultValue: true }],
          secretBinding: { secretName: "provider_tokens", fieldFromItemKey: true, inputLabel: "Token", requiredOnCreate: true } },
        { key: "accounts", kind: "collection", label: "Mail accounts", itemKey: "id", itemTitleField: "id", validate: true,
          fields: [{ key: "id", kind: "string", label: "Account", immutableOnEdit: true }, { key: "auth", kind: "select", label: "Auth", options: [{ value: "oauth", label: "OAuth" }, { value: "password", label: "Password" }] }],
          secretBinding: { secretName: "mail_password", fieldFromItemKey: true, inputLabel: "Mail password", requiredOnCreate: true, when: { field: "auth", equals: "password" } },
          oauthBinding: { secretName: "mail_oauth", provider: "google", scopes: ["https://mail.google.com/"], accountFromItemKey: true, when: { field: "auth", equals: "oauth" } } },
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
    const first = element.querySelector<HTMLInputElement>('input[data-settings-secret-name="first_token"]')!;
    const second = element.querySelector<HTMLInputElement>('input[data-settings-secret-name="second_token"]')!;
    first.value = "fake-first-token";
    second.value = "fake-second-token";
    const error = () => element.querySelector('[role="alert"]')?.textContent;
    control.form!.requestSubmit();
    await until(() => error() === "Fixture credential failure", "second credential fails");
    assert(first.value === "" && second.value === "fake-second-token" && control.value === "draft", "partial credential save preserves failed inputs and the business draft");
    control.form!.requestSubmit();
    await until(() => error() === "Fixture settings failure", "business write fails");
    assert(second.value === "" && control.value === "draft", "business failure keeps the draft and clears confirmed secrets");
    control.form!.requestSubmit();
    await until(() => preference === "draft", "save");
    assert(requests.map(request => request.path).join(",") === "/secrets/first_token,/secrets/second_token,/secrets/second_token,/modules/alpha-id/settings,/modules/alpha-id/settings", "retries skip credentials that have been saved");
    assert(requests.filter(request => request.path.endsWith("/settings")).every(request => !JSON.stringify(request.body).includes("fake-")), "scalar settings requests never contain secrets");
    assert(!element.textContent?.includes("访问凭据"), "fully managed credentials hide the fallback panel");
    const add = () => [...element.querySelectorAll("button")].find(button => button.textContent === "Add host");
    await until(() => !!add() && !add()!.disabled, "save completion");
    add()!.click();
    const slug = () => document.querySelector<HTMLInputElement>('input[name="slug"]');
    await until(() => !!slug(), "editor");
    assert(document.querySelector<HTMLInputElement>('input[name="enabled"]')?.checked, "new hosts start enabled");
    slug()!.value = "fixture";
    document.querySelector<HTMLInputElement>('input[data-settings-credential]')!.value = "fake-test-value";
    slug()!.form!.requestSubmit();
    await until(() => requests.length === 7, "collection writes");
    assert(requests[5]?.path === "/secrets/provider_tokens", "credential writes go through the secrets endpoint first");
    assert(requests[6]?.path === "/modules/alpha-id/settings" && !JSON.stringify(requests[6]?.body).includes("fake-test-value"), "module input carries no credential value");
    assert((requests[6]?.body as { item?: { enabled?: boolean } }).item?.enabled === true, "creating a host submits the preset enabled state");
    const button = (label: string) => [...document.querySelectorAll("button")].find(item => item.textContent === label);
    await until(() => !slug() && !!button("授权") && !button("授权")!.disabled, "editor closure");
    button("授权")!.click();
    await until(() => !!element.querySelector('a[href="https://provider.test/authorize"]'), "authorization link");
    assert((requests.at(-1)?.body as { account?: string }).account === "account_fixture", "OAuth uses the row account identifier");
    button("编辑")!.click();
    const auth = () => document.querySelector<HTMLButtonElement>('button[aria-label="Auth"]');
    await until(() => !!auth(), "account editor");
    assert(!document.querySelector('[data-settings-credential]'), "OAuth mode hides the password");
    const choose = async (value: string) => {
      auth()!.click();
      const option = () => document.querySelector<HTMLElement>(`[data-option="${value}"]`);
      await until(() => !!option(), value);
      option()!.click();
    };
    await choose('password');
    await until(() => !!document.querySelector('[data-settings-credential]'), "conditional password");
    assert(document.querySelector<HTMLInputElement>('[data-settings-credential]')?.required, "switching to password requires a missing password");
    await choose('oauth');
    await until(() => !document.querySelector('[data-settings-credential]'), "OAuth selected again");
    auth()!.form!.requestSubmit();
    await until(() => !auth(), "editor closed");
    const remove = async () => {
      button("删除")!.click();
      await until(() => !!button("确认"), "confirm deletion");
      button("确认")!.click();
    };
    await remove();
    await until(() => error() === "Fixture cleanup failure", "cleanup failure");
    assert(mailbox && !!button("删除"), "a failed credential cleanup keeps the account and its retry entry");
    await remove();
    await until(() => !mailbox, "retried deletion");
    assert(requests.some(request => request.path === "/secrets/mail_oauth/remove" && (request.body as { field?: string }).field === "refreshToken_account_fixture"), "retry cleans OAuth independently of authorization state");
    return checks;
  } finally { unmount(); element.remove(); }
}
Object.assign(window, { inlineSettingsTest: { run } });
