import type { Page } from "@playwright/test";
import { viewports } from "./browser-test.fixture";
import { expect, test } from "./registered-page-browser.fixture";

test.use({ workbenchState: "row-actions" });

const settingsPath = "/modules/workbench-id?tab=settings";
const settingsApi = "/api/web/modules/workbench-id/settings";
const longHost = `${"east-region-build-host-".repeat(5)}01.test`;
const row = (page: Page, name: string) => page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
const button = (scope: Pick<Page, "getByRole">, name: string) => scope.getByRole("button", { name, exact: true });
const itemAction = (actionId: string) => ({ action: "item-action", collection: "hosts", itemKey: "primary", actionId });

async function openSettings(page: Page, origin: string) {
  await page.goto(`${origin}${settingsPath}`);
  await page.locator('input[name="password"]').fill("workbench-password");
  await page.locator('form button[type="submit"]').click();
}

test("[WEB-068] host actions wait for confirmation, refresh host state and report results alongside the legacy action", async ({ page, workbenchOrigin }) => {
  const releaseInitialRead = Promise.withResolvers<void>();
  const releaseUpdate = Promise.withResolvers<void>();
  const releaseRefresh = Promise.withResolvers<void>();
  const posts: unknown[] = [];
  let reads = 0;
  await page.route(url => url.pathname === settingsApi, async route => {
    const request = route.request();
    if (request.method() === "GET") {
      reads++;
      await (reads === 1 ? releaseInitialRead.promise : releaseRefresh.promise);
    } else {
      const command = request.postDataJSON();
      posts.push(command);
      if (command.actionId === "update") await releaseUpdate.promise;
    }
    await route.continue();
  });
  try {
    await openSettings(page, workbenchOrigin);
    await expect.poll(() => reads).toBe(1);
    await expect(page.getByRole("status").getByText("Loading…", { exact: true })).toBeVisible();
    await expect(button(page, "Update host")).toHaveCount(0);
    releaseInitialRead.resolve();

    const host = row(page, "Build host");
    const update = button(host, "Update host");
    const cancelUpdate = button(host, "Cancel update");
    const rollback = button(host, "Roll back");
    const confirm = page.getByRole("alertdialog");
    await expect(update).toBeEnabled();
    await expect(cancelUpdate).toHaveCount(0);
    await expect(rollback).toHaveCount(0);
    await update.click();
    await expect(confirm).toHaveAccessibleName("Request a host update?");
    await expect(confirm).toHaveAccessibleDescription("Build host");
    await expect(button(confirm, "Cancel")).toBeFocused();
    expect(posts).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    expect(posts).toEqual([]);

    await update.click();
    await button(confirm, "Confirm").click();
    await expect.poll(() => posts).toEqual([itemAction("update")]);
    await expect(update).toBeDisabled();
    await expect(button(row(page, longHost), "Roll back")).toBeDisabled();
    await expect(host.getByText("Update available")).toBeVisible();
    await expect(cancelUpdate).toHaveCount(0);
    expect(reads).toBe(1);
    releaseUpdate.resolve();

    await expect.poll(() => reads).toBeGreaterThan(1);
    await expect(page.getByRole("status").getByText("Update requested", { exact: true })).toBeVisible();
    await expect(host.getByText("Update available")).toBeVisible();
    releaseRefresh.resolve();
    await expect(host.getByText("Update pending")).toBeVisible();
    await expect(update).toHaveCount(0);
    await expect(cancelUpdate).toBeEnabled();
    await cancelUpdate.click();
    await expect(host.getByText("Update canceled")).toBeVisible();
    await expect(cancelUpdate).toHaveCount(0);
    await expect(rollback).toBeEnabled();
    expect(posts).toEqual([itemAction("update"), itemAction("cancel")]);

    await rollback.click();
    await expect(confirm).toHaveAccessibleName("Request a host rollback?");
    await expect(confirm).toHaveAccessibleDescription("Build host");
    await button(confirm, "Confirm").click();
    await expect(page.getByRole("alert").getByText("Rollback unavailable", { exact: true })).toBeVisible();
    await expect(rollback).toBeEnabled();
    await expect(host.getByText("Update canceled")).toBeVisible();
    expect(posts).toEqual([itemAction("update"), itemAction("cancel"), itemAction("rollback")]);

    await button(host, "Test connection").click();
    await expect(page.getByRole("status").getByText("Connection failed", { exact: true })).toBeVisible();
    await expect(host.getByText("Host unreachable")).toBeVisible();
    expect(posts).toEqual([itemAction("update"), itemAction("cancel"), itemAction("rollback"), itemAction("test")]);
  } finally {
    releaseInitialRead.resolve();
    releaseUpdate.resolve();
    releaseRefresh.resolve();
  }
});

test("[WEB-068] row allowlists, empty collections and host confirmation fit three viewports in both themes and languages", async ({ page, workbenchOrigin }, testInfo) => {
  const posts: unknown[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && new URL(request.url()).pathname === settingsApi) posts.push(request.postDataJSON());
  });
  await openSettings(page, workbenchOrigin);
  await expect(row(page, "Build host")).toBeVisible();
  for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) {
    await page.evaluate(({ language, theme }) => {
      localStorage.setItem("chrona.web.language", language);
      localStorage.setItem("chrona.theme", theme);
    }, { language, theme });
    await page.reload();
    const english = language === "en";
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.getByRole("heading", { name: english ? "Remote hosts" : "远端主机", exact: true })).toBeVisible();
    await expect(page.getByText(english ? "No items yet." : "暂无记录。", { exact: true })).toBeVisible();
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      const suffix = `${viewport.width}-${language}-${theme}`;
      const fallback = row(page, longHost);
      const marked = row(page, "Build host");
      const offline = row(page, "Offline host");
      const legacy = english ? "Test connection" : "测试连接";
      for (const label of ["Update host", "Cancel update", "Roll back", legacy]) await expect(button(fallback, label)).toBeVisible();
      await expect(marked.getByRole("button")).toHaveCount(4);
      await expect(offline.getByRole("button")).toHaveCount(3);
      await expect(button(offline, legacy)).toBeVisible();
      for (const host of [marked, fallback, offline]) {
        expect(await host.evaluate(element => {
          const { left, right } = element.getBoundingClientRect();
          return [...element.querySelectorAll("button")].every(button => {
            const bounds = button.getBoundingClientRect();
            return bounds.width > 0 && bounds.left >= left && bounds.right <= right;
          });
        })).toBe(true);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      if (viewport.width === 390) {
        expect(await fallback.evaluate(element => {
          const title = element.querySelector('.ui-item-main')!.getBoundingClientRect();
          return [...element.querySelectorAll('button')].every(button => {
            const rect = button.getBoundingClientRect();
            return rect.top >= title.bottom && rect.height >= 44;
          });
        })).toBe(true);
      }
      await page.screenshot({ path: testInfo.outputPath(`host-actions-${suffix}.png`) });

      await button(fallback, "Roll back").click();
      const confirm = page.getByRole("alertdialog", { name: "Request a host rollback?" });
      await expect(confirm).toHaveAccessibleDescription(longHost);
      expect(await confirm.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      const cancel = button(confirm, english ? "Cancel" : "取消");
      await expect(cancel).toBeFocused();
      if (viewport.width === 390) await page.screenshot({ path: testInfo.outputPath(`host-confirm-${suffix}.png`) });
      await cancel.click();
      await expect(confirm).toBeHidden();
      expect(posts).toEqual([]);
    }
  }
});
