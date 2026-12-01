import assert from "node:assert/strict";
import { selectedTab } from "./src/system/detail";
import { pagesForApp } from "./src/system/registered-pages";
export function checkSettingsRules() {
  assert.equal(selectedTab("settings"), "settings");
  assert.equal(selectedTab("settings", true), "overview");
}
export function checkSettingsSpec() {
  const app = { id: "app/1", name: "example", status: "active", activeHash: "active" };
  const page = { module: "example", moduleId: app.id, id: "main", title: "应用主页" };
  const pages = [{ ...page, moduleId: "replaced-owner" }, { ...page, module: "neighbor" }, page];
  assert.deepEqual(pagesForApp(pages, app), [page]);
  for (const status of ["paused", "migrating"]) assert.deepEqual(pagesForApp(pages, { ...app, status }), []);
  assert.deepEqual(pagesForApp(pages, { ...app, activeHash: "" }), []);
}
