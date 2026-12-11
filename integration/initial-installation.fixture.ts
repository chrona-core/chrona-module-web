import { copyFile, cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { cliMigrationsDir, cliTestEnv, spawnCli } from "../../Chrona/apps/cli/src/cli-process.fixture";
import { moduleManifestSchema } from "../../Chrona/packages/contracts/src/steward";
import { inspectSqliteRuntimeLock } from "../../Chrona/packages/db/src/sqlite-runtime-lock";
import { seedTestModuleRelease } from "../../Chrona/packages/kernel/src/__testing__/module-release-test-fixture";

const webRoot = resolve(import.meta.dir, "..");
const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";

async function copyRelease(resources: string, name: string, source: string) {
  const materialFile = "chrona-material.json";
  const material = await Bun.file(join(source, materialFile)).json() as { source: string[]; artifacts: { path: string }[] };
  for (const path of [materialFile, ...material.source, ...material.artifacts.map(entry => entry.path)]) {
    const target = join(resources, name, path);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(source, path), target);
  }
}

export async function prepareReleases(root: string, resources: string, additional: Record<string, string> = {}, notifyCallback?: string, moduleCa?: string, gitReleases: Record<string, string> = {}) {
  const releases = { web: webRoot, ...additional };
  for (const [name, source] of Object.entries(releases)) await copyRelease(resources, name, source);
  if (notifyCallback) {
    const path = join(resources, "notify", "module.json");
    const manifest = moduleManifestSchema.parse(await Bun.file(path).json());
    await writeFile(path, JSON.stringify({ ...manifest, uses: [...manifest.uses, notifyCallback] }));
  }
  const example = join(resources, "example-notes");
  await mkdir(example);
  for (const [path, contents] of Object.entries(exampleFiles())) await writeFile(join(example, path), contents);
  const hashes = {
    web: (await seedTestModuleRelease(resources, "web")).hash,
    "example-notes": (await seedTestModuleRelease(resources, "example-notes")).hash,
  };

  for (const name of Object.keys(additional)) await seedTestModuleRelease(resources, name);

  // This adapter is reached only by the native package installer. All other Bun commands run normally.
  const bin = join(root, "bin");
  await mkdir(bin);
  const script = `#!/bin/sh
if [ "$1" = install ]; then
  exec ${quote(process.execPath)} --no-env-file ${quote(join(import.meta.dir, "offline-web-dependencies.fixture.ts"))} ${quote(resources)} ${quote(JSON.stringify(releases))} ${quote(JSON.stringify(gitReleases))}
fi
${moduleCa ? `export NODE_EXTRA_CA_CERTS=${quote(moduleCa)}` : ""}
exec ${quote(process.execPath)} "$@"
`;
  await writeFile(join(bin, "bun"), script, { mode: 0o700 });
  return hashes;
}

export async function createInitialInstallationInstance(prefix = "chrona-e01-", tickSeconds?: number, hostApiKey?: string) {
  const root = await mkdtemp(join(tmpdir(), prefix));
  const env = cliTestEnv(root);
  const host = hostApiKey ? "0.0.0.0" : "127.0.0.1";
  env.HOST = host;
  if (hostApiKey) env.API_KEY = hostApiKey;
  if (tickSeconds !== undefined) env.CHRONA_STEWARD_TICK_SECONDS = String(tickSeconds);
  const dataDir = env.CHRONA_DATA_DIR!;
  const resources = env.CHRONA_MODULE_RESOURCES!;
  const databaseUrl = `file:${join(dataDir, "chrona.db")}`;
  const reservation = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const port = reservation.port!;
  env.PORT = String(port);
  reservation.stop(true);
  const origin = `http://127.0.0.1:${port}`;
  if (hostApiKey) env.CHRONA_PUBLIC_URL = origin;
  const children: Bun.Subprocess[] = [];
  const currentPort = () => Bun.serve({ hostname: "127.0.0.1", port, fetch: () => new Response() });
  return {
    root, dataDir, origin,
    async prepareReleases(additional?: Record<string, string>, notifyCallback?: string, moduleCa?: string, gitReleases?: Record<string, string>) {
      const hashes = await prepareReleases(root, resources, additional, notifyCallback, moduleCa, gitReleases);
      env.PATH = [join(root, "bin"), env.PATH].join(delimiter);
      return hashes;
    },
    async prepareSetup() {
      const setup = join(root, "resources");
      const packagedSetup = join(setup, "setup");
      await mkdir(packagedSetup, { recursive: true });
      for (const file of ["setup.mjs", "catalog.json"]) {
        await copyFile(resolve(import.meta.dir, "../../chrona-module-setup", file), join(packagedSetup, file));
      }
      await cp(resolve(import.meta.dir, "../../Chrona/packages/app-sdk"), join(root, "resources", "module-sdk"), { recursive: true });
      await mkdir(join(root, "resources", "prisma"));
      await symlink(cliMigrationsDir, join(root, "resources", "prisma", "migrations"), "dir");
      const platform = `${process.platform}-${process.arch}`;
      const guardian = `chrona-process-guardian${process.platform === "win32" ? ".exe" : ""}`;
      env.CHRONA_PROCESS_HELPER = process.env.CHRONA_PROCESS_HELPER ?? resolve(import.meta.dir, `../../Chrona/packages/process/bin/${platform}/${guardian}`);
      env.CHRONA_RESOURCE_DIR = setup;
    },
    async prepareGitSetup() {
      const git = Bun.which("git")!;
      const sources: Record<string, string> = {};
      const pins: Record<string, string> = {};
      for (const name of ["web", "store"]) {
        const cwd = join(resources, name);
        const run = (...args: string[]) => {
          const child = Bun.spawnSync([git, "-c", "user.name=Chrona Fixture", "-c", "user.email=fixture@example.invalid", ...args], { cwd });
          if (child.exitCode !== 0) throw new Error(child.stderr.toString());
          return child.stdout.toString().trim();
        };
        run("init", "--template=", "--initial-branch=main");
        run("add", "--force", ".");
        run("commit", "-m", `Pinned ${name} fixture`);
        pins[name] = run("rev-parse", "HEAD");
        sources[`https://github.com/chrona-core/chrona-module-${name}.git`] = cwd;
      }
      await Bun.write(join(root, "resources", "setup-pins.json"), JSON.stringify(pins));
      const script = join(root, "fixture-git.ts");
      await Bun.write(script, `
const sources = ${JSON.stringify(sources)};
const args = process.argv.slice(2).map(arg => sources[arg] ?? arg);
const git = Bun.spawn([${JSON.stringify(git)}, ...args], { stdin: "inherit", stdout: "inherit", stderr: "inherit" });
process.exit(await git.exited);
`);
      await writeFile(join(root, "bin", "git"), `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(script)} "$@"\n`, { mode: 0o700 });
      return pins;
    },
    async refreshRelease(name: string, source: string) {
      await copyRelease(resources, name, source);
      return (await seedTestModuleRelease(resources, name)).hash;
    },
    start(...args: string[]) {
      const child = Bun.spawn([
        process.execPath, "--no-env-file", resolve(import.meta.dir, "../../Chrona/apps/cli/src/bun-entry.ts"),
        ...(args.length ? args : ["start", "--host", host, "--port", String(port), "--no-open"]),
      ], { cwd: root, env, stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: 150_000, killSignal: "SIGKILL" });
      children.push(child);
      const link = Promise.withResolvers<string | undefined>();
      const stdout = (async () => {
        const reader = child.stdout.pipeThrough(new TextDecoderStream()).getReader();
        let output = "";
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) return output;
            output += value;
            const lines = output.split("\n");
            const issued = lines.slice(0, -1).find(line => line.startsWith(`${origin}/`) && line.includes("#setup="));
            if (issued) link.resolve(issued);
          }
        } finally { reader.releaseLock(); link.resolve(undefined); }
      })();
      const result = Promise.all([child.exited, stdout, new Response(child.stderr).text()])
        .then(([code, stdout, stderr]) => ({ code, stdout, stderr }));
      return {
        pid: child.pid, setupLink: link.promise, result,
        async stop() {
          child.kill("SIGTERM");
          return result;
        },
      };
    },
    startInteractiveSetup(answers: readonly [prompt: string, answer: string][]) {
      const decoder = new TextDecoder();
      const link = Promise.withResolvers<string | undefined>();
      let output = "", offset = 0, next = 0;
      const child = Bun.spawn([process.execPath, "--no-env-file", resolve(import.meta.dir, "../../Chrona/apps/cli/src/bun-entry.ts"),
        "setup", "--no-open"], { cwd: root, env, timeout: 100_000, killSignal: "SIGKILL", terminal: { cols: 160, data(terminal, bytes) {
        output += decoder.decode(bytes, { stream: true });
        const answer = answers[next];
        if (answer) {
          const promptAt = output.indexOf(answer[0], offset);
          if (promptAt !== -1) {
            offset = promptAt + answer[0].length;
            next++;
            terminal.write(`${answer[1]}\r`);
          }
        }
        const issued = output.split(/\r?\n/).slice(0, -1).find(line => line.startsWith(`${origin}/`) && line.includes("#setup="));
        if (issued) link.resolve(issued);
      } } });
      children.push(child);
      const result = child.exited.then(code => {
        child.terminal?.close();
        link.resolve(undefined);
        return { code, output };
      });
      return { setupLink: link.promise, result, stop() { child.kill("SIGTERM"); return result; } };
    },
    cli(...args: string[]) {
      const { child, result } = spawnCli(root, env, "bun-entry.ts", ...args);
      children.push(child);
      return result;
    },
    async admin<T>(...args: string[]): Promise<T> {
      const { code, stdout, stderr } = await this.cli("admin", ...args);
      if (code !== 0) throw new Error(`chrona admin ${args.join(" ")} exited ${code}\n${stdout}\n${stderr}`);
      return JSON.parse(stdout.split("\nRestart Chrona", 1)[0]!) as T;
    },
    async get(path: string) {
      return fetch(`${origin}${path}`, { signal: AbortSignal.timeout(2_000) });
    },
    lock: () => inspectSqliteRuntimeLock(databaseUrl),
    portReleased() { currentPort().stop(true); },
    async dispose() {
      try {
        for (const child of children.filter(child => child.exitCode === null && !child.signalCode)) child.kill("SIGTERM");
        const timeout = setTimeout(() => {
          for (const child of children.filter(child => child.exitCode === null && !child.signalCode)) child.kill("SIGKILL");
        }, 10_000);
        try { await Promise.all(children.map(child => child.exited)); }
        finally { clearTimeout(timeout); }
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
  };
}

export function exampleFiles({ heading = "Personal note", migration = false }: { heading?: string; migration?: boolean } = {}) {
  const note = { type: "string" };
  const snapshot = { type: "object", properties: { note, activations: { type: "integer" }, pid: { type: "integer" } }, required: ["note", "activations", "pid"], additionalProperties: false };
  return {
    "module.json": JSON.stringify(moduleManifestSchema.parse({
      name: "example-notes", entry: "index.ts", activated: true, keepAlive: true, uses: ["web.page-set"], tests: ["test.ts"],
      ...(migration ? { data: { schema: 2, migrate: "migrate.ts" } } : {}),
      tools: [
        { name: "read-note", description: "Read the saved personal note", visibility: ["owner"], idempotent: true,
          parameters: { type: "object", properties: {} }, output: snapshot },
        { name: "save-note", description: "Save the personal note", visibility: ["owner"],
          parameters: { type: "object", properties: { note }, required: ["note"] }, output: snapshot },
      ],
    })),
    "index.ts": `import { chrona, on } from "chrona";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const notePath = join(chrona.paths.data, "note.txt");
const activationLog = join(chrona.paths.data, "activations.txt");
const read = (path: string) => existsSync(path) ? readFileSync(path, "utf8") : "";
on("activated", async () => {
  await chrona.call({ moduleId: chrona.dependencies.web!, tool: "page-set" }, {
    id: "notes", title: "Example notes", layout: "document", tools: ["read-note", "save-note"],
    javascript: readFileSync(join(chrona.paths.module, "page.js"), "utf8"),
  });
  appendFileSync(activationLog, "activated\\n");
  return {};
});
on("tool", async event => {
  if (event.id === "save-note") writeFileSync(notePath, String(event.args.note));
  return { result: { note: read(notePath), activations: read(activationLog).split("\\n").filter(Boolean).length, pid: process.pid } };
});
`,
    "page.js": `import { createElement as h } from "react";
import { defineChronaPage, useModuleMutation, useModuleQuery } from "@chrona/web-ui";
export default defineChronaPage(function ExampleNotes() {
  const current = useModuleQuery("read-note");
  const save = useModuleMutation("save-note");
  if (current.isError) return h("p", { role: "alert" }, current.error.message);
  if (!current.data) return h("p", { role: "status" }, "Loading note…");
  const { note, activations } = save.data ?? current.data;
  return h("section", null,
    h("h2", null, ${JSON.stringify(heading)}),
    h("p", { role: "status" }, note ? "Saved note: " + note : "No saved note"),
    h("p", null, "Activations: " + activations),
    h("form", { onSubmit: event => {
      event.preventDefault();
      save.mutate({ note: new FormData(event.currentTarget).get("note") });
    } }, h("label", null, "Note", h("input", { name: "note", defaultValue: current.data.note, required: true })),
    h("button", { disabled: save.isPending }, "Save note")),
    save.isError && h("p", { role: "alert" }, save.error.message));
});
`,
    "test.ts": `import { strict as assert } from "node:assert";
import { startModule } from "chrona/testing";
const app = await startModule("index.ts");
try {
  const now = new Date().toISOString();
  const reply = await app.send({ trigger: { kind: "tool", id: "read-note", firedAt: now }, now, params: {} });
  assert.equal(reply.error, undefined);
  assert.equal(reply.result.result.note, "");
} finally { await app.stop(); }
`,
  };
}
