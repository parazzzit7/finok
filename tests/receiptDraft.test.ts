import assert from "node:assert/strict";
import test from "node:test";
import { createReceiptDraft, type ParsedReceipt } from "../src/lib/receiptDraft";
import type { Category } from "../src/lib/types";

const categories: Category[] = [
  { id: "food", name: "Продукты", type: "expense", icon: "🛒" },
  { id: "shoes", name: "Обувь", type: "expense", icon: "👟" },
  { id: "other", name: "Другое", type: "expense", icon: "•" }
];
const base = (items: ParsedReceipt["items"], receiptTotal: number | null = items.reduce((sum, item) => sum + (item.paidAmount ?? 0), 0)): ParsedReceipt => ({ merchant: "Магазин", operationDate: "2026-08-31", currency: "RUB", receiptTotal, items });
const item = (name: string, paidAmount: number | null, categoryId: string | null) => ({ name, paidAmount, quantity: 1, categoryId, confidence: .9 });
const fallback = { operationDate: "2026-08-31", currency: "RUB" };

test("one receipt category is grouped into one operation", () => {
  const draft = createReceiptDraft(base([item("Молоко", 120, "food"), item("Хлеб", 80, "food"), item("Помидоры", 300, "food")]), categories, fallback);
  assert.equal(draft.groups.length, 1);
  assert.equal(draft.groups[0].categoryId, "food");
  assert.equal(draft.groups[0].amount, 500);
  assert.equal(draft.isReconciled, true);
});

test("one receipt can make two category operations", () => {
  const draft = createReceiptDraft(base([item("Кроссовки", 8000, "shoes"), item("Помидоры", 300, "food")]), categories, fallback);
  assert.deepEqual(draft.groups.map(group => [group.categoryId, group.amount]), [["shoes", 8000], ["food", 300]]);
  assert.equal(draft.isReconciled, true);
});

test("a receipt-wide discount is allocated proportionally", () => {
  const draft = createReceiptDraft(base([item("Помидоры", 1000, "food"), item("Кроссовки", 4000, "shoes")], 4500), categories, fallback);
  assert.deepEqual(draft.groups.map(group => [group.categoryId, group.amount]), [["food", 900], ["shoes", 3600]]);
  assert.equal(draft.groups.reduce((sum, group) => sum + group.amount, 0), 4500);
  assert.equal(draft.isReconciled, true);
});

test("unknown receipt item stays reviewable and is not auto-categorized", () => {
  const draft = createReceiptDraft(base([item("АРТ 29184 X", 300, null)]), categories, fallback);
  assert.equal(draft.groups[0].categoryId, undefined);
  assert.match(draft.warnings.join(" "), /категорию вручную/i);
});

test("total mismatch blocks automatic creation", () => {
  const draft = createReceiptDraft(base([item("Помидоры", 300, "food")], 550), categories, fallback);
  assert.equal(draft.isReconciled, false);
});

test("fingerprint is stable for a probable duplicate receipt", () => {
  const one = createReceiptDraft(base([item("Помидоры", 300, "food")]), categories, fallback);
  const two = createReceiptDraft(base([item("Помидоры", 300, "food")]), categories, fallback);
  assert.equal(one.fingerprint, two.fingerprint);
});
