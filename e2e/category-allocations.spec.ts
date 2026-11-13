import { expect, test } from "@playwright/test";
import { seedState } from "../src/lib/seed";
import { installFinokDeviceState, readFinokDeviceState } from "./finokDeviceState";

test("category allocations persist on one expense without creating extra account movements", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "iphone-390", "Targeted category allocation flow");
  await installFinokDeviceState(page, {
    ...seedState,
    dataMode: "user",
    transactions: []
  });

  await page.locator(".mobile-nav").getByRole("button", { name: "Операции", exact: true }).click();
  await page.getByRole("button", { name: "Добавить", exact: true }).click();
  await page.getByLabel("Сумма").fill("3000");
  await page.locator(".operation-sheet .quick-categories").getByRole("button", { name: /Еда$/ }).click();
  await page.getByRole("button", { name: "Разбить по категориям", exact: true }).click();

  const allocations = page.locator(".operation-advanced-sheet");
  await allocations.getByLabel("Сумма категории 1").fill("1000");
  await allocations.getByRole("button", { name: "Добавить категорию", exact: true }).click();
  await allocations.getByLabel("Категория части 2").selectOption("transport");
  await allocations.getByLabel("Сумма категории 2").fill("2000");
  await expect(allocations.getByText("Распределено: 3000 RUB.")).toBeVisible();
  await allocations.getByRole("button", { name: "Закрыть форму", exact: true }).click();
  await page.getByRole("button", { name: "Сохранить расход", exact: true }).click();

  const state = await readFinokDeviceState(page);
  expect(state?.transactions).toHaveLength(1);
  expect(state?.transactions[0].parts).toHaveLength(1);
  expect(state?.transactions[0].allocations?.map(item => [item.categoryId, item.amount, item.baseAmount])).toEqual([
    ["food", 1000, 1000],
    ["transport", 2000, 2000]
  ]);
});
