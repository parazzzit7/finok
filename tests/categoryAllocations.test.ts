import assert from "node:assert/strict";
import test from "node:test";
import { groupTransactionsByAnalyticsCategory } from "../src/lib/categoryHierarchy";
import { transactionBaseAmount } from "../src/lib/money";
import type { Category, Transaction } from "../src/lib/types";

const categories: Category[] = [
  { id: "food", name: "Продукты", type: "expense", icon: "🛒" },
  { id: "shoes", name: "Обувь", type: "expense", icon: "👟" }
];
const split: Transaction = { id: "split", type: "expense", amount: 3000, baseAmount: 3000, accountId: "card", categoryId: "food", date: "2026-09-01", allocations: [
  { id: "food-part", categoryId: "food", amount: 1000, currency: "RUB", exchangeRate: 1, baseAmount: 1000 },
  { id: "shoes-part", categoryId: "shoes", amount: 2000, currency: "RUB", exchangeRate: 1, baseAmount: 2000 }
] };

test("category allocations split analytics while the transaction total remains one ledger movement", () => {
  const groups = groupTransactionsByAnalyticsCategory(categories, [split], "expense", transactionBaseAmount);
  assert.deepEqual(groups.map(group => [group.category.id, group.value]), [["shoes", 2000], ["food", 1000]]);
  assert.equal(groups.reduce((sum, group) => sum + group.value, 0), 3000);
});
