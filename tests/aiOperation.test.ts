import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAiOperations } from "../src/lib/aiOperation";

test("normalizes a structured AI operation without null fields", () => {
  const [result] = normalizeAiOperations({ operations: [{
    intent: "expense", operationDate: "2026-07-24", amount: 500, currency: "RUB",
    accountName: "Основная карта", destinationAccountName: null, categoryName: "Еда",
    assetType: null, assetName: null, assetSymbol: null, quantity: null, unitPrice: null,
    totalAmount: null, feeAmount: null, feeCurrency: null, comment: "кофе 500", confidence: .94
  }] });
  assert.equal(result.intent, "expense");
  assert.equal(result.extractedFields.amount, 500);
  assert.equal(result.extractedFields.assetName, undefined);
  assert.equal(result.confidence.amount, .94);
});

test("rejects malformed AI output", () => {
  assert.throws(() => normalizeAiOperations({ nope: [] }));
});
