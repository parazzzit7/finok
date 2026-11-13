import test from "node:test";
import assert from "node:assert/strict";
import { parseChatOperationMessage } from "../src/services/chatOperationParser";
import { mergePendingOperation } from "../src/services/pendingOperationService";
import { commitPendingOperation } from "../src/services/operationCommitService";
import { accountBalanceFromLedger, buildLedgerEntries } from "../src/lib/ledger";
import { expenseCompensationSummary } from "../src/lib/money";
import { FinanceState, Transaction } from "../src/lib/types";
import { ChatContext } from "../src/types/operations";
import { paymentPartsError } from "../src/services/operationValidator";

const accounts = [
  { id: "alpha", name: "Кредитка Альфа", type: "credit" as const, currency: "RUB", initialBalance: 0, icon: "💳" },
  { id: "cash", name: "Наличные", type: "cash" as const, currency: "RUB", initialBalance: 0, icon: "💵" },
  { id: "tg", name: "TG VISA", type: "debit" as const, currency: "USD", initialBalance: 100, icon: "💳" }
];
const context: ChatContext = { accounts, categories: [], knownAssets: [], currentDate: new Date(2026, 8, 3, 12), timeZone: "Europe/Moscow", defaultCurrency: "RUB" };

test("assistant keeps a multi-account payment as one logical operation", () => {
  const pending = mergePendingOperation(null, parseChatOperationMessage("Ростикс 500 ₽ с Альфы 300 ₽ наличными", null, context));
  assert.equal(pending.status, "awaiting_confirmation");
  assert.equal(pending.fields.amount, 800);
  assert.deepEqual(pending.fields.paymentParts?.map(part => [part.accountId, part.amount]), [["alpha", 500], ["cash", 300]]);

  const created: Array<Omit<Transaction, "id">> = [];
  const result = commitPendingOperation(pending, { addTransaction: tx => { created.push(tx); return "expense"; }, addInvestmentAsset: () => "asset" });
  assert.equal(result.ok, true);
  assert.equal(created.length, 1);
  assert.equal(created[0].amount, 800);
  assert.deepEqual(created[0].parts?.map(part => [part.accountId, part.amount, part.direction]), [["alpha", 500, "out"], ["cash", 300, "out"]]);
});

test("incomplete or conflicting split remains a draft", () => {
  const incomplete = mergePendingOperation(null, parseChatOperationMessage("Ресторан на 1600 ₽, 1000 с Альфы", null, context));
  assert.equal(incomplete.status, "collecting_fields");
  assert.ok(incomplete.missingFields.includes("paymentParts"));

  const conflict = mergePendingOperation(null, parseChatOperationMessage("Ресторан на 800 ₽, 500 с Альфы и 500 наличными", null, context));
  assert.equal(conflict.status, "collecting_fields");
  assert.ok(conflict.missingFields.includes("paymentParts"));
});

test("chat correction replaces split allocations without changing the logical total", () => {
  const initial = mergePendingOperation(null, parseChatOperationMessage("Ростикс 500 ₽ с Альфы 300 ₽ наличными", null, context));
  const corrected = mergePendingOperation(initial, parseChatOperationMessage("Нет, с Альфы 400, наличными 400", initial, context));
  assert.equal(corrected.status, "awaiting_confirmation");
  assert.equal(corrected.fields.amount, 800);
  assert.deepEqual(corrected.fields.paymentParts?.map(part => [part.accountId, part.amount]), [["alpha", 400], ["cash", 400]]);
});

test("FX compensation credits its actual USD amount and retains the RUB equivalent", () => {
  const expense: Transaction = { id: "expense", type: "expense", amount: 1600, baseAmount: 1600, accountId: "alpha", date: "2026-09-03", parts: [
    { id: "alpha-out", accountId: "alpha", currency: "RUB", amount: 1600, baseAmount: 1600, exchangeRate: 1, direction: "out" }
  ] };
  const reimbursement: Transaction = { id: "refund", type: "reimbursement", amount: 1, baseAmount: 100, accountId: "tg", linkedExpenseId: "expense", date: "2026-09-03", parts: [
    { id: "tg-in", accountId: "tg", currency: "USD", amount: 1, baseAmount: 100, exchangeRate: 100, direction: "in" }
  ], compensation: { expenseEquivalent: 100, expenseCurrency: "RUB", receivedAmount: 1, receivedCurrency: "USD", rate: { fromCurrency: "RUB", toCurrency: "USD", value: 100 } } };
  const state: FinanceState = { accounts, categories: [], transactions: [expense, reimbursement], budgets: [], forecasts: [], products: [], portfolio: [], goals: [], hiddenDashboardWidgets: [], showArchivedData: true, baseCurrency: "RUB", exchangeRates: [], reserveAccountIds: [] };
  const balance = accountBalanceFromLedger(100, "tg", buildLedgerEntries(state));
  assert.equal(balance, 101);
  assert.deepEqual(expenseCompensationSummary(expense, state.transactions), { gross: 1600, compensated: 100, net: 1500, isFullyCompensated: false });
});

test("compensation summary always keeps the original gross amount", () => {
  const expense: Transaction = { id: "expense", type: "expense", amount: 1600, baseAmount: 1600, accountId: "alpha", date: "2026-09-03" };
  const reimbursements: Transaction[] = [300, 500].map((baseAmount, index) => ({ id: `refund-${index}`, type: "reimbursement", amount: baseAmount, baseAmount, accountId: "cash", linkedExpenseId: "expense", date: "2026-09-03" }));
  assert.deepEqual(expenseCompensationSummary(expense, [expense, ...reimbursements]), { gross: 1600, compensated: 800, net: 800, isFullyCompensated: false });
});

test("payment validation rejects invalid accounts, currencies and amounts before any movement", () => {
  const valid = [{ accountId: "alpha", currency: "RUB", amount: 500 }, { accountId: "cash", currency: "RUB", amount: 300 }];
  assert.equal(paymentPartsError(valid, 800, { accounts }), undefined);
  for (const patch of [{ accountId: "missing" }, { currency: "USD" }, { amount: 0 }, { amount: -300 }, { amount: NaN }, { amount: Infinity }, { baseAmount: NaN }, { exchangeRate: 0 }, { direction: "in" as const }]) {
    assert.ok(paymentPartsError([valid[0], { ...valid[1], ...patch }], 800, { accounts }), JSON.stringify(patch));
  }
  assert.ok(paymentPartsError(valid, 800, { accounts: accounts.map(account => account.id === "cash" ? { ...account, archived: true } : account) }));
  assert.ok(paymentPartsError(valid, 900, { accounts }));
  assert.ok(paymentPartsError(valid, NaN, { accounts }));
  assert.ok(paymentPartsError([], 800, { accounts }));
});

test("confirmation revalidates stale split and preserves retry after storage rejection", () => {
  const pending = mergePendingOperation(null, parseChatOperationMessage("Ростикс 500 ₽ с Альфы 300 ₽ наличными", null, context));
  const stale = { ...pending, fields: { ...pending.fields, amount: 900 } };
  let calls = 0;
  const reject = { addTransaction: () => { calls++; return { ok: false, error: "Счёт архивирован" }; }, addInvestmentAsset: () => "unused" };
  assert.equal(commitPendingOperation(stale, reject).ok, false);
  assert.equal(calls, 0);
  assert.equal(commitPendingOperation(pending, reject).ok, false);
  assert.equal(calls, 1);
  const created: Array<Omit<Transaction, "id">> = [];
  const save = { ...reject, addTransaction: (tx: Omit<Transaction, "id">) => { created.push(tx); return "saved"; } };
  assert.equal(commitPendingOperation(pending, save).ok, true);
  assert.equal(commitPendingOperation(pending, save).ok, true);
  assert.equal(created.length, 1);
  assert.equal(created[0].parts?.length, 2);
});

test("three payments and category allocations preserve one expense and its independent compensation", () => {
  const expense: Transaction = { id: "three", type: "expense", amount: 800, baseAmount: 800, accountId: "alpha", date: "2026-11-11", parts: [
    { id: "a", accountId: "alpha", amount: 400, baseAmount: 400, currency: "RUB", direction: "out", exchangeRate: 1 },
    { id: "b", accountId: "cash", amount: 300, baseAmount: 300, currency: "RUB", direction: "out", exchangeRate: 1 },
    { id: "c", accountId: "tg", amount: 1, baseAmount: 100, currency: "USD", direction: "out", exchangeRate: 100 }
  ] };
  assert.equal(paymentPartsError(expense.parts!, expense.baseAmount!, { accounts }), undefined);
  const state: FinanceState = { accounts, categories: [], transactions: [expense], budgets: [], forecasts: [], products: [], portfolio: [], goals: [], hiddenDashboardWidgets: [], showArchivedData: true, baseCurrency: "RUB", exchangeRates: [], reserveAccountIds: [] };
  const baseline = buildLedgerEntries(state);
  const allocated = { ...expense, allocations: [{ id: "food", categoryId: "food", amount: 500, baseAmount: 500, currency: "RUB", exchangeRate: 1 }, { id: "home", categoryId: "home", amount: 300, baseAmount: 300, currency: "RUB", exchangeRate: 1 }] };
  assert.deepEqual(buildLedgerEntries({ ...state, transactions: [allocated] }), baseline);
  assert.equal(accountBalanceFromLedger(0, "alpha", baseline), -400);
  assert.equal(accountBalanceFromLedger(0, "cash", baseline), -300);
  assert.equal(accountBalanceFromLedger(100, "tg", baseline), 99);
  const legacy: Transaction = { id: "legacy", type: "reimbursement", accountId: "tg", amount: 1, baseAmount: 100, linkedExpenseId: expense.id, date: expense.date };
  assert.equal(accountBalanceFromLedger(100, "tg", buildLedgerEntries({ ...state, transactions: [allocated, legacy] })), 100);
  assert.deepEqual(expenseCompensationSummary(allocated, [allocated, legacy]), { gross: 800, compensated: 100, net: 700, isFullyCompensated: false });
});
