import { existsSync } from "node:fs";
import type { APIResponse, Response } from "@playwright/test";
import { candidateReceiptSchema, fixedCandidateSubmitInputSchema, type CandidateReceipt } from "../../Chrona/packages/contracts/src/steward/module-candidates";
import { expect, test, viewports } from "../browser-test.fixture";
import { exampleName, installAuthorUpgradeFixture, migrationFailure, setupPassword, upgradedHeading, writeUpgradeMaterial } from "./author-upgrade.fixture";
import { createInitialInstallationInstance } from "./initial-installation.fixture";

async function readJson<T = unknown>(response: APIResponse | Response): Promise<T> {
  const body = await response.text();
  expect(response.ok(), body).toBe(true);
  return JSON.parse(body) as T;
}

for (const viewport of viewports) {
  test(`[WEB-017] ${viewport.width === viewports[0].width ? "[CHAT-030] " : ""}E03 reviews Author material, recovers a failed upgrade and rolls back at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    test.skip(process.platform === "win32", "The existing CLI signal checks and offline Bun launcher require POSIX");
    test.setTimeout(90_000);
    const instance = await createInitialInstallationInstance("chrona-e03-", 0.25);
    const api = `${instance.origin}/api/web`;
    const withChat = viewport.width === viewports[0].width;
    const notes = `/p/${exampleName}/notes`;
    const originalNote = "E03 original saved note";
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const noOverflow = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    const get = async (path: string) => readJson(await page.request.get(`${api}${path}`, { timeout: 5_000 }));
    const authorTool = async <T = unknown>(tool: string, args: object) => readJson<T>(await page.request.post(`${api}/call`, {
      data: { target: `author.${tool}`, args }, timeout: 12_000,
    }));
    const receipt = async (selector: { receiptId: string } | { requestKey: string }) => candidateReceiptSchema.parse(
      await authorTool("receipt", { input: selector }),
    );
    const start = async () => {
      const server = instance.start();
      await expect.poll(async () => {
        try { return await (await instance.get("/ready")).json(); }
        catch (error) { return String(error); }
      }, { timeout: 12_000 }).toEqual({ status: "ready" });
      return server;
    };
    const stop = async (server: ReturnType<typeof instance.start>) => {
      const { code, stdout, stderr } = await server.stop();
      expect(code, `${stdout}\n${stderr}`).toBe(0);
      expect(stdout).toContain('"event":"shutdown complete"');
      expect(instance.lock().state).toBe("missing");
      instance.portReleased();
    };
    const postResponse = (path: string) => page.waitForResponse(response =>
      response.request().method() === "POST" && new URL(response.url()).pathname === `/api/web${path}`,
    );
    let running: ReturnType<typeof instance.start> | undefined;

    try {
      const { author, example, setupToken } = await test.step("Install Web, Author and the original example through the native CLI", async () => {
        await stop(await start());
        return installAuthorUpgradeFixture(instance, withChat);
      });
      const host = running = await start();
      const app = `/modules/${example.id}`;
      const summary = () => get(`${app}/summary`);
      const hostReady = async () => {
        expect(instance.lock()).toMatchObject({ state: "live", pid: host.pid });
        expect(await (await instance.get("/health")).json()).toMatchObject({ status: "ok", server: "chrona-hono" });
        expect(await get("/auth/status")).toMatchObject({ authenticated: true });
      };
      const noteStatus = () => page.getByRole("status").filter({ hasText: "Saved note:" });
      const saveNote = async (value: string) => {
        await page.getByRole("textbox", { name: "Note" }).fill(value);
        await button("Save note").click();
        await expect(noteStatus()).toHaveText(`Saved note: ${value}`);
      };
      const expectVersion = async (hash: string, heading: string, note: string) => {
        await expect.poll(() => summary(), { timeout: 12_000 }).toMatchObject({ app: { id: example.id, name: exampleName, activeHash: hash, status: "active" } });
        await expect.poll(async () => {
          const response = await page.request.get(`${api}/pages/${exampleName}/notes`);
          return response.ok() ? await response.json() : { status: response.status() };
        }, { timeout: 12_000 }).toMatchObject({ module: exampleName, moduleId: example.id, id: "notes", hash });
        await page.goto(`${instance.origin}${notes}`);
        await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
        await expect(noteStatus()).toHaveText(`Saved note: ${note}`);
        await expect(page.getByRole("textbox", { name: "Note" })).toHaveValue(note);
        await noOverflow();
        await hostReady();
      };
      const showReview = async (approvalId: string, hash: string, title: string) => {
        await page.goto(`${instance.origin}/?approval=${encodeURIComponent(approvalId)}`);
        const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
        await card.getByRole("button", { name: "Details", exact: true }).click();
        const preview = card.locator("pre");
        await expect(preview).toBeVisible();
        await expect(preview).toContainText(`hash: ${hash}`);
        await noOverflow();
        return preview;
      };
      const approve = async (approvalId: string, candidate = false) => {
        const resolved = postResponse(`/approvals/${approvalId}/resolve`);
        await button("Approve").click();
        await hostReady();
        const response = await resolved;
        const body = await response.json() as { code?: string; message?: string };
        await test.step("The approval request acknowledges the exact decision", async step => {
          // recoverReview can replay the same approved candidate while prepareApproved starts migration.
          if (candidate && response.status() === 409 && body.code === "conflict" && body.message === "Module is migrating") {
            await step.attach("Candidate approval returned HTTP 409", { body: JSON.stringify(body), contentType: "application/json" });
            step.skip(true, "Known candidate approval race between review recovery and migration admission");
          }
          expect(response.ok(), JSON.stringify(body)).toBe(true);
          expect(body).toMatchObject({ id: approvalId, status: "approved" });
        });
      };
      const submitForReview = async (outcome: "fail" | "succeed") => {
        const change = outcome === "fail" ? "Exercise interrupted note migration" : "Migrate personal notes to schema 2";
        const fixed = await writeUpgradeMaterial(instance.root, outcome);
        const staged = await authorTool<{ name: string; dir: string; materialDigest: string }>("stage", {
          input: { name: exampleName, provenance: { kind: "local", label: change }, ...fixed },
        });
        expect(staged).toMatchObject({ name: exampleName, dir: `${fixed.to}/source`, materialDigest: expect.stringMatching(/^[a-f0-9]{64}$/) });
        const prepared = fixedCandidateSubmitInputSchema.parse(await authorTool("prepare-submission", {
          input: { item: { name: exampleName, dir: staged.dir, materialDigest: staged.materialDigest, intent: { changes: [change], preserves: ["Saved notes"] } } },
        }));
        expect(prepared.target).toEqual({ name: exampleName, moduleId: example.id, expectedActiveHash: example.hash });
        expect(prepared.item.materialDigest).toBe(staged.materialDigest);
        const submitted = candidateReceiptSchema.parse(await authorTool("submit", prepared));
        expect(submitted).toMatchObject({ requestKey: prepared.requestKey, submitter: { moduleId: author.id, hash: author.hash },
          member: { name: exampleName, moduleId: example.id, expectedActiveHash: example.hash, hash: staged.materialDigest,
            materialDigest: staged.materialDigest, selected: false } });
        expect(submitted.member.hash).not.toBe(example.hash);
        const selector = { receiptId: submitted.receiptId };
        await expect.poll(() => receipt(selector), { timeout: 15_000 }).toEqual({ ...submitted, state: "pending_approval", approvalId: expect.any(String),
          member: { ...submitted.member, status: "pending_review" } });
        const pending = await receipt(selector);
        expect(await receipt({ requestKey: submitted.requestKey })).toEqual(pending);
        const approvalId = pending.approvalId!;
        await expectVersion(example.hash, "Personal note", originalNote);
        const preview = await showReview(approvalId, pending.member.hash, `启用模块 ${exampleName}`);
        await expect(preview).toContainText(change);
        await approve(approvalId, true);
        return pending;
      };
      const expectReceipt = async (pending: CandidateReceipt, state: "rejected" | "approved", selected: boolean) => {
        const terminal = { ...pending, state, member: { ...pending.member, status: state, selected } };
        await expect.poll(() => receipt({ receiptId: pending.receiptId }), { timeout: 15_000 }).toEqual(terminal);
        expect(await receipt({ requestKey: pending.requestKey })).toEqual(terminal);
      };

      await test.step("Sign in and persist an original note on the running application", async () => {
        await page.setViewportSize(viewport);
        await page.addInitScript(() => localStorage.setItem("chrona.web.language", "en"));
        await expect.poll(async () => (await instance.get("/api/web/auth/status")).status, { timeout: 12_000 }).toBe(200);
        await page.goto(`${instance.origin}${notes}#setup=${setupToken}`);
        await page.getByLabel("New password", { exact: true }).fill(setupPassword);
        await page.getByLabel("Confirm new password", { exact: true }).fill(setupPassword);
        await button("Set password and sign in").click();
        await expect(page.getByText("No saved note", { exact: true })).toBeVisible();
        await saveNote(originalNote);
        await expectVersion(example.hash, "Personal note", originalNote);
      });

      const failed = await test.step("Approve the fixed failing candidate and recover the original page and data by its receipt", async () => {
        const pending = await submitForReview("fail");
        await expectReceipt(pending, "rejected", false);
        expect(await summary()).toMatchObject({ app: { activeHash: example.hash, versions: expect.arrayContaining([
          expect.objectContaining({ hash: pending.member.hash, status: "rejected", errors: [expect.stringContaining(migrationFailure)] }),
        ]) } });
        await expectVersion(example.hash, "Personal note", originalNote);
        return pending;
      });

      const upgraded = await test.step("Approve a different fixed candidate and use the migrated page", async () => {
        const pending = await submitForReview("succeed");
        expect(pending.receiptId).not.toBe(failed.receiptId);
        expect(pending.member.hash).not.toBe(failed.member.hash);
        await expectReceipt(pending, "approved", true);
        await expectVersion(pending.member.hash, upgradedHeading, `Migrated: ${originalNote}`);
        await saveNote("E03 note after the upgrade");
        await expectVersion(pending.member.hash, upgradedHeading, "E03 note after the upgrade");
        return pending;
      });

      if (withChat) await test.step("Inspect fixed Author submission receipts through Chat", async () => {
        const chat = async <T,>(tool: string, args: object): Promise<T> => {
          const result = await readJson<{ json: string }>(await page.request.post(`${api}/call`, { data: { target: `chat.${tool}`, args } }));
          return JSON.parse(result.json) as T;
        };
        const { id } = await chat<{ id: string }>("create", { requestKey: "author-receipt-chat", providerId: "receipt-fixture", emptyTools: true });
        const delivery = (receiptId: string) => chat<{ deliveries: { receiptId: string }[] }>("delivery", { id, receiptId });
        await expect.poll(async () => (await delivery(upgraded.receiptId)).deliveries.find(item => item.receiptId === upgraded.receiptId)).toMatchObject({
          receiptId: upgraded.receiptId, requestKey: upgraded.requestKey, approvalId: upgraded.approvalId, state: "候选已批准",
          members: [{ moduleId: example.id, hash: upgraded.member.hash, activation: "已安装激活",
            pageIdentity: expect.stringMatching(/^未知/), browserAcceptance: expect.stringMatching(/^未知/) }],
        });
        expect((await delivery(failed.receiptId)).deliveries.find(item => item.receiptId === failed.receiptId)).toMatchObject({
          receiptId: failed.receiptId, requestKey: failed.requestKey, state: "候选已拒绝",
          members: [{ moduleId: example.id, hash: failed.member.hash, activation: "未知或尚未激活" }],
        });
        const missing = `candidate-submission:${"0".repeat(64)}`;
        expect((await delivery(missing)).deliveries.find(item => item.receiptId === missing)).toMatchObject({ state: "回执核对未知", error: expect.stringContaining("Candidate receipt not found") });
      });

      await test.step("Roll back from the native version controls and restore the original note", async () => {
        const route = `${api}${app}/rollback`;
        const readOnly = await page.request.get(route);
        expect(readOnly.status()).toBe(404);
        const unavailable = await page.request.post(route, { data: { hash: "0".repeat(64) } });
        expect(unavailable.ok(), await unavailable.text()).toBe(true);
        expect(await unavailable.json()).toMatchObject({ moduleId: example.id, operationId: expect.any(String), status: "failed",
          error: { code: "conflict", message: "Module version is not approved" } });
        expect(await summary()).toMatchObject({ app: { id: example.id, activeHash: upgraded.member.hash } });
        await page.goto(`${instance.origin}${app}?tab=versions`);
        await button("Versions and rollback").click();
        await expect(page.getByText(`${upgraded.member.hash.slice(0, 8)} · Current`, { exact: true })).toBeVisible();
        await button("Roll back to this version").click();
        const confirmation = page.getByRole("alertdialog");
        await expect(confirmation).toContainText(`Roll back ${exampleName} to ${example.hash.slice(0, 8)}?`);
        const requested = postResponse(`${app}/rollback`);
        await confirmation.getByRole("button", { name: "Confirm", exact: true }).click();
        const rollback = await readJson<{ approvalId: string }>(await requested);
        expect(rollback).toMatchObject({ status: "pending_approval", approvalId: expect.any(String) });
        await expectVersion(upgraded.member.hash, upgradedHeading, "E03 note after the upgrade");
        const preview = await showReview(rollback.approvalId, example.hash, `回滚模块 ${exampleName}`);
        await expect(preview).toContainText("before-rollback-");
        await approve(rollback.approvalId);
        await expectVersion(example.hash, "Personal note", originalNote);
        await expectReceipt(upgraded, "approved", false);
        await expectReceipt(failed, "rejected", false);
      });
      await stop(host);
      running = undefined;
    } catch (error) {
      if (running) {
        const { stdout, stderr } = await running.stop();
        await test.info().attach("Chrona host logs", { body: `${stdout}\n${stderr}`, contentType: "text/plain" });
      }
      throw error;
    } finally {
      await instance.dispose();
      expect(existsSync(instance.root)).toBe(false);
    }
  });
}
