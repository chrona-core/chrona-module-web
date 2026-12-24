import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { moduleRequestDigest } from "../../Chrona/packages/kernel/src/modules/module-request-digest";
import { expect, test } from "../browser-test.fixture";
import { conversationId, createJourneyInstance, openJourneyChat, readConversation, sendPrompt, sha256, thread } from "./chat-research-revision.fixture";

type Instance = Awaited<ReturnType<typeof createJourneyInstance>>;

async function fileSnapshot(root: string) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const files = await Promise.all(entries.map(async entry => {
    const path = join(entry.parentPath, entry.name);
    return { path, ...(entry.isFile() ? { digest: sha256(await readFile(path)) } : {}) };
  }));
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

async function workSnapshot(instance: Instance) {
  const { db } = instance;
  const [modules, versions, timers, backgroundRuns, queuedWork] = await db.$transaction([
    db.module.findMany({ orderBy: { id: "asc" } }),
    db.moduleVersion.findMany({ orderBy: { id: "asc" } }),
    db.timer.findMany({ orderBy: { id: "asc" } }),
    db.run.findMany({ where: { lane: "background" }, orderBy: { id: "asc" } }),
    db.moduleInvocation.findMany({ where: { mode: "async" }, select: { id: true, target: true, tool: true }, orderBy: { id: "asc" } }),
  ]);
  return { modules, versions, timers, backgroundRuns, queuedWork,
    files: await fileSnapshot(join(instance.content("files"), ".chrona-resources/documents")),
    fileHistory: await fileSnapshot(join(instance.data("files"), ".chrona-resources/versions")) };
}

test("[JOURNEY-009] direct answers and a Provider failure leave no side work", async ({ page }) => {
  const failingPrompt = "A basket holds seven apples. How many remain if I take two?";
  const failure = "The fixture Provider is unavailable for this turn.";
  await using instance = await createJourneyInstance({ releases: ["files"], reply(request) {
    if (request.prompt === failingPrompt) throw new Error(failure);
    const operands = /What is (\d+) plus (\d+)\?/.exec(request.prompt);
    expect(operands).toBeTruthy();
    return `The sum is ${Number(operands![1]) + Number(operands![2])}.`;
  } });
  await openJourneyChat(page, instance.origin);
  expect(await instance.call("files.list", { dir: "" })).toMatchObject({ entries: [], truncated: false });
  const before = await workSnapshot(instance);
  expect(before).toMatchObject({ files: [], fileHistory: [], timers: [], backgroundRuns: [], queuedWork: [] });
  for (const [left, right] of [[17, 25], [38, 19]]) {
    const question = `What is ${left} plus ${right}?`;
    await sendPrompt(page, question);
    await expect(thread(page).getByText(question, { exact: true })).toBeVisible();
    await expect(thread(page).getByText(`The sum is ${left + right}.`, { exact: true })).toBeVisible();
    await expect.poll(async () => (await readConversation(page)).active).toBeNull();
    expect((await readConversation(page)).messages.at(-1)?.run?.observedStatus).toBe("finished");
    expect(await workSnapshot(instance)).toEqual(before);
  }
  const id = conversationId(page);
  await sendPrompt(page, failingPrompt);
  await expect(thread(page).getByText(failure, { exact: false })).toBeVisible();
  await expect.poll(async () => (await readConversation(page)).active).toBeNull();
  expect(await readConversation(page)).toMatchObject({ id, messages: expect.arrayContaining([
    expect.objectContaining({ role: "user", text: failingPrompt }),
    expect.objectContaining({ role: "assistant", run: expect.objectContaining({ observedStatus: "failed", executionError: expect.stringContaining(failure) }) }),
  ]) });
  expect(await instance.db.run.findMany({ select: { lane: true, status: true }, orderBy: { createdAt: "asc" } })).toEqual([
    { lane: "foreground", status: "finished" }, { lane: "foreground", status: "finished" }, { lane: "foreground", status: "failed" },
  ]);
  expect(await workSnapshot(instance)).toEqual(before);
  expect(instance.provider.callbackErrors).toEqual([]);
});

const reportName = "river-ferry-report.txt";
const research = "Research the river ferry timetable using the harbor bulletin and regional archive, then save a report I can open.";
const correction = "I checked the bulletin again. Correct the departure to 09:40 in the same report and keep the archive gap.";
const racingCorrection = "Apply the 10:15 departure from my other draft only if it does not conflict with the current report.";
const uncertainCorrection = "Add a note to verify the ticket price in the same report.";
const gap = "The regional archive was unavailable. Weekend sailings remain unverified.";
test("[JOURNEY-001] [JOURNEY-010] research, reopen, and revise one saved artifact", async ({ page }) => {
  await using cleanup = new AsyncDisposableStack();
  const bulletinPath = "/bulletins/ferry-42";
  const archivePath = "/archive/weekends";
  const bulletin = "Weekday departure: 09:20.";
  const sources = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === bulletinPath) return new Response(bulletin);
    return new Response(null, { status: path === archivePath ? 503 : 404 });
  } });
  cleanup.defer(() => sources.stop(true));
  const bulletinUrl = new URL(bulletinPath, sources.url);
  const source = `Harbor bulletin: ${bulletinUrl.href}`;
  const first = `${bulletin}\n${source}\n${gap}\n`;
  const second = first.replace("09:20", "09:40");
  const third = `${second}Ticket price still needs verification.\n`;
  let reportPath: string;
  const unknownKey = "research-ticket-price";
  await using instance = await createJourneyInstance({ releases: ["files"], dropToolReplyKey: unknownKey, async reply(request, invoke) {
    const write = (content: string, key = "report") => invoke("m_files_write", { path: reportName, content }, key);
    const openReport = (label: string) => `\n\n [${label}](${reportPath})`;
    if (request.prompt === research) {
      const [available, unavailable] = await Promise.all([fetch(bulletinUrl), fetch(new URL(archivePath, sources.url))]);
      expect(available.ok).toBe(true);
      expect(unavailable.status).toBe(503);
      expect(await write(`${await available.text()}\n${source}\n${gap}\n`)).toEqual({ ok: true });
      return `I saved the ferry report. ${gap}${openReport("Open ferry report")}`;
    }
    expect(await invoke("m_files_read", { path: reportName })).toMatchObject({ content: request.prompt === correction ? first : second });
    if (request.prompt === correction) {
      expect(await write(second)).toEqual({ ok: true });
      return `I corrected the weekday departure to 09:40 in the same report.${openReport("Open corrected report")}`;
    }
    if (request.prompt === racingCorrection) {
      // Reserve the existing write receipt, then attempt to reuse its key with competing bytes.
      expect(await write(second)).toEqual({ ok: true });
      await expect(write(second.replace("09:40", "10:15"))).rejects.toMatchObject({ code: "conflict" });
      return "The correction conflicted with the existing write receipt. The 09:40 report remains readable.";
    }
    expect(request.prompt).toBe(uncertainCorrection);
    await expect(write(third, unknownKey)).rejects.toMatchObject({ code: "unknown" });
    return `The write response was lost. The change is pending verification under receipt key ${unknownKey}.`;
  } });
  reportPath = join(instance.content("files"), ".chrona-resources/documents", reportName);
  await openJourneyChat(page, instance.origin);
  await sendPrompt(page, research);
  await expect(thread(page).getByText(gap, { exact: false })).toBeVisible();
  const preview = async (label: string, departure: string) => {
    const opened = page.waitForResponse(response => new URL(response.url()).pathname === "/api/web/file-preview" && response.request().method() === "POST");
    await thread(page).getByRole("link", { name: label, exact: true }).click();
    const response = await opened;
    expect(response.request().postDataJSON()).toMatchObject({ path: reportPath, action: "stat" });
    expect(response.ok(), await response.text()).toBe(true);
    const previewPane = page.getByRole("region", { name: reportName });
    for (const text of [departure, source, gap]) await expect(previewPane.getByText(text, { exact: true })).toBeVisible();
    await previewPane.getByRole("button", { name: `Close ${reportName}` }).click();
    await expect(previewPane).toHaveCount(0);
  };
  await preview("Open ferry report", "Weekday departure: 09:20.");
  expect(await instance.call("files.read", { path: reportName })).toMatchObject({ content: first });
  const id = conversationId(page);
  const url = page.url();
  await page.goto(`${instance.origin}/today`);
  const resume = page.getByRole("region", { name: "Recent conversations" }).getByRole("link", { name: /Research the river ferry timetable/ });
  await expect(resume).toHaveAttribute("href", `/p/chat/main?conversation=${id}`);
  await resume.click();
  await expect(page).toHaveURL(url);
  await preview("Open ferry report", "Weekday departure: 09:20.");

  await sendPrompt(page, correction);
  await expect(thread(page).getByText("I corrected the weekday departure to 09:40 in the same report.")).toBeVisible();
  expect(conversationId(page)).toBe(id);
  await preview("Open corrected report", "Weekday departure: 09:40.");
  const history = async () => (await instance.call<{ versions: { version: string; hash: string }[] }>("files.history", { path: reportName })).versions;
  const versions = await history();
  expect(versions.map(item => item.hash)).toEqual([sha256(first), sha256(second)]);
  const savedVersion = (index: number) => readFile(join(instance.data("files"), ".chrona-resources/versions/history", sha256(reportName), versions[index]!.version), "utf8");
  expect(await savedVersion(0)).toBe(first);
  expect(await instance.call("files.list", { dir: "" })).toMatchObject({ entries: [{ kind: "file", name: reportName, path: reportName }] });

  await sendPrompt(page, racingCorrection);
  await expect(thread(page).getByText("The correction conflicted with the existing write receipt. The 09:40 report remains readable.")).toBeVisible();
  expect(await history()).toEqual(versions);
  await preview("Open corrected report", "Weekday departure: 09:40.");

  await sendPrompt(page, uncertainCorrection);
  await expect(thread(page).getByText(`The write response was lost. The change is pending verification under receipt key ${unknownKey}.`)).toBeVisible();
  await expect.poll(async () => (await readConversation(page)).active).toBeNull();
  await page.reload();
  await expect(thread(page).getByText(/The write response was lost/)).toBeVisible();
  const lastRun = instance.provider.starts.at(-1)!;
  const writeReceipts = await instance.db.moduleInvocation.findMany({ where: { runId: lastRun.runId, target: "files", tool: "write" } });
  const persistedKey = `provider:${lastRun.runId}:${sha256(moduleRequestDigest(["m_files_write", unknownKey]))}`;
  expect(writeReceipts).toMatchObject([{ key: persistedKey, status: "succeeded", output: { ok: true } }]);
  expect(await history()).toEqual([...versions, expect.objectContaining({ hash: sha256(third) })]);
  expect(await savedVersion(1)).toBe(second);
  expect(new Set(instance.provider.starts.map(start => start.sessionDir)).size).toBe(1);
  expect(instance.provider.callbackErrors).toEqual([]);
});
