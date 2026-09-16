import { expect, test, type Page } from "@playwright/test";
import { seedState } from "../src/lib/seed";
import { installFinokDeviceState, readFinokDeviceState } from "./finokDeviceState";

async function openAssistant(page: Page) {
  await page.getByRole("button", { name: "Настройки", exact: true }).click();
  await page.locator(".settings-section-list").getByRole("button", { name: /^Помощник/ }).click();
}

test("assistant previews and commits one split expense with two account movements", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "iphone-390", "Targeted mobile accounting flow");
  const today = new Date().toISOString().slice(0, 10);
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
