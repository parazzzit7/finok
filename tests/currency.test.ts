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
test("same currency does not require a rate",()=>assert.equal(convertCurrency(125,"USD","USD","2020-01-01",[]),125));
test("different account and operation currencies convert on operation date",()=>assert.equal(convertCurrency(9000,"RUB","USD","2026-01-15",rates),100));
test("commission in a third currency converts independently",()=>assert.equal(convertCurrency(10,"EUR","USD","2026-02-15",rates),1000/95));
test("zero rates are rejected instead of dividing by zero",()=>assert.equal(convertCurrency(100,"USD","RUB","2026-01-01",[{id:"zero",currency:"USD",date:"2026-01-01",rateToRub:0}]),undefined));
test("changing base currency changes only presentation conversion",()=>{assert.equal(convertCurrency(100,"USD","RUB","2026-02-15",rates),9500);assert.equal(convertCurrency(100,"USD","EUR","2026-02-15",rates),95)});
