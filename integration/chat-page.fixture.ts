import type { APIResponse, Page } from "@playwright/test";
import { expect } from "../browser-test.fixture";
import { model, password, setupKey } from "./chat-recovery.fixture";

export const composer = (page: Page) => page.locator(".chat-composer textarea");
export const thread = (page: Page) => page.locator(".chat-scroller .chat-thread");
export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

export async function readJson<T>(response: APIResponse): Promise<T> {
  const body = await response.text();
  expect(response.ok(), body).toBe(true);
  return JSON.parse(body) as T;
}

export async function chooseModel(page: Page) {
  await page.locator(".chat-model-button").click();
  const dialog = page.getByRole("dialog", { name: "Select model" });
  await expect(dialog.getByRole("button", { name: "Local · Alternate", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Local · Fixture", exact: true }).click();
  await dialog.getByRole("button").filter({ has: page.getByText(model.label, { exact: true }) }).click();
  await expect(page.locator(".chat-model-button")).toHaveText(model.label);
}

export async function openFreshChat(page: Page, origin: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("chrona.web.language", "en"));
  await readJson(await page.request.post(`${origin}/api/web/auth/setup`, { headers: { Authorization: `Bearer ${setupKey}` }, data: { password } }));
  await page.goto(`${origin}/p/chat/main?new=1`);
  await chooseModel(page);
}
