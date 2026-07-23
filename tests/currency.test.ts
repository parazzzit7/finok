import test from "node:test";
import assert from "node:assert/strict";
import { convertCurrency, missingRates, rateToRub } from "../src/lib/currency";

const rates = [
  { id: "usd-old", currency: "USD", date: "2026-01-01", rateToRub: 90 },
  { id: "usd-new", currency: "USD", date: "2026-02-01", rateToRub: 95 },
  { id: "eur", currency: "EUR", date: "2026-01-01", rateToRub: 100 }
];

test("uses the latest exchange rate available on the calculation date", () => {
  assert.equal(rateToRub("USD", "2026-01-31", rates), 90);
  assert.equal(rateToRub("USD", "2026-02-15", rates), 95);
});

test("converts between two non-RUB currencies through RUB", () => {
  assert.equal(convertCurrency(100, "USD", "EUR", "2026-02-15", rates), 95);
});

test("does not silently convert when a historical rate is missing", () => {
  assert.equal(convertCurrency(100, "CNY", "RUB", "2026-02-15", rates), undefined);
  assert.deepEqual(missingRates(["USD", "CNY"], "EUR", "2026-02-15", rates), ["CNY"]);
});
