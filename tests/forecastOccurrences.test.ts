import assert from "node:assert/strict";
import test from "node:test";
import { forecastOccurrences } from "../src/lib/forecastOccurrences";
import type { Forecast } from "../src/lib/types";

const monthly: Forecast = {
  id: "rent",
  type: "expense",
  repeat: "monthly",
  amount: 1000,
  currency: "RUB",
  accountId: "cash",
  categoryId: "home",
  startDate: "2026-01-10",
  changes: [{
    id: "rent-increase",
    effectiveFrom: "2026-03-10",
    patch: { amount: 1200, categoryId: "housing" },
    updatedAt: "2026-02-01T10:00:00.000Z"
  }],
  occurrenceOverrides: [{
    id: "one-off-discount",
    occurrenceDate: "2026-04-10",
    patch: { amount: 900 },
    updatedAt: "2026-02-02T10:00:00.000Z"
  }]
};

test("forecast occurrence changes affect only the selected occurrence and following schedule", () => {
  const occurrences = forecastOccurrences([monthly], "2026-01-01", "2026-05-31");
  assert.deepEqual(occurrences.map(item => [item.date, item.forecast.amount, item.forecast.categoryId]), [
    ["2026-01-10", 1000, "home"],
    ["2026-02-10", 1000, "home"],
    ["2026-03-10", 1200, "housing"],
    ["2026-04-10", 900, "housing"],
    ["2026-05-10", 1200, "housing"]
  ]);
});

test("completed and postponed occurrences stay derived instead of becoming duplicate operations", () => {
  const forecast: Forecast = {
    ...monthly,
    occurrenceActions: [
      { id: "done", occurrenceDate: "2026-01-10", action: "completed", createdAt: "2026-01-10T10:00:00.000Z" },
      { id: "moved", occurrenceDate: "2026-02-10", action: "postponed", actualDate: "2026-02-12", createdAt: "2026-02-01T10:00:00.000Z" }
    ]
  };
  const occurrences = forecastOccurrences([forecast], "2026-01-01", "2026-03-31", { applyOccurrenceActions: true });
  assert.deepEqual(occurrences.map(item => item.date), ["2026-02-12", "2026-03-10"]);
  assert.equal(forecast.occurrenceOverrides?.length, 1);
  assert.equal(forecast.changes?.length, 1);
});

test("a date change from an occurrence shifts only the remaining series cadence", () => {
  const forecast: Forecast = {
    ...monthly,
    changes: [{
      id: "billing-day",
      effectiveFrom: "2026-03-10",
      patch: { date: "2026-03-15" },
      updatedAt: "2026-02-01T10:00:00.000Z"
    }]
  };
  const occurrences = forecastOccurrences([forecast], "2026-01-01", "2026-05-31");
  assert.deepEqual(occurrences.map(item => item.date), ["2026-01-10", "2026-02-10", "2026-03-15", "2026-04-15", "2026-05-15"]);
  assert.deepEqual(occurrences.map(item => item.sourceDate), ["2026-01-10", "2026-02-10", "2026-03-10", "2026-04-10", "2026-05-10"]);
});
