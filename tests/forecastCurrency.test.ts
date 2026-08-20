import test from "node:test";
import assert from "node:assert/strict";
import { forecastCharge, forecastCurrency } from "../src/lib/forecastCurrency";
import type { Forecast } from "../src/lib/types";

const forecast: Forecast = { id: "chatgpt", type: "expense", repeat: "monthly", amount: 20, currency: "USD", accountId: "rub", startDate: "2026-08-20", isSubscription: true };
const rates = [{ id: "usd-81", currency: "USD", date: "2026-08-20", rateToRub: 81 }];

test("foreign subscription keeps its source amount and locks the rate used by the created charge", () => {
  const charge = forecastCharge(forecast, forecast.amount, { currency: "RUB" }, "2026-08-20", rates);
  assert.deepEqual(charge, { ok: true, currency: "USD", sourceRate: 81, accountRate: 1, accountAmount: 1620, baseAmount: 1620 });
  assert.equal(forecast.amount, 20);
  assert.equal(forecast.currency, "USD");
});

test("foreign subscription refuses a charge when its selected currency has no rate", () => {
  const charge = forecastCharge(forecast, forecast.amount, { currency: "RUB" }, "2026-08-20", []);
  assert.equal(charge.ok, false);
  if (!charge.ok) assert.match(charge.error, /Не удалось получить курс USD/);
});

test("legacy subscription uses the linked account currency until it is edited", () => {
  assert.equal(forecastCurrency({ ...forecast, currency: undefined }, { currency: "EUR" }), "EUR");
});
