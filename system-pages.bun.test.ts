import { expect, test } from "bun:test";
import { appLauncher } from "./src/system/registered-pages";
import { checkSystemPages, checkHealthRendering } from "./test-system-pages";

test("system pages, adapters and settings use the contracted UI surface", checkSystemPages);
test("[WEB-071] only a unique page or main can be the default launcher", () => {
  const app = { name: "notes", id: "notes-id", status: "active", activeHash: "active" };
  const entry = (id: string) => ({ module: app.name, moduleId: app.id, id, title: id });
  const pages = [entry("calendar"), entry("list")];
  expect(appLauncher(pages, app, "en")).toBeUndefined();
  expect(appLauncher(pages.slice(1), app, "en")?.id).toBe("list");
  expect(appLauncher([...pages, entry("main")], app, "en")?.id).toBe("main");
});

test("observed diagnostics and failures stay explicit", checkHealthRendering);
