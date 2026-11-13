import test from "node:test";
import assert from "node:assert/strict";
import { buildFinOKWidgetSnapshot } from "../src/lib/iosWidgetSnapshot";
import type { FinanceState } from "../src/lib/types";

const state: FinanceState = {
  accounts: [
    { id: "cash", name: "Наличные", type: "cash", currency: "RUB", initialBalance: 1000, icon: "💵" },
    { id: "card", name: "Кредитка", type: "credit_card", baseKind: "credit_card", currency: "USD", initialBalance: 0, icon: "💳" },
    { id: "archive", name: "Архив", type: "debit_card", currency: "RUB", initialBalance: 50, icon: "◌", archived: true },
  ],
  categories: [{ id: "food", name: "Еда", type: "expense", icon: "🍜", color: "#EF4444" }],
  transactions: [
    { id: "new", type: "expense", amount: 12, accountId: "card", categoryId: "food", title: "Кофе", date: "2026-08-29" },
    { id: "income", type: "income", amount: 500, accountId: "cash", date: "2026-08-29" },
    { id: "plan", type: "expense", amount: 10, accountId: "cash", date: "2026-08-30" },
    { id: "old", type: "expense", amount: 100, accountId: "cash", categoryId: "food", date: "2026-08-29" },
    { id: "cancelled", type: "expense", amount: 5, accountId: "cash", date: "2026-08-29", recordStatus: "cancelled", cancellation: { id: "c", cancelledAt: "2026-08-29T12:00:00Z", effectiveDate: "2026-08-29", reason: "Ошибка" } },
  ],
  auditEvents: [
    { id: "a1", entityType: "transaction", entityId: "new", action: "create", createdAt: "2026-08-29T12:00:00Z" },
    { id: "a2", entityType: "transaction", entityId: "old", action: "create", createdAt: "2026-08-29T08:00:00Z" },
  ],
  budgets: [], forecasts: [], products: [], portfolio: [], goals: [], hiddenDashboardWidgets: [], showArchivedData: false,
  baseCurrency: "RUB", exchangeRates: [], reserveAccountIds: [],
};

test("widget snapshot exports only factual today's expenses in display order", () => {
  const snapshot = buildFinOKWidgetSnapshot(state, { now: new Date(2026, 7, 29, 15), generatedAt: "2026-08-29T12:00:00.000Z" });
  assert.equal(snapshot.localDate, "2026-08-29");
  assert.deepEqual(snapshot.todayExpenses.map(item => item.id), ["new", "old"]);
  assert.deepEqual(snapshot.todayExpenses[0], { id: "new", categoryName: "Еда", categoryIcon: "🍜", categoryColor: "#EF4444", amount: 12, currency: "USD" });
  assert.equal("transactions" in snapshot, false);
});

test("widget account values reuse ledger and credit-account presentation", () => {
  const snapshot = buildFinOKWidgetSnapshot(state, { now: new Date(2026, 7, 29, 15) });
  assert.deepEqual(snapshot.accounts.map(item => ({ id: item.id, balance: item.displayBalance, active: item.active })), [
    { id: "cash", balance: 1400, active: true },
    { id: "card", balance: 12, active: true },
    { id: "archive", balance: 50, active: false },
  ]);
});

test("widget snapshot contains no drafts, forecasts, transaction notes, or full finance state", () => {
  const snapshot = buildFinOKWidgetSnapshot({ ...state, operationDrafts: [{ id: "draft", status: "incomplete", operationType: "expense", amount: 99, sourceAccountId: "cash", date: "2026-08-29", source: "manual", createdAt: "2026-08-29T10:00:00Z", updatedAt: "2026-08-29T10:00:00Z", missingFields: [], warnings: [] }] }, { now: new Date(2026, 7, 29, 15) });
  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes("draft"), false);
  assert.equal(serialized.includes("forecasts"), false);
  assert.equal(serialized.includes("Кофе"), false);
  assert.equal(serialized.includes("initialBalance"), false);
});
