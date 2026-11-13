import test from "node:test";
import assert from "node:assert/strict";
import { parseChatOperationBatchMessage, parseChatOperationMessage } from "../src/services/chatOperationParser";
import { mergePendingOperation } from "../src/services/pendingOperationService";
import { commitPendingOperation } from "../src/services/operationCommitService";
import { ChatContext, PendingOperation } from "../src/types/operations";

const context: ChatContext = {
  accounts: [
    { id: "cash", name: "Наличные", type: "cash", currency: "RUB", initialBalance: 0, icon: "cash" },
    { id: "card", name: "Основная карта", type: "debit", currency: "RUB", initialBalance: 0, icon: "card" }
  ],
  categories: [
    { id: "food", name: "Еда", type: "expense", icon: "food" },
    { id: "salary", name: "Зарплата", type: "income", icon: "salary" }
  ],
  knownAssets: [],
  currentDate: new Date(2026, 6, 23, 12),
  timeZone: "Europe/Moscow"
};

function applyMessage(text: string, pending: PendingOperation | null = null) {
  return mergePendingOperation(pending, parseChatOperationMessage(text, pending, context));
}

test("scenario 1: crypto purchase asks only account, then confirms", () => {
  const first = applyMessage("Купил криптовалюту TON за 150 руб. 5 июля");
  assert.equal(first.fields.assetSymbol, "TON");
  assert.equal(first.fields.totalAmount, 150);
  assert.equal(first.fields.paymentCurrency, "RUB");
  assert.equal(first.fields.operationDate, "2026-07-05");
  assert.deepEqual(first.missingFields, ["accountId"]);

  const second = applyMessage("С основной карты", first);
  assert.equal(second.fields.accountId, "card");
  assert.equal(second.fields.assetSymbol, "TON");
  assert.equal(second.fields.operationDate, "2026-07-05");
  assert.equal(second.status, "awaiting_confirmation");
});

test("scenario 2: expense keeps amount/category and defaults date to today", () => {
  const first = applyMessage("Потратил 500 рублей на еду");
  assert.equal(first.fields.amount, 500);
  assert.equal(first.fields.categoryId, "food");
  assert.equal(first.fields.operationDate,"2026-07-23");
  assert.deepEqual(first.missingFields, ["accountId"]);

  const second = applyMessage("С карты, сегодня", first);
  assert.equal(second.fields.accountId, "card");
  assert.equal(second.fields.operationDate, "2026-07-23");
  assert.equal(second.status, "awaiting_confirmation");
});

test("scenario 3: bitcoin purchase is recognized in one message", () => {
  const operation = applyMessage("Купил биткоин на 10 000 рублей с Тинькофф вчера");
  assert.equal(operation.fields.assetSymbol, "BTC");
  assert.equal(operation.fields.totalAmount, 10000);
  assert.equal(operation.fields.accountId, "card");
  assert.equal(operation.fields.operationDate, "2026-07-22");
  assert.equal(operation.status, "awaiting_confirmation");
});

test("scenario 4: amount is not lost while currency/account/date are added later", () => {
  const first = applyMessage("Купил TON за 150");
  assert.equal(first.fields.assetSymbol, "TON");
  assert.equal(first.fields.totalAmount, 150);
  assert.deepEqual(first.missingFields.sort(), ["accountId", "paymentCurrency"].sort());

  const second = applyMessage("Рубли, основная карта, 5 июля", first);
  assert.equal(second.fields.totalAmount, 150);
  assert.equal(second.fields.paymentCurrency, "RUB");
  assert.equal(second.fields.accountId, "card");
  assert.equal(second.fields.operationDate, "2026-07-05");
  assert.equal(second.status, "awaiting_confirmation");
});

test("scenario 5: correction changes only date", () => {
  const filled = applyMessage("С основной карты", applyMessage("Купил криптовалюту TON за 150 руб. 5 июля"));
  const corrected = applyMessage("Нет, дата 6 июля", filled);
  assert.equal(corrected.fields.assetSymbol, "TON");
  assert.equal(corrected.fields.totalAmount, 150);
  assert.equal(corrected.fields.accountId, "card");
  assert.equal(corrected.fields.operationDate, "2026-07-06");
});

test("explicit correction updates a pending amount without replacing the comment", () => {
  const pending = mergePendingOperation(null, parseChatOperationMessage("вчера потратил 850 рублей на продукты с Основной карты", null, context));
  const corrected = mergePendingOperation(pending, parseChatOperationMessage("ой, не 850, а 950", pending, context));
  assert.equal(corrected.fields.amount, 950);
  assert.equal(corrected.fields.comment, pending.fields.comment);
  assert.equal(corrected.fields.categoryId, pending.fields.categoryId);
  assert.equal(corrected.fields.accountId, pending.fields.accountId);
});

test("local batch keeps both expenses and inherits the explicit date and account", () => {
  const batch = parseChatOperationBatchMessage("вчера 500 рублей на продукты и 1200 на такси с Основной карты", context);
  assert.equal(batch.length, 2);
  const operations = batch.map(item => mergePendingOperation(null, item));
  assert.deepEqual(operations.map(item => item.fields.amount), [500, 1200]);
  assert.deepEqual(operations.map(item => item.fields.operationDate), [operations[0].fields.operationDate, operations[0].fields.operationDate]);
  assert.deepEqual(operations.map(item => item.fields.accountId), ["card", "card"]);
});

test("scenario 6: cancellation marks pending operation as cancelled", () => {
  const pending = applyMessage("Купил TON за 150");
  const parsed = parseChatOperationMessage("Отмена", pending, context);
  const cancelled = mergePendingOperation(pending, parsed);
  assert.equal(cancelled.status, "cancelled");
});

test("scenario 7: repeated confirmation is idempotent", () => {
  const operation = applyMessage("Купил биткоин на 10 000 рублей с Тинькофф вчера");
  const transactions: unknown[] = [];
  const assets: unknown[] = [];
  const actions = {
    addTransaction: (tx: unknown) => {
      transactions.push(tx);
      return `tx-${transactions.length}`;
    },
    addInvestmentAsset: (asset: unknown) => {
      assets.push(asset);
      return `asset-${assets.length}`;
    }
  };

  const first = commitPendingOperation(operation, actions);
  const second = commitPendingOperation(first.operation, actions);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(transactions.length, 1);
  assert.equal(assets.length, 1);
});

test("recognizes financial semantics and amounts expressed in thousands",()=>{
  const dividend=parseChatOperationMessage("Получил дивиденды 80 тысяч на карту",null,context);assert.equal(dividend.intent,"dividend");assert.equal(dividend.extractedFields.amount,80000);
  const tax=parseChatOperationMessage("Заплатил налог 5 тысяч с карты",null,context);assert.equal(tax.intent,"tax");assert.equal(tax.extractedFields.amount,5000);
});

test("uses configured account, currency and today's date when omitted",()=>{
  const withDefaults={...context,defaultAccountId:"card",defaultCurrency:"RUB"};
  const parsed=parseChatOperationMessage("Потратил пятьсот на кофе",null,withDefaults);
  const operation=mergePendingOperation(null,parsed);
  assert.equal(operation.fields.amount,500);
  assert.equal(operation.fields.accountId,"card");
  assert.equal(operation.fields.currency,"RUB");
  assert.equal(operation.fields.operationDate,"2026-07-23");
  assert.equal(operation.fields.categoryId,"food");
  assert.equal(operation.status,"awaiting_confirmation");
});

test("understands compound spoken numbers offline",()=>{
  const parsed=parseChatOperationMessage("Потратил двадцать пять тысяч рублей на еду",null,{...context,defaultAccountId:"card"});
  assert.equal(parsed.extractedFields.amount,25000);
});
