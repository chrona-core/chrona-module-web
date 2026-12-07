import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base } from "./browser-test.fixture";

export { expect } from "./browser-test.fixture";

export const test = base.extend<{ workbenchOrigin: string; workbenchState: string }>({
  workbenchState: ["full", { option: true }],
  workbenchOrigin: async ({ workbenchState }, use) => {
    const scratch = await mkdtemp(join(tmpdir(), "chrona-browser-workbench-"));
    let workbench: ReturnType<typeof startWorkbench> | undefined;
    try {
      workbench = startWorkbench(scratch, workbenchState);
      const reader = workbench.stdout.getReader();
      const startup = setTimeout(() => workbench?.kill("SIGTERM"), 20_000);
      let output = "";
      try {
        while (!output.includes("\n")) {
          const chunk = await reader.read();
          if (chunk.done) throw new Error(`Workbench stopped before starting (${await workbench.exited})`);
          output += new TextDecoder().decode(chunk.value);
        }
      } finally {
        clearTimeout(startup);
        reader.releaseLock();
      }
      const origin = output.split("\n")[0]!.trim();
      if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error(`Unexpected workbench origin: ${origin}`);
      await use(origin);
    } finally {
      try {
        if (workbench) {
          workbench.kill("SIGTERM");
          await workbench.exited;
        }
      } finally {
        await rm(scratch, { recursive: true, force: true });
      }
    }
  },
});

function startWorkbench(scratch: string, state: string) {
  return Bun.spawn([process.execPath, "dev-workbench.ts"], {
    cwd: import.meta.dir,
    env: { PATH: process.env.PATH, CHRONA_WORKBENCH_DIR: scratch, CHRONA_WORKBENCH_PORT: "0", CHRONA_WORKBENCH_STATE: `state=${state}` },
    stdout: "pipe",
    stderr: "inherit",
  });
}
