import { rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

const slug = z.string().regex(/^[a-z][a-z0-9-]{1,40}$/);
const progress = z.object({
  status: z.enum(["incomplete", "skipped", "complete"]),
  step: z.enum(["select", "review", "configure", "recommend"]),
  selected: z.array(slug).max(20),
  preferred: slug.nullable(),
}).strict().refine(value => new Set(value.selected).size === value.selected.length &&
  (value.preferred === null || value.selected.includes(value.preferred)));
export type OnboardingProgress = z.infer<typeof progress>;
const initial: OnboardingProgress = { status: "incomplete", step: "select", selected: [], preferred: null };

export async function readOnboarding(directory: string): Promise<OnboardingProgress> {
  const file = Bun.file(join(directory, "onboarding.json"));
  try { return progress.parse(await file.json()); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return initial;
    throw error;
  }
}

export async function saveOnboarding(directory: string, value: unknown) {
  const parsed = progress.safeParse(value);
  if (!parsed.success) throw Object.assign(new Error("Invalid onboarding progress"), { code: "invalid" });
  const path = join(directory, "onboarding.json"), staging = `${path}.${crypto.randomUUID()}`;
  try {
    await writeFile(staging, JSON.stringify(parsed.data) + "\n", { mode: 0o600, flag: "wx" });
    await rename(staging, path);
  } finally { await rm(staging, { force: true }); }
  return parsed.data;
}
