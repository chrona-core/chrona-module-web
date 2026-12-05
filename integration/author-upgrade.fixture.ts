import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { moduleInstallResultSchema } from "../../Chrona/packages/contracts/src/steward/module-lifecycle";
import { createInitialInstallationInstance, exampleFiles } from "./initial-installation.fixture";

const authorRoot = resolve(import.meta.dir, "../../chrona-module-author");
export const exampleName = "example-notes";
export const setupPassword = "synthetic-e03-notes-password";
export const upgradedHeading = "Migrated personal note";
export const migrationFailure = "E03 abort after writing staged note";

export async function installAuthorUpgradeFixture(instance: Awaited<ReturnType<typeof createInitialInstallationInstance>>, withChat = false) {
  await instance.prepareReleases({ author: authorRoot, ...(withChat ? { chat: resolve(import.meta.dir, "../../chrona-module-chat") } : {}) });
  const install = async (name: string) => {
    const pending = moduleInstallResultSchema.parse(await instance.admin("install", name));
    if (pending.status !== "pending_approval" || !pending.approvalId) throw new Error(`Expected ${name} approval: ${JSON.stringify(pending)}`);
    await instance.admin("approve", pending.approvalId);
    const receipt = moduleInstallResultSchema.parse(await instance.admin("install", name, "--request-key", pending.requestKey));
    if (receipt.status !== "installed" || !receipt.hash || !receipt.moduleId) throw new Error(`Expected ${name} installation: ${JSON.stringify(receipt)}`);
    return { id: receipt.moduleId, hash: receipt.hash };
  };
  const web = await install("web");
  const author = await install("author");
  const example = await install(exampleName);
  if (withChat) await install("chat");
  const setupToken = randomBytes(32).toString("base64url");
  const data = join(instance.dataDir, "platform", "data", web.id);
  await mkdir(data, { recursive: true, mode: 0o700 });
  await writeFile(join(data, "web-host.json"), JSON.stringify({ publicUrl: instance.origin, requireSetupLink: true }), { mode: 0o600 });
  await writeFile(join(data, "web-setup.json"), JSON.stringify({ digest: createHash("sha256").update(setupToken).digest("hex"),
    expiresAt: Date.now() + 15 * 60_000 }), { mode: 0o600 });
  return { author, example, setupToken };
}

const plan = `# Upgrade the synthetic notes app
Archetype: User-Facing App

## Architecture & Capability Map
\`\`\`mermaid
flowchart LR
  Web --> Read[read-note] --> Data[Private note]
  Web --> Save[save-note] --> Data
\`\`\`

## Self-Audit
Day-1 starts with an empty note. Day-7 keeps edits across the schema upgrade.
Anti-Bloat keeps the same two tools and adds no external dependencies.

## Outcomes Checklist
- [x] Keep the same registered route and note tools in the proposed material.

## Verification
The fixture uses the existing note tools. Browser acceptance exercises the proposed migration and rollback.
`;

export async function writeUpgradeMaterial(root: string, outcome: "fail" | "succeed") {
  const label = `notes-${outcome}`;
  const workspace = join(root, label);
  await mkdir(workspace);
  const files = {
    ...exampleFiles({ heading: outcome === "fail" ? "Rejected personal note" : upgradedHeading, migration: true }),
    "PLAN.md": plan,
    "observation-declarations.json": JSON.stringify({ schema: 1, points: [], rationale: "The synthetic note and its lifecycle receipts are only used in isolated acceptance." }),
    "migrate.ts": `import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const migration = JSON.parse(await Bun.stdin.text()).migrate;
if (migration.from !== 1 || migration.to !== 2) throw new Error("Expected note schema 1 → 2");
const note = join(process.env.CHRONA_DATA!, "note.txt");
writeFileSync(note, "Migrated: " + readFileSync(note, "utf8"));
${outcome === "fail" ? `throw new Error(${JSON.stringify(migrationFailure)});` : ""}
`,
  };
  await Promise.all(Object.entries(files).map(([path, text]) => writeFile(join(workspace, path), text)));
  return {
    from: `sources/${label}`,
    to: `packages/${label}`,
    material: { from: workspace, source: Object.keys(files), build: { commands: [], toolchain: "Bun", target: "trusted-local host" } },
  };
}
