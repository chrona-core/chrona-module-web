import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { testReleasePackages } from "../../Chrona/packages/kernel/src/__testing__/module-release-test-fixture";

const [resources, releaseDirectories, gitDirectories] = process.argv.slice(2);
assert.ok(resources && releaseDirectories);
const releases = JSON.parse(releaseDirectories) as Record<string, string>;
const git = JSON.parse(gitDirectories ?? "{}") as Record<string, string>;
const dir = process.cwd();
const { name } = JSON.parse(await readFile(join(dir, "module.json"), "utf8")) as { name: string };
assert.ok(Object.hasOwn(releases, name) || Object.hasOwn(git, name), `No offline dependencies for ${name}`);
const reference = git[name] ?? join(resources, name);
// Reuse installed packages only for the exact lock and manifest in the selected fixture.
for (const path of ["module.json", "package.json", "bun.lock"]) {
  assert.deepEqual(await readFile(join(dir, path)), await readFile(join(reference, path)), `${path} differs from the offline release`);
}
await testReleasePackages(resources, { ...releases, ...git }).install({ dir, packages: [] });
