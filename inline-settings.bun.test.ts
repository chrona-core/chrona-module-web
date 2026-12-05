import { test, expect } from "bun:test";
import { settingsView } from "./declarative-settings";

test("declarative credential bindings extend version 1 and keep secret scalars out of collections", () => {
  const scalar = { key: "key", label: "API key", kind: "secret", secretName: "fixture_api", secretField: "apiKey", configured: false };
  const collection = { key: "accounts", label: "Accounts", kind: "collection", itemKey: "id", itemTitleField: "id", fields: [{ key: "id", label: "ID", kind: "string" }],
    secretBinding: { secretName: "fixture_password", fieldFromItemKey: true, inputLabel: "Password", when: { field: "auth", equals: "password" } },
    oauthBinding: { secretName: "fixture_oauth", provider: "google", scopes: ["fixture.scope"], accountFromItemKey: true } };
  const view = (fields: unknown[]) => ({ version: 1, values: {}, sections: [{ id: "fixture", title: "Fixture", fields }] });
  expect(settingsView.safeParse(view([scalar, collection])).success).toBe(true);
  expect(settingsView.safeParse(view([{ ...scalar, configured: undefined }])).success).toBe(false);
  expect(settingsView.safeParse(view([{ ...collection, fields: [scalar] }])).success).toBe(false);
  expect(settingsView.safeParse(view([{ ...collection, oauthBinding: { ...collection.oauthBinding, scopes: [] } }])).success).toBe(false);
});
