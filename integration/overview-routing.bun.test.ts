import { expect, test } from "bun:test";
import "../../Chrona/packages/kernel/src/modules/module-effects";
import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { moduleManifestSchema } from "@chrona/contracts/steward";
import { createScriptSandbox } from "../../Chrona/packages/host/src/runtime/script-sandbox";
import { moduleSupervisor } from "../../Chrona/packages/kernel/src/modules/module-supervisor";
import { callSync, kernelOrigin } from "../../Chrona/packages/kernel/src/modules/module-calls";
import { notifyLifecycle } from "../../Chrona/packages/kernel/src/notify-user";
import { recordApprovalFact, selectFactConsumer } from "../../Chrona/packages/kernel/src/notification-facts";

import { seedTestModuleRelease, testReleasePackages } from "../../Chrona/packages/kernel/src/__testing__/module-release-test-fixture";
import { snapshotModuleMaterial, storeVersionMaterial } from "../../Chrona/packages/kernel/src/modules/module-artifacts";
import { resolveExternalRelease } from "../../Chrona/packages/kernel/src/modules/module-release";
import { testDb } from "../../Chrona/packages/kernel/src/__testing__/test-db";
import { registerSystemModules } from "../../Chrona/packages/kernel/src/system/system-modules";
import type { StewardPorts } from "../../Chrona/packages/kernel/src/ports";

test("web.today routes through the real web and notify modules without recursion or moving decisions", async () => {
  registerSystemModules();
  const dataDir = await mkdtemp("/tmp/chrona-overview-routed-"), resources = join(dataDir, "platform/external"), db = testDb();
  const runtime = createScriptSandbox({ dataDir, executionMode: "trusted-local", moduleSdk: join(import.meta.dirname, "../../Chrona/packages/app-sdk") });
  const ports: StewardPorts = { db, dataDir, now: () => new Date("2026-11-07T04:00:00Z"), publicUrl: null, moduleExternalResources: resources,
    sandbox: { ...runtime.health, runModule: runtime.runModule, startModule: runtime.startModule } };
  try {
    const workspaceId = (await db.workspace.create({ data: { name: "overview" } })).id;
    for (const name of ["web", "notify"]) {
      await mkdir(resources, { recursive: true });
      const source = join(import.meta.dirname, "../..", `chrona-module-${name}`), destination = join(resources, name);
      const material = await Bun.file(join(source, "chrona-material.json")).json() as { source: string[]; artifacts: { path: string }[] };
      for (const path of ["chrona-material.json", ...material.source, ...material.artifacts.map(item => item.path)]) {
        const target = join(destination, path);
        await mkdir(dirname(target), { recursive: true });
        await cp(join(source, path), target);
      }
      await seedTestModuleRelease(resources, name);
      if (name === "web") {
        const modules = join(destination, "node_modules");
        await mkdir(modules);
        const { symlink } = await import("node:fs/promises");
        const { dependencies, devDependencies } = await Bun.file(join(source, "package.json")).json();
        for (const dependency of Object.keys({ ...dependencies, ...devDependencies })) {
          const target = join(modules, dependency);
          await mkdir(dirname(target), { recursive: true });
          await symlink(join(source, "node_modules", dependency), target);
        }
      }
      ports.packages = testReleasePackages(resources);
      const release = await resolveExternalRelease(ports, name);
      const module = await db.module.create({ data: { workspaceId, name, activeHash: release.hash } });
      await db.moduleVersion.create({ data: { moduleId: module.id, hash: release.hash, manifest: release.manifest, source: "user", status: "approved", intent: {}, report: {} } });
      if (name === "notify") await selectFactConsumer(db, workspaceId, module.id, ports.now());
      expect(await storeVersionMaterial(join(dataDir, "platform"), await snapshotModuleMaterial(resources, name))).toBe(release.hash);
    }
    const entry = await db.module.create({ data: { workspaceId, name: "owner-entry", activeHash: "e".repeat(64) } });
    await db.moduleVersion.create({ data: { moduleId: entry.id, hash: entry.activeHash!, manifest: moduleManifestSchema.parse({ name: entry.name, entry: "index.ts", keepAlive: true, effects: [], uses: ["*"], tests: ["test.ts"],
        scopes: ["owner:tools", "settings:manage", "activity:read", "approvals:resolve"]
    }), source: "user", status: "approved", intent: {}, report: {} } });
    const approval = await db.approval.create({ data: { workspaceId, action: "modify_external", title: "更新外部记录", detail: "修改项目记录", preview: "用户决定", payload: { kind: "fixture_external_change" } } });
    await recordApprovalFact(db, approval);
    await recordApprovalFact(db, approval);
    await notifyLifecycle(db, ports, workspaceId, "paused-fixture", { kind: "module-paused", app: "fixture" });
    expect(await db.kernelFact.count({ where: { consumedAt: null } })).toBe(2);
    expect(await db.moduleInvocation.count({ where: { target: "notify", tool: "approval" } })).toBe(0);
    await callSync(ports, kernelOrigin(workspaceId), "notify.list", {});
    for (let i = 0; i < 100 && await db.kernelFact.count({ where: { consumedAt: { not: null } } }) < 2; i++) await new Promise(resolve => setTimeout(resolve, 50));
    expect(await db.kernelFact.count({ where: { consumedAt: { not: null } } })).toBe(2);
    const origin = { workspaceId, caller: { kind: "module" as const, module: entry.name, moduleId: entry.id, hash: entry.activeHash! }, chain: [], path: [] };
    const view = (await callSync(ports, origin, "web.today", {})).output;
    expect(view).toMatchObject({
      generatedAt: ports.now().toISOString(),
      approvals: expect.arrayContaining([expect.objectContaining({ id: approval.id })]),
      upcoming: [],
      updates: expect.arrayContaining([expect.objectContaining({ title: "需要你批准：更新外部记录", body: "修改项目记录\n\n用户决定", channel: "in_app" })]),
      health: { queuedNotifications: expect.any(Number), failedNotifications: 0 },
    });
    expect(await db.approval.findUniqueOrThrow({ where: { id: approval.id } })).toMatchObject({ status: "open" });
    expect(await db.moduleInvocation.count({ where: { target: "web", tool: "today", status: "succeeded" } })).toBe(1);
    expect((await callSync(ports, kernelOrigin(workspaceId), "notify.list", {})).output).toMatchObject({ items: expect.arrayContaining([expect.objectContaining({ title: "模块连续失败，已暂停", body: expect.stringContaining("fixture") })]) });
    await expect(callSync(ports, origin, "notify.lifecycle", { key: "forged", kind: "module-paused", facts: "{}" })).rejects.toMatchObject({ code: "not_found" });
    await db.module.updateMany({ where: { workspaceId, name: "web" }, data: { status: "paused" } });
    await expect(callSync(ports, origin, "web.today", {})).rejects.toMatchObject({ code: "unavailable" });
    expect((await callSync(ports, origin, "activity.runtime", {})).output).toMatchObject({ provider: { available: false } });
    await expect(callSync(ports, origin, "notify.approval", { approval: "fake", title: "fake", action: "fake", detail: "", preview: "" })).rejects.toMatchObject({ code: "not_found" });
    expect((await callSync(ports, kernelOrigin(workspaceId), "notify.list", {})).output).toMatchObject({ items: expect.arrayContaining([expect.objectContaining({ title: "需要你批准：更新外部记录" })]) });
  } finally { await moduleSupervisor(ports).stop(); await db.$disconnect(); await rm(dataDir, { recursive: true, force: true }); }
}, 60_000);
