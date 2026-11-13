import { expect, test } from "@playwright/test";
import { seedState } from "../src/lib/seed";
import { installLegacyFinokState, readFinokDeviceState } from "./finokDeviceState";

test("legacy localStorage state migrates once to IndexedDB and survives reload", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "iphone-390", "One target iPhone viewport is sufficient for persistence migration");
  const legacyState = {
    ...seedState,
    stateSchemaVersion: 9 as const,
    dataMode: "user" as const,
    accounts: seedState.accounts.map(account => account.id === "card" ? { ...account, name: "Legacy migration card" } : account)
  };

  await installLegacyFinokState(page, legacyState);
  await expect(page.getByRole("heading", { name: "Сегодня", exact: true })).toBeVisible();
  await page.locator(".mobile-nav").getByRole("button", { name: "Деньги", exact: true }).click();
  await expect(page.getByText("Legacy migration card", { exact: true })).toBeVisible();
  await expect.poll(async () => (await readFinokDeviceState(page))?.stateSchemaVersion).toBe(13);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("finok-state-v1"))).toBeNull();

  await page.reload();
  await page.locator(".mobile-nav").getByRole("button", { name: "Деньги", exact: true }).click();
  await expect(page.getByText("Legacy migration card", { exact: true })).toBeVisible();
});
