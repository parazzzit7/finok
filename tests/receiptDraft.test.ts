import assert from "node:assert/strict";
import test from "node:test";
import { applyCategorizationRulesToReceiptDraft, createReceiptDraft, findReceiptDuplicate, normalizeParsedReceipt, type ParsedReceipt } from "../src/lib/receiptDraft";
import type { CategorizationRule, Category, Transaction } from "../src/lib/types";

const categories: Category[] = [
  { id: "food", name: "Продукты", type: "expense", icon: "🛒" },
  { id: "shoes", name: "Обувь", type: "expense", icon: "👟" },
  { id: "other", name: "Другое", type: "expense", icon: "•" }
];
const base = (items: ParsedReceipt["items"], receiptTotal: number | null = items.reduce((sum, item) => sum + (item.paidAmount ?? 0), 0)): ParsedReceipt => ({ merchant: "Магазин", operationDate: "2026-08-31", currency: "RUB", receiptTotal, items });
const item = (name: string, paidAmount: number | null, categoryId: string | null) => ({ name, paidAmount, quantity: 1, categoryId, confidence: .9 });
const fallback = { operationDate: "2026-08-31", currency: "RUB" };
const rule = (text: string, categoryId: string): CategorizationRule => ({ id: `rule:${text}`, name: `${text} → ${categoryId}`, text, categoryId, priority: 100, enabled: true });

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

test("receipt provenance keeps an OCR category stronger than a merchant rule", () => {
  const draft = createReceiptDraft({ ...base([item("Платье Zara", 3000, "shoes")]), merchant: "Zara" }, categories, fallback);
  const resolved = applyCategorizationRulesToReceiptDraft(draft, [rule("Zara", "other")], [], categories);
  assert.equal(resolved.groups[0].categoryId, "shoes");
  assert.equal(resolved.groups[0].categorySource, "receipt");
});

test("an uncategorized receipt group receives the shared rule result", () => {
  const draft = createReceiptDraft({ ...base([item("Молоко", 500, null)]), merchant: "Перекрёсток" }, categories, fallback);
  const resolved = applyCategorizationRulesToReceiptDraft(draft, [rule("Перекрёсток", "food")], [], categories);
  assert.equal(resolved.groups[0].categoryId, "food");
  assert.equal(resolved.groups[0].categoryName, "Продукты");
  assert.equal(resolved.groups[0].categorySource, "rule");
  assert.equal(resolved.warnings.some(warning => /выберите категорию вручную/i.test(warning)), false);
});

test("manual receipt choice stays stronger than later rule resolution", () => {
  const draft = createReceiptDraft({ ...base([item("Молоко", 500, null)]), merchant: "Перекрёсток" }, categories, fallback);
  const ruled = applyCategorizationRulesToReceiptDraft(draft, [rule("Перекрёсток", "food")], [], categories);
  const manual = { ...ruled, groups: ruled.groups.map(group => ({ ...group, categoryId: "other", categoryName: "Другое", categorySource: "manual" as const, amount: group.amount + 1 })) };
  const resolved = applyCategorizationRulesToReceiptDraft(manual, [rule("Перекрёсток", "food")], [], categories);
  assert.equal(resolved.groups[0].categoryId, "other");
  assert.equal(resolved.groups[0].categorySource, "manual");
  assert.equal(resolved.groups[0].amount, 501);
});

test("manual receipt override also replaces an OCR category without it returning", () => {
  const draft = createReceiptDraft({ ...base([item("Платье Zara", 3000, "shoes")]), merchant: "Zara" }, categories, fallback);
  const manual = { ...draft, groups: draft.groups.map(group => ({ ...group, categoryId: "other", categoryName: "Другое", categorySource: "manual" as const })) };
  const resolved = applyCategorizationRulesToReceiptDraft(manual, [rule("Zara", "food")], [], categories);
  assert.equal(resolved.groups[0].categoryId, "other");
  assert.equal(resolved.groups[0].categorySource, "manual");
});

test("receipt fallback rules resolve groups independently and never change the fingerprint", () => {
  const draft = createReceiptDraft({ ...base([item("Молоко", 500, null), item("Кроссовки", 8000, "shoes")]), merchant: "Перекрёсток" }, categories, fallback);
  const resolved = applyCategorizationRulesToReceiptDraft(draft, [rule("Перекрёсток", "food")], [], categories);
  assert.deepEqual(resolved.groups.map(group => [group.categoryId, group.categorySource]), [["food", "rule"], ["shoes", "receipt"]]);
  assert.equal(resolved.fingerprint, draft.fingerprint);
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

const receiptTransaction = (id: string, draft: ReturnType<typeof createReceiptDraft>, patch: Partial<Transaction> = {}): Transaction => ({ id, type: "expense", amount: draft.receiptTotal ?? 0, baseAmount: draft.receiptTotal ?? 0, accountId: "any-account", date: draft.operationDate, receiptFingerprint: draft.fingerprint, receiptFingerprintV2: draft.semanticFingerprint, receiptSourceHash: draft.sourceHash, ...patch });
const semanticReceipt = (merchant: string, items: ParsedReceipt["items"], total = items.reduce((sum, value) => sum + (value.paidAmount ?? 0), 0), operationDate = "2026-09-02") => createReceiptDraft({ merchant, operationDate, currency: "RUB", receiptTotal: total, items }, categories, fallback);

test("same uploaded bytes are an exact source duplicate independently of OCR wording", () => {
  const first = { ...semanticReceipt("Перекрёсток", [item("Футболка черная", 9000, null)]), sourceHash: "sha256:same" };
  const second = { ...semanticReceipt("Перекрёсток", [item("Футболка мужская чёрная", 9000, null)]), sourceHash: "sha256:same" };
  assert.equal(findReceiptDuplicate(second, [receiptTransaction("first", first)])?.kind, "source");
});

test("semantic v2 ignores OCR wording, merchant formatting, amount format, date format and line order", () => {
  const first = semanticReceipt("Перекрёсток", [item("Футболка", 8000, null), item("Пакет", 500, null), item("Носки", 500, null)]);
  const second = createReceiptDraft(normalizeParsedReceipt({ merchant: "PEREKRESTOK", operationDate: "02.09.2026", currency: "rub", receiptTotal: 9000.00, items: [item("Носки муж.", 500, null), item("ПАКЕТ П/Э", 500, null), item("Футболка мужская", 8000, null)] }), categories, fallback);
  assert.equal(first.semanticFingerprint, second.semanticFingerprint);
  assert.equal(findReceiptDuplicate(second, [receiptTransaction("first", first)])?.kind, "semantic");
});

test("same merchant, date and total with different numeric lines is not a semantic duplicate", () => {
  const first = semanticReceipt("Перекрёсток", [item("Молоко", 500, null), item("Хлеб", 1000, null)]);
  const second = semanticReceipt("Перекрёсток", [item("Молоко", 700, null), item("Хлеб", 800, null)]);
  assert.notEqual(first.semanticFingerprint, second.semanticFingerprint);
  assert.equal(findReceiptDuplicate(second, [receiptTransaction("first", first)]), undefined);
});

test("receipt duplicate identity ignores categories, category source and selected FinOK account", () => {
  const first = semanticReceipt("Перекрёсток", [item("Молоко", 1500, "food")]);
  const second = { ...semanticReceipt("Перекрёсток", [item("Молоко другое OCR", 1500, "other")]), groups: semanticReceipt("Перекрёсток", [item("Молоко другое OCR", 1500, "other")]).groups.map(group => ({ ...group, categorySource: "manual" as const })) };
  const stored = receiptTransaction("first", first, { accountId: "card-a", categoryId: "food" });
  assert.equal(findReceiptDuplicate(second, [stored])?.kind, "semantic");
});

test("legacy receipt fingerprints remain readable during duplicate checks", () => {
  const draft = semanticReceipt("Магазин", [item("Товар", 500, null)]);
  const legacy: Transaction = { id: "legacy", type: "expense", amount: 500, accountId: "card", date: draft.operationDate, receiptFingerprint: draft.fingerprint };
  assert.equal(findReceiptDuplicate(draft, [legacy])?.kind, "legacy");
});
