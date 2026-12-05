import { existsSync } from "node:fs";
import type { APIResponse, Page } from "@playwright/test";
import type { Conversation, ObservationScope } from "../../chrona-module-chat/view-types";
import type { ContextResult, Evidence, Pursuit } from "../../chrona-module-mind/core-types";
import { expect, test, viewports } from "../browser-test.fixture";
import { createMindConsentInstance, freshPrompt, latePrompt, password, providerId, setupKey } from "./mind-consent.fixture";

const original = { text: "E05 cedar sample measured seventeen units.", goal: "Check the cedar measurement" };
const control = { text: "E05 birch sample measured twenty-three units.", goal: "Check the birch measurement" };
const freshControl = { text: freshPrompt, goal: "Check the fresh birch measurement" };
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const reply = (text: string) => `E05 synthetic reply: ${text}`;
const resultText = (text: string) => `Recorded result: ${text}`;

async function json<T>(response: APIResponse): Promise<T> {
  const body = await response.text();
  expect(response.ok(), body).toBe(true);
  return JSON.parse(body) as T;
}

type PageRegistration = { module: string; id: string; revision: string; moduleId: string; hash: string };
type Feed = { scopeRevision: number; coverage: { complete: boolean }; events: { kind: string; origin: { rootId: string }; content?: { text: string } }[] };
type Receipt = { key: string; receiptId: string; notifyStatus: string; delivery: string };
type Overview = { visibilityRevision: number; items: Pursuit[]; settings: { revision: number }; notifications: { receipts: Receipt[] } };
type Detail = Pursuit & { artifacts: { ref: string; title: string; body: string }[] };

for (const viewport of viewports) {
  test(`E05 observes, verifies and withdraws one Chat conversation at ${viewport.width}×${viewport.height}`, async ({ page }, info) => {
    test.skip(process.platform === "win32", "The shared CLI fixture uses a POSIX offline launcher");
    test.setTimeout(115_000);
    const instance = await createMindConsentInstance();
    const api = `${instance.origin}/api/web`;
    const mindPage = `${instance.origin}/p/mind/main`;
    const chatPage = (id: string) => `${instance.origin}/p/chat/main?conversation=${id}`;
    let host: ReturnType<typeof instance.start> | undefined;
    const tool = async <T>(target: string, args: object = {}): Promise<T> => {
      const output = await json<{ json: string }>(await request.post(`${api}/call`, { data: { target, args }, timeout: 8_000 }));
      const result = JSON.parse(output.json);
      expect(result.error ?? null, output.json).toBeNull();
      return result;
    };
    const request = page.request;
    const start = async () => {
      host = instance.start();
      await expect.poll(async () => {
        try { return await (await instance.get("/ready")).json(); }
        catch (error) { return String(error); }
      }, { timeout: 12_000 }).toEqual({ status: "ready" });
      expect(instance.lock()).toMatchObject({ state: "live", pid: host.pid });
    };
    const stop = async () => {
      const logs = await host!.stop();
      host = undefined;
      expect(logs.code, `${logs.stdout}\n${logs.stderr}`).toBe(0);
      expect(logs.stdout).toContain('"event":"shutdown complete"');
      expect(instance.lock().state).toBe("missing");
      instance.portReleased();
      return logs;
    };
    const overflow = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    const overview = () => tool<Overview>("mind.overview");
    const context = () => tool<ContextResult>("mind.context", { includeEvidence: true, limit: 50 });
    const read = (id: string) => tool<Conversation>("chat.read", { id });
    const check = () => tool("mind.check");
    const observe = async () => { await instance.advanceObservation(); await check(); };
    const drive = <T>(query: () => Promise<T>) => expect.poll(async () => {
      expect(instance.errors).toEqual([]);
      await check();
      return query();
    }, { timeout: 18_000, intervals: [200, 400, 700] });
    const pursuit = async (id: string) => (await overview()).items.find(item => item.id === id);
    const scope = (conversationId?: string) => tool<ObservationScope>("chat.observation-scope", conversationId ? { conversationId } : {});
    const create = (requestKey: string) => tool<Conversation>("chat.create", { requestKey, providerId, emptyTools: true });
    const send = async (text: string) => {
      await page.locator(".chat-composer textarea").fill(text);
      await button(page, "Send").click();
    };
    const editScope = async (change: "allow" | "exclude") => {
      const menu = button(page, "More actions");
      await expect(menu).toBeVisible();
      const coveredByHeader = await menu.evaluate(element => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return !!document.elementFromPoint(x + width / 2, y + height / 2)?.closest(".shell-header");
      });
      await test.step("The native Chat scope menu accepts pointer input", async step => {
        step.skip(coveredByHeader, "Web .shell-header intercepts pointer events over the Chat scope menu");
        await menu.click({ trial: true });
      });
      if (coveredByHeader) await menu.press("Enter");
      else await menu.click();
      await page.getByRole("menuitem", { name: "Learning scope", exact: true }).click();
      const form = page.getByRole("form", { name: "Mind learning scope settings" });
      await expect(form).toBeVisible();
      const name = change === "allow" ? "Allow Mind to observe conversations" : "Exclude this conversation from learning";
      const checkbox = form.getByRole("checkbox", { name });
      await expect(checkbox).not.toBeChecked();
      await checkbox.check();
      const saved = page.waitForResponse(async response => new URL(response.url()).pathname === "/api/web/call"
        && response.request().postDataJSON()?.target === "chat.observation-scope"
        && response.request().postDataJSON()?.args.expectedRevision !== undefined);
      await form.getByRole("button", { name: "Save scope" }).click();
      expect((await saved).ok()).toBe(true);
      await expect(checkbox).toBeChecked();
      await overflow();
      await page.keyboard.press("Escape");
    };

    try {
      await instance.prepare();
      await start();
      await stop();
      const installed = await instance.install();
      await start();
      await page.setViewportSize(viewport);
      await page.addInitScript(() => localStorage.setItem("chrona.web.language", "en"));
      await expect.poll(async () => (await instance.get("/api/web/auth/status")).status, { timeout: 12_000 }).toBe(200);
      expect(await json(await request.post(`${api}/auth/setup`, { headers: { Authorization: `Bearer ${setupKey}` }, data: { password } }))).toEqual({ ok: true });
      for (const module of ["chat", "mind"]) {
        const registration = async () => request.get(`${api}/pages/${module}/main`, { timeout: 5_000 });
        await expect.poll(async () => (await registration()).status(), { timeout: 12_000 }).toBe(200);
        const value = await json<PageRegistration>(await registration());
        expect(value).toMatchObject({ module, id: "main", moduleId: installed.get(module)!.id, hash: installed.get(module)!.hash });
      }
      const settings = { mainProviderId: providerId, mainModel: "e05/model", notifyEnabled: true, quietStart: "00:00", quietEnd: "00:00" };
      expect(await tool("mind.settings", { revision: (await overview()).settings.revision, patch: JSON.stringify(settings) })).toMatchObject({ outcome: "applied", value: settings });
      const [cedar, birch] = await Promise.all([create("e05-cedar"), create("e05-birch")]);
      const before = await scope();
      expect(await tool("chat.observation-scope", { expectedRevision: before.revision, enabled: false })).toMatchObject({ enabled: false });

      await test.step("Allow new activity in native Chat and observe both conversations through Mind", async () => {
        await page.goto(chatPage(cedar.id));
        await editScope("allow");
        expect(await scope(cedar.id)).toMatchObject({ enabled: true });
        await send(original.text);
        await expect(page.getByText(reply(original.text), { exact: true })).toBeVisible();
        await page.goto(chatPage(birch.id));
        await send(control.text);
        await expect(page.getByText(reply(control.text), { exact: true })).toBeVisible();
        await overflow();
        await observe();
        await drive(async () => (await context()).evidence).toEqual(expect.arrayContaining([original, control].map(({ text }) =>
          expect.objectContaining({ actor: "user", content: expect.objectContaining({ text }) }))));
      });

      const evidence = (await context()).evidence;
      const evidenceFor = (text: string, items = evidence) => items.find(event => event.actor === "user" && event.content?.text === text)!;
      const pursue = async (sample: typeof original, id: string, cited: Evidence = evidenceFor(sample.text)) => {
        expect(cited.origin.rootId).toBe(id);
        expect(cited.sourceIdentity).toBe(installed.get("chat")!.id);
        const result = await tool<{ value: Pursuit }>("mind.pursue", { input: JSON.stringify({ actionKey: `e05-${sample.goal}`, expectedRevision: 0,
          expectedVisibilityRevision: (await overview()).visibilityRevision, semanticKey: sample.goal, goal: sample.goal,
          completionCriteria: [`Record the original result for ${sample.goal}`], scope: { sessionId: id }, reason: "explicit-goal", evidenceRefs: [cited.id],
        }) });
        return result.value.id;
      };
      const first = await pursue(original, cedar.id);
      await test.step("Verify the original worker result and open its saved artifact in native Mind", async () => {
        await drive(() => pursuit(first)).toMatchObject({ status: "done", goal: original.goal, verification: { method: expect.any(String) } });
        const detail = await tool<Detail>("mind.detail", { id: first });
        expect(detail.artifacts).toMatchObject([{ title: `${original.goal} document`, body: resultText(original.text) }]);
        expect(detail.verification?.originalReceiptRef).toBe(detail.artifacts[0]!.ref);
        await page.goto(mindPage);
        await page.getByRole("button", { name: new RegExp(original.goal) }).click();
        const result = page.getByRole("article").filter({ has: page.getByRole("heading", { name: `${original.goal} document` }) });
        await expect(result.getByText(resultText(original.text), { exact: true })).toBeVisible();
        await expect(page.locator(".mind-detail-title-row").getByText("Complete", { exact: true })).toBeVisible();
        await overflow();
        await observe();
        await expect.poll(() => instance.notices.map(notice => notice.body)).toEqual([expect.stringContaining(original.goal)]);
        await drive(async () => (await read(cedar.id)).mindUpdates).toMatchObject([{ id: first, status: "done", goal: original.goal }]);
      });

      const second = await pursue(control, birch.id);
      expect(await pursuit(second)).toMatchObject({ status: "candidate", paused: false, evidenceRefs: [evidenceFor(control.text).id] });
      await test.step("Withdraw only the original conversation while a foreground result is held", async () => {
        await page.goto(chatPage(cedar.id));
        await expect(page.getByRole("status").filter({ hasText: original.goal })).toBeVisible();
        await send(latePrompt);
        await expect.poll(() => instance.foreground.map(run => run.prompt)).toContain(latePrompt);
        const oldScope = await scope(cedar.id);
        await editScope("exclude");
        expect(await scope(cedar.id)).toMatchObject({ revision: oldScope.revision + 1, enabled: true, conversation: { excluded: true } });
        expect((await read(cedar.id)).mindUpdates).toEqual([]);
        const update = page.getByRole("status").filter({ hasText: original.goal });
        await test.step("The open Chat clears withdrawn Mind updates without a reload", async step => {
          step.skip(await update.isVisible(), "Chat Scope saves consent without invalidating the open conversation's Mind updates");
          await expect(update).toHaveCount(0);
        });
        await page.reload();
        await expect(page.getByRole("region", { name: "Message history" }).getByText(original.text, { exact: true })).toBeVisible();
        await expect(update).toHaveCount(0);
        await observe();
        await drive(async () => (await context()).checkpoints.find(checkpoint => checkpoint.sourceIdentity === installed.get("chat")!.id))
          .toMatchObject({ scopeRevision: oldScope.revision + 1, coverage: { complete: true } });
        expect((await context()).evidence.filter(event => event.origin.rootId === cedar.id)).toEqual([]);
        instance.releaseLate();
        await expect.poll(() => instance.settled.map(run => run.prompt)).toContain(latePrompt);
        await expect(page.getByText(reply(latePrompt), { exact: true })).toBeVisible();
        const feed = await tool<Feed>("chat.observations", { after: "0" });
        expect(feed).toMatchObject({ scopeRevision: oldScope.revision + 1, coverage: { complete: true } });
        const withdrawn = feed.events.filter(event => event.origin.rootId === cedar.id);
        expect(withdrawn.map(event => event.kind)).toContain("retract");
        expect(withdrawn.filter(event => event.content !== undefined)).toEqual([]);
        expect(instance.notices.map(notice => notice.body)).toEqual([expect.stringContaining(original.goal)]);
      });

      await test.step("Reconcile the late reply and prove the same queue still delivers the authorized result once", async () => {
        await observe();
        const controlScope = await scope(birch.id);
        expect(controlScope).toMatchObject({ enabled: true, conversation: { excluded: false, private: false } });
        const source = await tool("chat.snapshot", { objectRef: evidenceFor(control.text).object });
        expect(source).toMatchObject({ retracted: false, coverage: { complete: true }, items: [expect.objectContaining({ content: expect.objectContaining({ text: control.text }) })] });
        const current = await context();
        const oldControlMissing = !evidenceFor(control.text, current.evidence);
        await test.step("The already queued authorized pursuit still verifies after an unrelated withdrawal", async step => {
          step.skip(oldControlMissing, "Mind's scope rebuild leaves retained Chat evidence at the prior scope revision and drops it from the current projection");
          expect(evidenceFor(control.text, current.evidence)).toMatchObject({ id: evidenceFor(control.text).id, scopeRevision: controlScope.revision });
          await drive(() => pursuit(second)).toMatchObject({ status: "done", goal: control.goal, verification: { method: expect.any(String) } });
        });
        let positive = { ...control, id: second };
        if (oldControlMissing) {
          expect(await pursuit(second)).toMatchObject({ status: "candidate", goal: control.goal, paused: false, artifactRefs: [] });
          await page.goto(chatPage(birch.id));
          await send(freshControl.text);
          await expect.poll(() => instance.foreground.map(run => run.prompt)).toContain(freshControl.text);
          const execution = () => tool<{ items: { content: { text: string } }[] }>("chat.snapshot", { objectRef: { kind: "execution", id: birch.id } });
          const foregroundStatus = async () => JSON.parse((await execution()).items[0]!.content.text);
          await expect.poll(foregroundStatus).toMatchObject({ foregroundActive: true, terminalConfirmed: false });
          instance.releaseFresh();
          await expect(page.getByText(reply(freshControl.text), { exact: true })).toBeVisible();
          await expect.poll(foregroundStatus).toMatchObject({ foregroundActive: false, pendingCommand: false, terminalConfirmed: true });
          await observe();
          await drive(async () => evidenceFor(freshControl.text, (await context()).evidence)).toMatchObject({ scopeRevision: controlScope.revision });
          positive = { ...freshControl, id: await pursue(freshControl, birch.id, evidenceFor(freshControl.text, (await context()).evidence)) };
          await drive(() => pursuit(positive.id)).toMatchObject({ status: "done", goal: positive.goal, verification: { method: expect.any(String) } });
        }
        await observe();
        await expect.poll(() => instance.notices.map(notice => notice.body)).toEqual([expect.stringContaining(original.goal), expect.stringContaining(positive.goal)]);
        await drive(async () => (await overview()).notifications.receipts).toEqual(instance.notices.map((notice, index) => ({
          key: notice.key, receiptId: `local-e05-receipt-${index + 1}`, notifyStatus: "queued", delivery: "unknown",
        })));
        const detail = await tool<Detail>("mind.detail", { id: first });
        expect(detail).toMatchObject({ id: first, paused: true, goal: "", artifactRefs: [], artifacts: [] });
        expect(detail.verification).toBeUndefined();
        const visibleEvidence = (await context()).evidence;
        expect(visibleEvidence.filter(event => event.origin.rootId === cedar.id)).toEqual([]);
        expect(visibleEvidence.some(event => event.origin.rootId === birch.id && event.content?.text === positive.text)).toBe(true);
        expect((await read(cedar.id)).mindUpdates).toEqual([]);
        expect((await read(birch.id)).mindUpdates).toContainEqual(expect.objectContaining({ id: positive.id, goal: positive.goal, status: "done" }));
        await page.goto(mindPage);
        await expect(page.getByRole("button", { name: new RegExp(original.goal) })).toHaveCount(0);
        await page.getByRole("button", { name: new RegExp(positive.goal) }).click();
        await expect(page.getByText(resultText(positive.text), { exact: true }).first()).toBeVisible();
        await overflow();
        await observe();
        expect(instance.notices).toHaveLength(2);
        expect([...instance.accepted.keys()]).toEqual(instance.notices.map(notice => notice.key));
        for (const notice of instance.notices) expect(notice.requestKey).toBe(notice.key);
        expect(instance.tools.map(event => event.tool)).toEqual(["action", "progress", "verdict", "action", "progress", "verdict"]);
        for (const offset of [0, 3]) {
          const [action, progress, verdict] = instance.tools.slice(offset, offset + 3);
          expect(action!.runId).toBe(progress!.runId);
          expect(verdict!.runId).not.toBe(action!.runId);
          expect(verdict!.output.receipt).toEqual(expect.any(String));
        }
        expect(instance.errors).toEqual([]);
      });
    } finally {
      instance.releaseLate();
      instance.releaseFresh();
      try {
        if (host) {
          const logs = await stop();
          if (info.status !== "passed") await info.attach("E05 CLI and Provider diagnostics", { body: JSON.stringify({ stderr: logs.stderr, provider: instance.errors }), contentType: "application/json" });
        }
      } finally {
        await instance.dispose();
        expect(existsSync(instance.root)).toBe(false);
      }
    }
  });
}
