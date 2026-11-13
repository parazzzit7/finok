import { expect, test, type Page } from "@playwright/test";
import { seedState } from "../src/lib/seed";
import type { FinanceState } from "../src/lib/types";
import { todayDateOnly } from "../src/lib/dateOnly";
import { installFinokDeviceState, readFinokDeviceState } from "./finokDeviceState";

async function openAssistant(page: Page) {
  await page.getByRole("button", { name: "Настройки", exact: true }).click();
  await page.locator(".settings-section-list").getByRole("button", { name: /^Помощник/ }).click();
}

function restaurantFixture(today: string): Pick<FinanceState, "accounts" | "categories" | "transactions"> {
  return {
    accounts: [
      { id: "alpha", name: "Кредитка Альфа", type: "credit", currency: "RUB", initialBalance: 0, icon: "💳" },
      { id: "cash", name: "Наличные", type: "cash", currency: "RUB", initialBalance: 0, icon: "💵" },
      { id: "sber", name: "Сбер", type: "debit", currency: "RUB", initialBalance: 0, icon: "🏦" },
      { id: "tg", name: "TG VISA", type: "debit", currency: "USD", initialBalance: 0, icon: "💳" }
    ],
    categories: [{ id: "food", name: "Рестораны", icon: "🍽️", type: "expense", order: 0 }],
    transactions: [
      { id: "restaurant", type: "expense", title: "Ресторан", amount: 6000, baseAmount: 6000, accountId: "alpha", categoryId: "food", date: today, parts: [
        { id: "alpha-out", accountId: "alpha", currency: "RUB", amount: 4000, baseAmount: 4000, exchangeRate: 1, direction: "out" },
        { id: "cash-out", accountId: "cash", currency: "RUB", amount: 2000, baseAmount: 2000, exchangeRate: 1, direction: "out" }
      ] },
      { id: "cash-refund", type: "reimbursement", title: "Компенсация наличными", amount: 2000, baseAmount: 2000, accountId: "cash", linkedExpenseId: "restaurant", date: today, parts: [{ id: "cash-in", accountId: "cash", currency: "RUB", amount: 2000, baseAmount: 2000, exchangeRate: 1, direction: "in" }], compensation: { expenseEquivalent: 2000, expenseCurrency: "RUB", receivedAmount: 2000, receivedCurrency: "RUB" } },
      { id: "sber-refund", type: "reimbursement", title: "Компенсация на Сбер", amount: 1000, baseAmount: 1000, accountId: "sber", linkedExpenseId: "restaurant", date: today, parts: [{ id: "sber-in", accountId: "sber", currency: "RUB", amount: 1000, baseAmount: 1000, exchangeRate: 1, direction: "in" }], compensation: { expenseEquivalent: 1000, expenseCurrency: "RUB", receivedAmount: 1000, receivedCurrency: "RUB" } },
      { id: "tg-refund", type: "reimbursement", title: "Компенсация в USD", amount: 20, baseAmount: 2000, accountId: "tg", linkedExpenseId: "restaurant", date: today, parts: [{ id: "tg-in", accountId: "tg", currency: "USD", amount: 20, baseAmount: 2000, exchangeRate: 100, direction: "in" }], compensation: { expenseEquivalent: 2000, expenseCurrency: "RUB", receivedAmount: 20, receivedCurrency: "USD", rate: { fromCurrency: "RUB", toCurrency: "USD", value: 100 } } },
      { id: "large", type: "expense", title: "Большая покупка", amount: 9000, baseAmount: 9000, accountId: "alpha", categoryId: "food", date: today, parts: [{ id: "large-out", accountId: "alpha", currency: "RUB", amount: 9000, baseAmount: 9000, exchangeRate: 1, direction: "out" }] }
    ]
  };
}

test("assistant previews and commits one split expense with two account movements", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "iphone-390", "Targeted mobile accounting flow");
  const today = todayDateOnly();
  await installFinokDeviceState(page, {
    ...seedState,
    dataMode: "user",
    onboardingCompleted: true,
    accounts: [
      { id: "alpha", name: "Кредитка Альфа", type: "credit", currency: "RUB", initialBalance: 0, icon: "💳" },
      { id: "cash", name: "Наличные", type: "cash", currency: "RUB", initialBalance: 0, icon: "💵" }
    ],
    chatDefaults: { currency: "RUB", mode: "local" },
    chatMessages: [],
    transactions: []
  });
  await openAssistant(page);
  const composer = page.locator(".chat-input input").first();
  await composer.fill("Ростикс 500 ₽ с Альфы 300 ₽ наличными");
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
  const preview = page.locator(".chat-message.system").last();
  await expect(preview).toContainText("800");
  await expect(preview).toContainText("Кредитка Альфа");
  await expect(preview).toContainText("Наличные");
  await composer.fill("подтверждаю");
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(page.locator(".chat-message.system").last()).toContainText("Операция сохранена");
  const saved = await readFinokDeviceState(page);
  const operation = saved?.transactions[0];
  expect(operation?.amount).toBe(800);
  expect(operation?.parts?.map(part => [part.accountId, part.amount, part.direction])).toEqual([["alpha", 500, "out"], ["cash", 300, "out"]]);
  expect(operation?.date).toBe(today);
});

test("history and card keep gross expense, scoped payments, and compensation details readable", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "iphone-390", "Targeted mobile accounting flow");
  const today = todayDateOnly();
  await installFinokDeviceState(page, { ...seedState, dataMode: "user", onboardingCompleted: true, chatMessages: [], ...restaurantFixture(today) });

  await page.locator(".mobile-nav").getByRole("button", { name: "Операции", exact: true }).click();
  const restaurant = page.locator(".transaction").filter({ hasText: "Ресторан" }).first();
  await expect(restaurant).toContainText(/6\s?000/);
  await expect(restaurant).toContainText(/1\s?000/);
  await expect(restaurant).toContainText("Кредитка Альфа");
  await expect(page.locator(".transaction").filter({ hasText: "Большая покупка" })).toContainText(/9\s?000/);
  await restaurant.click();
  const editor = page.locator(".transaction-editor-sheet");
  await expect(editor).toContainText("Оплачено");
  await expect(editor).toContainText("Кредитка Альфа");
  await expect(editor).toContainText("Наличные");
  await expect(editor).toContainText("Компенсации");
  await expect(editor).toContainText("TG VISA");
  await expect(editor).toContainText("1 USD = 100 RUB");
  await expect(editor).toContainText("Финансовый результат");
  await expect(editor.getByRole("button", { name: "Компенсировать", exact: true })).toBeVisible();
  await expect(editor.getByRole("button", { name: "В архив", exact: true })).toBeVisible();
  await expect(editor.getByRole("button", { name: "Сохранить изменения", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await editor.getByRole("button", { name: /Оплачено/ }).click();
  await expect(editor.getByRole("heading", { name: "Оплачено", exact: true })).toBeVisible();
  await expect(editor.getByLabel("Сумма оплаты 1")).toHaveValue("4000");
  await expect(editor.getByLabel("Сумма оплаты 2")).toHaveValue("2000");
  await editor.getByRole("button", { name: "← К операции", exact: true }).click();
  await editor.getByRole("button", { name: "Закрыть" }).click();

  await page.locator(".mobile-nav").getByRole("button", { name: "Деньги", exact: true }).click();
  await page.locator('.account-card[data-account-id="alpha"]').click();
  const recent = page.locator(".account-recent-transactions");
  await expect(recent).toContainText("Ресторан");
  await expect(recent).toContainText(/−\s?4\s?000/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});
