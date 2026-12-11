import { expect, test } from "@playwright/test";
import { seedState } from "../src/lib/seed";
import { installFinokDeviceState, readFinokDeviceState } from "./finokDeviceState";
import { expectNoPageOverflow } from "./mobileAssertions";

test("editing existing goal savings updates progress without moving money", async ({ page }) => {
  await installFinokDeviceState(page, {
    ...seedState,
    dataMode: "user",
    onboardingCompleted: true,
    accounts: [{ id: "savings", name: "Копилка", type: "cash", currency: "RUB", initialBalance: 1000, icon: "💵" }],
    transactions: [],
    budgets: [],
    forecasts: [],
    goals: [{ id: "trip", name: "Поездка", targetAmount: 10000, accountId: "savings", currentAmount: 500 }]
  });

  const desktopNav = page.locator(".desktop-nav");
  const nav = await desktopNav.isVisible() ? desktopNav : page.locator(".mobile-nav");
  const openGoals = async () => {
    await nav.getByRole("button", { name: "План", exact: true }).click();
    await page.getByRole("button", { name: "Цели", exact: true }).click();
  };
  const balance = page.locator(".today-money > strong");
  await expect(balance).toHaveText(/1\s000,00\s₽/);
  const original = (await readFinokDeviceState(page))!;

  await openGoals();
  await expect(page.getByText("15%", { exact: true })).toBeVisible();
  const edit = page.getByRole("button", { name: "Изменить накопления: Поездка" });
  await edit.click();
  const savings = page.getByRole("textbox", { name: "Накоплено по цели" });
  await expect(savings).toBeFocused();
  await expect(savings).toHaveValue("1500");
  await expectNoPageOverflow(page);

  await savings.fill("-1");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Введите сумму от нуля" })).toBeVisible();
  await expect(page.getByText("15%", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Отмена", exact: true }).click();
  await expect(edit).toBeFocused();
  expect((await readFinokDeviceState(page))?.goals[0].manualSavedAmount).toBeUndefined();

  await edit.click();
  await savings.fill("2 500,50");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page.getByText("25%", { exact: true })).toBeVisible();
  await expect(page.getByText(/2\s500,50\s₽/)).toBeVisible();
  await expect.poll(async () => (await readFinokDeviceState(page))?.goals[0].manualSavedAmount).toBe(2500.50);
  await page.reload();
  await openGoals();
  await expect(page.getByText("25%", { exact: true })).toBeVisible();

  await edit.click();
  await savings.fill("0");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page.getByText("0%", { exact: true })).toBeVisible();
  await expect.poll(async () => (await readFinokDeviceState(page))?.goals[0].manualSavedAmount).toBe(0);
  const saved = (await readFinokDeviceState(page))!;
  expect(saved.goals[0]).toEqual({ ...original.goals[0], manualSavedAmount: 0 });
  expect(saved.accounts).toEqual(original.accounts);
  expect(saved.transactions).toEqual(original.transactions);

  await nav.getByRole("button", { name: "Сегодня", exact: true }).click();
  await expect(balance).toHaveText(/1\s000,00\s₽/);
});
