import assert from "node:assert/strict";
import test from "node:test";
import { forecastCashFlows } from "../src/lib/forecastProjection";
import type { Account, Forecast, Transaction } from "../src/lib/types";

const account: Account = { id: "cash", name: "Карта", type: "debit_card", currency: "RUB", initialBalance: 0, icon: "💳" };
const expense: Forecast = { id: "expense", type: "expense", repeat: "once", amount: 10_000, accountId: "cash", categoryId: "food", startDate: "2026-09-07" };
const income: Forecast = { id: "income", type: "income", repeat: "once", amount: 50_000, accountId: "cash", categoryId: "salary", startDate: "2026-09-10" };
const input = (forecasts: Forecast[], transactions: Transaction[] = []) => ({ forecasts, transactions, accounts: [account], from: "2026-09-01", to: "2026-11-30", baseCurrency: "RUB", rates: [] });

test("future factual expense replaces a completed forecast occurrence exactly once", () => {
  const before = forecastCashFlows(input([expense, income]));
  const completed: Forecast = { ...expense, occurrenceActions: [{ id: "done", occurrenceDate: "2026-09-07", action: "completed", transactionId: "fact", createdAt: "2026-09-01T10:00:00.000Z" }] };
  const fact: Transaction = { id: "fact", type: "expense", amount: 10_000, baseAmount: 10_000, accountId: "cash", categoryId: "food", date: "2026-09-07", parts: [{ id: "part", accountId: "cash", currency: "RUB", amount: 10_000, baseAmount: 10_000, exchangeRate: 1, direction: "out" }] };
  const after = forecastCashFlows(input([completed, income], [fact]));
  const delta = (flows: ReturnType<typeof forecastCashFlows>) => flows.reduce((sum, item) => sum + (item.type === "income" ? item.baseAmount : -item.baseAmount), 0);
  assert.equal(delta(before), 40_000);
  assert.equal(delta(after), 40_000);
  assert.equal(after.filter(item => item.type === "expense").length, 1);
});

test("future factual income is projected without changing the current balance input", () => {
  const fact: Transaction = { id: "income", type: "income", amount: 500, baseAmount: 500, accountId: "cash", date: "2026-09-10" };
  assert.deepEqual(forecastCashFlows(input([], [fact])).map(item => [item.type, item.baseAmount, item.source]), [["income", 500, "transaction"]]);
});
