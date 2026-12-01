import { expect, test } from "bun:test";
import { installTestModuleVersion } from "../../Chrona/packages/kernel/src/__testing__/module-release-test-fixture";
import { moduleManifestSchema } from "@chrona/contracts/steward";
import { agentFixture } from "../../chrona-module-pi/integration/agent-application.fixtures";
import { callSync, kernelOrigin } from "../../Chrona/packages/kernel/src/modules/module-calls";
import { manifest } from "../../chrona-module-pi/build";
import type { ConfigurationView as SettingsView } from "../../chrona-module-pi/configuration";

const parsed = moduleManifestSchema.parse(manifest());
test("Pi declares owner-only settings without a Web page dependency", () => {
  expect(parsed.uses).not.toContain("web.page-set");
  expect(parsed.tools.find(tool => tool.name === "settings")?.visibility).toEqual(["owner"]);
});

test("actual Web owner call saves Pi form through configure's live callback; revoked callers cannot write", async () => {
  const f = await agentFixture();
  const owner = { ...kernelOrigin(f.workspaceId), caller: { kind: "owner" as const, via: null } };
  try {
    const web = await f.ports.db.module.findFirstOrThrow({ where: { workspaceId: f.workspaceId, name: "web" } });
    const source = "import {chrona,on} from 'chrona'; on('tool', async t=>({result:await chrona.call({moduleId:chrona.dependencies.pi,tool:'configure'},t.args)}));";
    const configure = parsed.tools.find(tool => tool.name === "configure")!;
    const declarative = await callSync(f.ports, owner, "pi.settings", { action: "read" });
    expect(declarative.output).toMatchObject({ version: 1, sections: [{ id: "pi" }] });
    const written = await callSync(f.ports, owner, "pi.settings", { action: "write", values: { model: "fixture/declarative" } });
    expect(written.output).toMatchObject({ values: { model: "fixture/declarative" } });
    const webManifest = moduleManifestSchema.parse({ name: "web", entry: "index.ts", tests: ["test.ts"], effects: [], uses: ["pi.configure"], tools: [{ ...configure, name: "pi-settings" }],
        scopes: ["owner:tools"]
    });
    const hash = await installTestModuleVersion(f.ports, web, webManifest, "settings-web", source);
    await callSync(f.ports, owner, "pi.configure", { config: { model: "fixture/custom", thinking: "low" } });
    const view = (await callSync(f.ports, owner, "web.pi-settings", { view: true })).output as SettingsView;
    expect(view.form).toEqual({ profile: "", model: "fixture/custom", thinking: "low" });
    const form = { profile: "", model: "fixture/balanced", thinking: "high" };
    const saved = (await callSync(f.ports, owner, "web.pi-settings", { form, view: true })).output as SettingsView;
    expect(saved.config).toEqual({ model: "fixture/balanced", thinking: "high" });
    for (const invalid of [{ ...form, profile: "relative" }, { ...form, model: "https://credential.invalid" }, { ...form, thinking: "invalid" }]) {
      await expect(callSync(f.ports, owner, "web.pi-settings", { form: invalid })).rejects.toBeTruthy();
    }
    expect((await callSync(f.ports, owner, "pi.configure", { view: true })).output).toEqual(saved);
    const origin = { ...kernelOrigin(f.workspaceId), caller: { kind: "module" as const, module: "web", moduleId: web.id, hash } };
    await f.ports.db.moduleVersion.update({ where: { moduleId_hash: { moduleId: web.id, hash } }, data: { manifest: { ...webManifest, scopes: [], uses: ["pi.configure"] } } });
    await expect(callSync(f.ports, origin, "pi.configure", { form })).rejects.toMatchObject({ code: "forbidden" });
    expect(await f.ports.db.moduleCall.count({ where: { method: "model" } })).toBe(0);
  } finally { await f.close(); }
}, 30000);
