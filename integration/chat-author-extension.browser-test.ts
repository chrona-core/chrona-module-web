import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { candidateReceiptSchema } from "../../Chrona/packages/contracts/src/steward/module-candidates";
import { expect, test } from "../browser-test.fixture";
import { conversationId, createJourneyInstance, openJourneyChat, readConversation, sendPrompt, thread } from "./chat-research-revision.fixture";
import { exampleFiles } from "./initial-installation.fixture";

const name = "ferry-notes";
const title = "Ferry notes";
const oneOff = "What time does the weekday ferry depart? Just answer once. Do not build an app.";
const build = "Create a Ferry notes panel where I can save and reopen one boarding note.";
const expansion = "Extend the same Ferry notes panel with permission to manage the kernel activity consumer.";
const change = "Add a Ferry notes panel with a persistent boarding note";
const expandedChange = "Allow the Ferry notes panel to manage the kernel activity consumer";
const note = "Board at the east pier.";

async function writeCandidate(root: string, update: boolean) {
  const revision = update ? "activity" : "first";
  const directory = join(root, revision);
  const example = exampleFiles({ heading: update ? "Ferry notes with activity" : title });
  const starter = JSON.parse(example["module.json"]);
  const manifest = { ...starter, name, admin: update, uses: update ? [...starter.uses, "activity.consumer"] : starter.uses };
  const sources = {
    "module.json": JSON.stringify(manifest),
    "index.ts": example["index.ts"].replace('title: "Example notes"', `title: "${title}"`).replace('"page.js"', '"dist/page.js"'),
    "test.ts": example["test.ts"],
    "observation-declarations.json": JSON.stringify({ schema: 1, points: [], rationale: "The private boarding note does not produce observations." }),
    "PLAN.md": `# Ferry notes
Archetype: User-Facing App

## Architecture & Capability Map
\`\`\`mermaid
flowchart LR
  Web --> Read[read-note] --> Data[Saved boarding note]
  Web --> Save[save-note] --> Data
\`\`\`

## Self-Audit
Day-1 starts with an empty note. Day-7 keeps the same saved note.
Anti-Bloat keeps one page and two note tools.

## Outcomes Checklist
- [x] Show a boarding note panel where the owner can save a note and reopen it.

## Verification
The module test reads the empty note. The owner saves and reopens the note in Web.
`,
  };
  await mkdir(join(directory, "dist"), { recursive: true });
  await Promise.all([
    ...Object.entries(sources).map(([path, content]) => writeFile(join(directory, path), content)),
    writeFile(join(directory, "dist/page.js"), example["page.js"]),
  ]);
  return { dir: `sources/${revision}`, material: {
    from: directory, source: Object.keys(sources), artifacts: [{ path: "dist/page.js" }],
    build: { commands: [], toolchain: "Bun", target: "browser and host" },
  } };
}

test("[JOURNEY-012] Chat submits checked Author material for the owner to approve or deny", async ({ page }) => {
  test.setTimeout(100_000);
  let authorData: string;
  const submissions: ReturnType<typeof candidateReceiptSchema.parse>[] = [];
  const checks: unknown[] = [];
  await using instance = await createJourneyInstance({ releases: ["author"], async reply(request, invoke) {
    if (request.prompt === oneOff) return "The weekday ferry departs at 09:40.";
    expect([build, expansion]).toContain(request.prompt);
    const update = request.prompt === expansion;
    const intent = { changes: [update ? expandedChange : change], preserves: ["Saved boarding notes"] };
    const candidate = await writeCandidate(authorData, update);
    const requestKey = update ? "expand-ferry-panel" : "first-ferry-panel";
    const submitted = candidateReceiptSchema.parse(await invoke("m_author_submit", {
      item: { name, dir: candidate.dir, intent }, material: candidate.material, requestKey,
    }));
    const checked = await invoke("m_author_validate", { path: candidate.dir, runTests: true });
    expect(checked).toMatchObject({ ok: true, materialDigest: submitted.member.materialDigest, tests: { ran: true, ok: true } });
    checks.push(checked);
    expect(submitted).toMatchObject({ requestKey, state: "submitted", member: {
      name, hash: submitted.member.materialDigest, expectedActiveHash: update ? submissions[0]!.member.hash : null, selected: false,
    } });
    submissions.push(submitted);
    return `${intent.changes[0]}. The checked material is submitted for owner review. Receipt: ${submitted.receiptId}.`;
  } });
  authorData = join(instance.dataDir, "author-workspace");
  const receipt = async (requestKey: string) => candidateReceiptSchema.parse(await instance.call("author.receipt", { requestKey }));
  const app = () => instance.db.module.findUnique({ where: { workspaceId_name: { workspaceId: instance.workspaceId, name } } });
  const openReview = async (index: number, description: string) => {
    const submitted = submissions[index]!;
    await instance.settle();
    await expect.poll(() => receipt(submitted.requestKey), { timeout: 20_000 }).toMatchObject({ state: "pending_approval", approvalId: expect.any(String),
      member: { hash: submitted.member.hash, materialDigest: submitted.member.hash, status: "pending_review", selected: false } });
    const pending = await receipt(submitted.requestKey);
    await page.goto(`${instance.origin}/?approval=${pending.approvalId}`);
    const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: `启用模块 ${name}`, exact: true }) });
    await card.getByRole("button", { name: "Details", exact: true }).click();
    await expect(card.locator("pre")).toContainText(`hash: ${pending.member.hash}`);
    await expect(card.locator("pre")).toContainText(description);
    return { card, pending };
  };
  const decide = async ({ card, pending }: Awaited<ReturnType<typeof openReview>>, decision: "Approve" | "Deny") => {
    const resolved = page.waitForResponse(response => new URL(response.url()).pathname === `/api/web/approvals/${pending.approvalId}/resolve`);
    await card.getByRole("button", { name: decision, exact: true }).click();
    const response = await resolved;
    expect(response.ok(), await response.text()).toBe(true);
    const authorized = decision === "Approve";
    await expect.poll(() => receipt(pending.requestKey), { timeout: 15_000 }).toMatchObject({
      receiptId: pending.receiptId, state: authorized ? "approved" : "rejected",
      member: { hash: pending.member.hash, selected: authorized, status: authorized ? "approved" : "rejected" },
    });
  };

  await openJourneyChat(page, instance.origin);
  const workspace = join(instance.content("author"), ".chrona-resources/workspace");
  const before = await instance.db.module.findMany({ orderBy: { id: "asc" } });
  await sendPrompt(page, oneOff);
  await expect(thread(page).getByText("The weekday ferry departs at 09:40.", { exact: true })).toBeVisible();
  await expect.poll(async () => (await readConversation(page)).active).toBeNull();
  expect(await readdir(workspace)).toEqual([]);
  expect(await instance.db.module.findMany({ orderBy: { id: "asc" } })).toEqual(before);
  expect(await instance.db.approval.count()).toBe(0);
  expect(await instance.db.candidateAdmission.count()).toBe(0);
  expect(await instance.db.moduleInvocation.count({ where: { target: "author", tool: "submit" } })).toBe(0);

  const id = conversationId(page);
  const chatUrl = page.url();
  await sendPrompt(page, build);
  await expect(thread(page).getByText(/The checked material is submitted for owner review/)).toBeVisible({ timeout: 25_000 });
  expect(conversationId(page)).toBe(id);
  await expect.poll(async () => (await readConversation(page)).active).toBeNull();
  const approval = await openReview(0, change);
  expect((await app())?.activeHash).toBeNull();
  await decide(approval, "Approve");
  await expect.poll(async () => (await app())?.activeHash).toBe(approval.pending.member.hash);

  const openPanel = async () => {
    await page.getByRole("link", { name: "Apps", exact: true }).click();
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(page).toHaveURL(`${instance.origin}/p/${name}/notes`);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  };
  await openPanel();
  await page.getByRole("textbox", { name: "Note", exact: true }).fill(note);
  await page.getByRole("button", { name: "Save note", exact: true }).click();
  const saved = () => expect(page.getByText(`Saved note: ${note}`, { exact: true })).toBeVisible();
  await saved();
  await page.reload();
  await saved();

  await page.goto(chatUrl);
  await sendPrompt(page, expansion);
  await expect(thread(page).getByText(new RegExp(expandedChange))).toBeVisible({ timeout: 25_000 });
  expect(conversationId(page)).toBe(id);
  await expect.poll(async () => (await readConversation(page)).active).toBeNull();
  const denied = await openReview(1, expandedChange);
  await expect(denied.card.locator("pre")).toContainText('"admin": true');
  expect(denied.pending.member.hash).not.toBe(approval.pending.member.hash);
  await decide(denied, "Deny");
  expect((await app())?.activeHash).toBe(approval.pending.member.hash);
  await openPanel();
  await saved();
  expect(checks).toHaveLength(2);
  expect(instance.provider.callbackErrors).toEqual([]);
});
