import type { Route } from "@playwright/test";
import type { Conversation } from "../../chrona-module-chat/view-types";
import type { DeliveryRecord } from "../../chrona-module-mind/core-delivery";
import type { Pursuit } from "../../chrona-module-mind/core-types";
import { expect, test, viewports } from "../browser-test.fixture";
import { providerId, startMindWorkbench } from "./mind-workbench.fixture";

type Args = Record<string, unknown>;
type Call = { target: string; args: Args };
const payload = (call: Call): Args => call.args;
const result = (route: Route, value: unknown) => route.fulfill({ json: { json: JSON.stringify(value) } });
const readError = (route: Route, message: string) => route.fulfill({ json: { error: { message } } });
const goal = "Verify the recorded train departure";
const artifactBody = "Published train departure: 09:00.";
const summary = `# 时刻表核对\n\n**已实读**\n\n[公开时刻表](https://example.test/timetable)\n\n[不可执行链接](javascript:alert(1))\n\n\`\`\`html\n<script>fixtureUnsafe()</script>\n\`\`\``;

function deliveryFor(pursuit: Pursuit, visibilityRevision: number, author: DeliveryRecord["author"]): DeliveryRecord {
  const materialDigest = "b".repeat(64);
  const payload = {
    pursuitId: pursuit.id, expectedRevision: pursuit.revision, expectedVisibilityRevision: visibilityRevision,
    actionKey: "handoff-original", author, admissionId: "admission-original", requestKey: "request-original",
    criteria: pursuit.completionCriteria, items: [{ name: "timetable", dir: "packages/timetable/source", materialDigest,
      intent: { changes: ["Publish the departure time"], preserves: ["Keep the existing route"] } }],
  };
  return {
    id: "delivery-original", pursuitId: pursuit.id, revision: pursuit.revision, visibilityRevision,
    actionKey: payload.actionKey, author, admissionId: payload.admissionId, requestKey: payload.requestKey, payload,
    worker: { executionId: "execution-original", runId: "worker-original", actor: "mind-worker", principal: author },
    commandDigest: "c".repeat(64), prepareDigest: "d".repeat(64), pursuitBasis: "e".repeat(64),
    materials: [{ name: "timetable", materialDigest }], proof: [{ name: "timetable", materialDigest, callId: "stage-original" }],
    status: "submit-unknown", withdrawn: false, receipt: null, observation: "Awaiting original receipt", directory: [],
    cleanup: "", updatedAt: "2026-12-04T12:00:00Z",
  };
}

for (const viewport of viewports) {
  test(`[MIND-025] [MIND-041] [MIND-042] [WEB-061] [JOURNEY-016] Mind workbench and Chat at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    test.skip(process.platform === "win32", "The shared CLI fixture needs a POSIX launcher");
    test.setTimeout(115_000);
    await page.setViewportSize(viewport);
    await page.addInitScript(() => localStorage.setItem("chrona.web.language", "zh-CN"));
    const fixture = await startMindWorkbench(page);
    const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
    const overflow = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    const overview = () => fixture.tool<{ items: Pursuit[]; visibilityRevision: number }>("mind.overview");
    const detail = (id: string) => fixture.tool<Pursuit>("mind.detail", { id });
    const settings = () => fixture.tool<{ revision: number; notifyEnabled: boolean }>("mind.settings");
    const calls: Call[] = [];
    const writes = () => calls.filter(call => {
      if (["mind.overview", "mind.context", "mind.detail"].includes(call.target)) return false;
      if (call.target === "mind.settings") return call.args.patch !== undefined;
      if (["mind.applications", "mind.delivery"].includes(call.target)) return !["list", "detail"].includes(String(payload(call).operation));
      return call.target.startsWith("mind.");
    });
    const firstOverview = Promise.withResolvers<void>();
    const firstApplications = Promise.withResolvers<void>();
    const firstDeliveries = Promise.withResolvers<void>();
    let overviewMode: "loading" | "error" | "waiting" | "real" = "loading";
    let applicationMode: "loading" | "error" | "real" = "loading";
    let deliveryMode: "loading" | "error" | "record" = "loading";
    let captureDelivery = false;
    let record: DeliveryRecord;
    let reportId: string;
    let loseReportReply = true;
    const waiting = { id: "waiting-for-owner", revision: 1, goal: "确认采样范围", status: "waiting", waitFor: "user",
      waitReason: "请确认要检查的线路。", paused: true, followUp: { phase: "proposed" }, scope: {}, evidenceRefs: [], artifactRefs: [] };

    try {
      await page.route("**/api/web/call", async route => {
        const call = route.request().postDataJSON() as Call;
        calls.push({ target: call.target, args: call.args });
        if (call.target === "mind.overview") {
          const mode = overviewMode;
          if (mode === "loading") await firstOverview.promise;
          if (mode === "error") return readError(route, "Mind 读取暂时失败");
          if (mode === "waiting") {
            const state = await overview();
            return result(route, { ...state, items: [waiting] });
          }
        }
        if (call.target === "mind.detail" && call.args.id === waiting.id) return result(route, waiting);
        if (call.target === "mind.pursue" && loseReportReply) {
          loseReportReply = false;
          const dispatched = await route.fetch();
          const body = await dispatched.json();
          const reply = JSON.parse(body.json);
          expect(reply).toMatchObject({ outcome: "applied", value: { goal } });
          reportId = reply.value.id;
          return route.abort("connectionreset");
        }
        if (call.target === "mind.applications" && payload(call).operation === "list") {
          const mode = applicationMode;
          if (mode === "loading") {
            await firstApplications.promise;
            return result(route, []);
          }
          if (mode === "error") return readError(route, "应用读取列表暂时失败");
        }
        // The browser receives an uncertain Author receipt through the owner wire. The pursuit and verifier still run in Mind.
        if (call.target === "mind.delivery" && captureDelivery) {
          const mode = deliveryMode;
          const operation = payload(call).operation;
          if (operation === "list") {
            if (mode === "loading") {
              await firstDeliveries.promise;
              return result(route, { items: [], nextCursor: null });
            }
            if (mode === "error") return readError(route, "交付列表暂时失败");
            const { id, pursuitId, status, withdrawn, observation, cleanup } = record;
            return result(route, { items: [{ id, pursuitId, status, withdrawn, observation, cleanup }], nextCursor: null });
          }
          expect(payload(call)).toEqual({ operation, id: record.id });
          if (operation === "reconcile") {
            const member = { name: "timetable", moduleId: "timetable-active", hash: "1".repeat(40), versionId: "version-original",
              expectedActiveHash: null, materialDigest: record.materials[0]!.materialDigest, status: "approved", selected: true } as const;
            record = { ...record, status: "submitted", receipt: { receiptId: "receipt-original", requestKey: record.requestKey,
              admissionId: record.admissionId, submitter: record.author, state: "approved", approvalId: "approval-original", members: [member] },
              directory: [{ id: member.moduleId, name: member.name, activeHash: member.hash, status: "active" }] };
          } else expect(operation).toBe("detail");
          return result(route, record);
        }
        return route.continue();
      });

      await test.step("Distinguish loading, empty, read failure and waiting for the owner", async () => {
        await page.goto(fixture.mindPage);
        const empty = page.getByText(/^暂无跟进事项。/);
        await expect(page.getByRole("status").filter({ hasText: "正在读取 Mind 的最新进展" })).toBeVisible();
        await expect(empty).toHaveCount(0);
        await overflow();
        overviewMode = "real";
        firstOverview.resolve();
        await expect(empty).toBeVisible();
        await overflow();
        overviewMode = "error";
        await page.reload();
        await expect(page.getByRole("alert")).toContainText("Mind 读取暂时失败");
        await expect(empty).toHaveCount(0);
        const reads = calls.filter(call => call.target === "mind.overview").length;
        overviewMode = "waiting";
        await button("刷新核对").click();
        await expect(page.getByRole("heading", { name: /待你处理/ })).toBeVisible();
        expect(calls.filter(call => call.target === "mind.overview").slice(reads).map(call => call.args)).toEqual([{}]);
        expect(writes()).toEqual([]);
        await button(new RegExp(waiting.goal)).click();
        await expect(page.getByText(waiting.waitReason, { exact: true })).toBeVisible();
        await expect(button("开始跟进")).toBeEnabled();
        await overflow();
        overviewMode = "real";
        await page.goto(fixture.mindPage);
      });

      await test.step("Keep only the corrected explicit preference in the next Chat provider turn", async () => {
        const original = "Train itinerary notes should use purple headings.";
        const corrected = "Train itinerary notes should use green headings.";
        await page.getByRole("tab", { name: /^我的偏好与记忆/ }).click();
        await button("添加偏好").click();
        await page.getByLabel("希望 Mind 记住什么？").fill(original);
        await button("保存理解").click();
        await expect(button(new RegExp(original))).toBeVisible();
        await overflow();
        await button("依据与纠正").click();
        await page.getByLabel("补充要求").fill(corrected);
        await button("补充这件事").click();
        await expect(button(new RegExp(corrected))).toBeVisible();
        await expect(button(new RegExp(original))).toHaveCount(0);
        const conversation = await fixture.tool<Conversation>("chat.create", { requestKey: "workbench-chat", providerId, emptyTools: true });
        await page.goto(fixture.chatPage(conversation.id));
        await button("对话操作").click();
        await page.getByRole("menuitem", { name: "学习范围", exact: true }).click();
        const scope = page.getByRole("form", { name: "Mind 学习范围设置" });
        await expect(scope).toBeVisible();
        await scope.getByRole("checkbox", { name: "允许 Mind 观察对话" }).check();
        await scope.getByRole("button", { name: "保存范围" }).click();
        await expect(scope.getByRole("checkbox", { name: "允许 Mind 观察对话" })).toBeChecked();
        await expect.poll(async () => fixture.tool("chat.observation-scope", { conversationId: conversation.id })).toMatchObject({ enabled: true });
        await overflow();
        await page.keyboard.press("Escape");
        await expect.poll(async () => {
          await fixture.tool("mind.check");
          const context = await fixture.tool<{ checkpoints: { coverage: { complete: boolean } }[] }>("mind.context");
          return context.checkpoints;
        }, { timeout: 16_000 }).toContainEqual(expect.objectContaining({ sourceIdentity: fixture.installed.get("chat")!.id,
          coverage: expect.objectContaining({ complete: true }) }));
        const prompt = "How should I format my train itinerary notes?";
        await page.locator(".chat-composer textarea").fill(prompt);
        await button("发送").click();
        const matchingRun = async () => (await fixture.runs()).find(run => run.role === "chat" && run.prompt === prompt);
        await expect.poll(matchingRun, { timeout: 12_000 }).toBeDefined();
        const run = (await matchingRun())!;
        expect(await fixture.command("hook", run)).toEqual([{ reference: corrected }]);
        await fixture.command("finish", run);
        await overflow();
        await page.goto(fixture.mindPage);
      });

      await test.step("Save incremental settings at the current revision and review an exact app access grant", async () => {
        await button("设置").last().click();
        const config = page.getByRole("region", { name: "运行设置" });
        const start = await settings();
        const before = writes().length;
        const save = config.getByRole("button", { name: "保存设置", exact: true });
        const background = config.getByRole("checkbox", { name: "允许后台持续推进", exact: true });
        await expect(background).toBeEnabled();
        const initialBackground = await background.isChecked();
        for (const enabled of [!initialBackground, initialBackground]) {
          await background.setChecked(enabled);
          await save.click();
          await expect(config.getByText("设置已保存。", { exact: true })).toBeVisible();
          await expect(background).toBeEnabled();
        }
        expect(writes().slice(before)).toEqual([!initialBackground, initialBackground].map((enabled, index) => ({
          target: "mind.settings", args: { revision: start.revision + index, patch: { enabled } },
        })));
        await overflow();
        await page.getByText("数据来源与应用只读授权（高级）", { exact: true }).click();
        const applications = page.getByRole("region", { name: "已审阅的应用读取" });
        const empty = applications.getByText("尚无获准的应用读取。", { exact: true });
        const reload = applications.getByRole("button", { name: "重新读取应用列表" });
        await expect(applications.getByRole("status")).toHaveText("正在读取获准的应用…");
        await expect(empty).toHaveCount(0);
        await overflow();
        firstApplications.resolve();
        await expect(empty).toBeVisible();
        applicationMode = "error";
        const beforeReview = writes().length;
        await reload.click();
        await expect(applications.getByRole("alert")).toHaveText("应用读取列表暂时失败");
        await expect(empty).toHaveCount(0);
        applicationMode = "real";
        await reload.click();
        await expect(applications.getByRole("alert")).toHaveCount(0);
        await expect(reload).toBeEnabled();
        const chat = fixture.installed.get("chat")!;
        const grant = { moduleId: chat.id, activeHash: chat.hash, tool: "read", effect: "read", params: { id: "sample-conversation" }, description: "只读取指定的示例对话" };
        for (const [label, value] of [["应用 ID", grant.moduleId], ["精确版本", grant.activeHash], ["工具", grant.tool],
          ["固定参数（JSON 对象）", JSON.stringify(grant.params)], ["读取范围说明", grant.description]]) {
          await applications.getByLabel(label!, { exact: true }).fill(value!);
        }
        const confirm = applications.getByRole("button", { name: "确认允许读取", exact: true });
        await expect(confirm).toHaveCount(0);
        await applications.getByRole("button", { name: "审阅此读取" }).click();
        const review = applications.getByRole("region", { name: "确认应用读取变更" });
        for (const value of [grant.moduleId, grant.activeHash, grant.tool, grant.description, '"id": "sample-conversation"', "只读"]) {
          await expect(review).toContainText(value);
        }
        await expect(confirm).toBeDisabled();
        expect(writes().slice(beforeReview)).toEqual([]);
        await review.getByRole("checkbox").check();
        await expect(confirm).toBeEnabled();
        expect(writes().slice(beforeReview)).toEqual([]);
        await confirm.click();
        await expect(applications.getByRole("heading", { name: grant.description })).toBeVisible();
        expect(writes().slice(beforeReview).map(payload)).toEqual([{ operation: "grant", ...grant }]);
        await overflow();
        await page.goto(fixture.mindPage);
      });

      await test.step("Recover a lost submission reply with one identical retry and one persisted pursuit", async () => {
        await fixture.tool("mind.settings", { revision: (await settings()).revision, patch: { enabled: true, mainProviderId: providerId } });
        await button("报告问题").first().click();
        const sheet = page.getByRole("dialog", { name: "报告问题" });
        const input = sheet.getByLabel("哪里不好用，或者希望 Chrona 改进什么？");
        await input.fill(goal);
        const submit = sheet.getByRole("button", { name: "提交报告" });
        await submit.click();
        const retry = sheet.getByRole("button", { name: "重试原请求" });
        await expect(retry).toBeVisible();
        await expect(input).toHaveValue(goal);
        await expect(submit).toBeDisabled();
        expect(writes().filter(call => call.target === "mind.pursue")).toHaveLength(1);
        await overflow();
        await retry.click();
        await expect(sheet).not.toBeVisible();
        const attempts = writes().filter(call => call.target === "mind.pursue");
        expect(attempts).toHaveLength(2);
        expect(payload(attempts[0]!)).toMatchObject({ goal, expectedRevision: 0 });
        expect(attempts[1]).toEqual(attempts[0]);
        const state = await overview();
        expect(state.items.filter(item => item.goal === goal).map(item => item.id)).toEqual([reportId]);
        await expect(page).toHaveURL(new RegExp(`item=${reportId}`));
        await overflow();
      });

      await test.step("Reconcile only the original delivery and wait for independent proof before completion", async () => {
        const pursuit = await detail(reportId);
        const peer = fixture.installed.get("scenario-provider")!;
        record = deliveryFor(pursuit, (await overview()).visibilityRevision, { moduleId: peer.id, hash: peer.hash });
        captureDelivery = true;
        await page.getByText("依据和处理记录", { exact: true }).first().click();
        await page.getByText("代码改动提案", { exact: true }).click();
        const panel = page.locator(".mind-delivery-records");
        const empty = panel.getByText("暂无候选改动。", { exact: true });
        const reload = panel.getByRole("button", { name: "重新读取交付列表" });
        await expect(panel.getByRole("status")).toHaveText("正在读取交付记录…");
        await expect(empty).toHaveCount(0);
        await overflow();
        firstDeliveries.resolve();
        await expect(empty).toBeVisible();
        deliveryMode = "error";
        await reload.click();
        await expect(panel.getByRole("alert")).toHaveText("交付列表暂时失败");
        await expect(empty).toHaveCount(0);
        deliveryMode = "record";
        await reload.click();
        await panel.getByRole("button", { name: `审阅交付 ${record.id}` }).click();
        const review = panel.getByRole("region", { name: "交付材料与回执" });
        const reconcile = review.getByRole("button", { name: "查询原提交回执" });
        await expect(review.getByText("原提交结果未知", { exact: true })).toBeVisible();
        await expect(reconcile).toBeEnabled();
        await expect(review.getByRole("button", { name: /审阅后提交|确认提交|重试原请求/ })).toHaveCount(0);
        expect(writes().filter(call => call.target === "mind.delivery")).toEqual([]);
        await reconcile.click();
        await review.getByText("提交、审批与启用记录", { exact: true }).click();
        await expect(review.getByText("receipt-original", { exact: true })).toBeVisible();
        await expect(review.getByText("目录核对：精确版本已激活；原目标仍待核验。", { exact: true })).toBeVisible();
        expect(writes().filter(call => call.target === "mind.delivery").map(payload)).toEqual([{ operation: "reconcile", id: record.id }]);
        const completed = page.locator(".mind-detail-title-row").getByText("已完成", { exact: true });
        await expect(completed).toHaveCount(0);
        expect((await detail(reportId)).status).not.toBe("done");
        await overflow();

        const drive = (role: "worker" | "verification") => async () => {
          await fixture.tool("mind.check");
          return (await fixture.runs()).find(run => run.role === role && run.prompt.includes(goal) && !run.ended);
        };
        const worker = drive("worker");
        await expect.poll(worker, { timeout: 18_000 }).toBeDefined();
        const active = (await worker())!;
        const current = await detail(reportId);
        const document = await fixture.invoke<{ ref: string }>(active, "action", { pursuitId: reportId,
          actionKey: "document-departure", target: "document", document: { title: "时刻表成果", body: artifactBody } });
        expect(await fixture.invoke(active, "progress", { pursuitId: reportId, actionKey: "offer-departure-proof", summary,
          desiredStatus: "done", evidenceRefs: current.evidenceRefs, artifactRefs: [document.ref], originalReceiptRef: document.ref })).toMatchObject({ value: { state: "pending" } });
        await fixture.command("finish", active);
        const verifier = drive("verification");
        await expect.poll(verifier, { timeout: 18_000 }).toBeDefined();
        const independent = (await verifier())!;
        expect(independent.id).not.toBe(active.id);
        expect(JSON.parse(independent.prompt.split("\nData:\n").at(-1)!).fullArtifacts).toContainEqual(expect.objectContaining({ ref: document.ref, body: artifactBody }));
        expect((await detail(reportId)).status).not.toBe("done");
        await fixture.invoke(independent, "verdict", { requestId: /requestId:"([a-f0-9-]+)"/.exec(independent.prompt)![1],
          decision: "accepted", observations: current.completionCriteria.map(criterion => ({ criterion, satisfied: true,
            observation: artifactBody, artifactRefs: [document.ref], excerpt: artifactBody })) });
        await fixture.command("finish", independent);
        await expect.poll(async () => { await fixture.tool("mind.check"); return (await detail(reportId)).status; }, { timeout: 16_000 }).toBe("done");
        await page.reload();
        await expect(completed).toBeVisible();
        await expect(page.getByText(artifactBody, { exact: true })).toBeVisible();
        await page.getByText("展开完整结果", { exact: true }).click();
        const rendered = page.locator(".mind-result-expand");
        await expect(rendered.locator("strong")).toHaveText("已实读");
        await expect(rendered.getByRole("link", { name: "公开时刻表" })).toHaveAttribute("href", "https://example.test/timetable");
        await expect(rendered.locator('script, a[href^="javascript:"]')).toHaveCount(0);
        await page.getByRole("checkbox", { name: "纯文本" }).check();
        await expect(rendered.locator("pre")).toContainText("**已实读**");
        await overflow();
        const accepted = await detail(reportId);
        await button("仍未解决，继续改进").click();
        await expect(completed).toHaveCount(0);
        await expect(page).toHaveURL(new RegExp(`item=${reportId}`));
        const reopened = await detail(reportId);
        // The scheduler may already have claimed the reopened pursuit before this read.
        const revision = accepted.revision + 1 + Number(Boolean(reopened.currentActor));
        expect(reopened).toMatchObject({ id: reportId, goal, revision });
        if (reopened.currentActor) expect(reopened.currentActor.claimedRevision).toBe(revision);
        expect(reopened.status).not.toBe("done");
        expect(writes().filter(call => call.target === "mind.feedback").map(payload)).toEqual([
          expect.objectContaining({ targetKind: "pursuit", targetId: reportId, expectedRevision: accepted.revision, value: "restart" }),
        ]);
        await overflow();
      });
    } finally {
      firstOverview.resolve();
      firstApplications.resolve();
      firstDeliveries.resolve();
      await fixture.dispose();
    }
  });
}
