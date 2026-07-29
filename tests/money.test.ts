import test from "node:test";
import assert from "node:assert/strict";
import { accountBalance, convertViaRub, formatMoney, investmentPurchaseDebit, investmentSaleCredit, normalizeMoneyZero } from "../src/lib/money";
import { Account, InvestmentAsset, Transaction } from "../src/lib/types";

const usdAccount: Account = { id: "usd", name: "USD", type: "debit", currency: "USD", initialBalance: 1000, icon: "$" };

test("money display normalizes negative zero",()=>{
  assert.equal(Object.is(normalizeMoneyZero(-0),-0),false);
  assert.equal(formatMoney(-0).includes("-"),false);
});

test("RUB expense from a USD account debits the converted USD amount", () => {
  const transaction: Transaction = {
    id: "expense",
    type: "expense",
    amount: 9000,
    baseAmount: 9000,
    accountId: usdAccount.id,
    date: "2026-07-23",
    parts: [{
      id: "part",
      accountId: usdAccount.id,
      currency: "USD",
      inputAmount: 9000,
      inputCurrency: "RUB",
      conversionRate: 1 / 90,
      amount: 100,
      exchangeRate: 90,
      baseAmount: 9000,
      direction: "out"
    }]
  };

  assert.equal(accountBalance(usdAccount, [transaction]), 900);
});

test("asset amount and commission convert independently into account currency", () => {
  const asset: InvestmentAsset = {
    id: "asset",
    assetType: "stock",
    name: "AAPL",
    purchaseAmount: 100,
    purchaseCommission: 2,
    purchaseCommissionCurrency: "EUR",
    purchaseExchangeRate: 90,
    purchaseCommissionExchangeRate: 100,
    purchaseAccountExchangeRate: 1,
    purchaseAccountAmount: 9200,
    purchaseBaseAmount: 9200,
    purchaseAccountId: "rub",
    currency: "USD",
    purchaseDate: "2026-07-23",
    status: "open"
  };

  assert.equal(convertViaRub(100, 90, 1) + convertViaRub(2, 100, 1), 9200);
  assert.equal(investmentPurchaseDebit(asset), 9200);
});

test("sale proceeds subtract a commission expressed in another currency", () => {
  const asset = {
    id: "asset",
    assetType: "crypto" as const,
    name: "BTC",
    purchaseAmount: 1,
    purchaseCommission: 0,
    purchaseAccountId: "usd",
    currency: "USD",
    purchaseDate: "2026-07-23",
    status: "sold" as const,
    saleAmount: 100,
    saleCurrency: "EUR",
    saleCommission: 100,
    saleCommissionCurrency: "RUB",
    saleAccountId: "usd",
    saleDate: "2026-07-24",
    saleAccountAmount: 110,
    saleBaseAmount: 9900
  };

  assert.equal(convertViaRub(100, 100, 90) - convertViaRub(100, 1, 90), 110);
  assert.equal(investmentSaleCredit(asset), 110);
});

test("partial investment sales credit each destination account independently", () => {
  const rubAccount: Account = { id: "rub", name: "RUB", type: "investment", currency: "RUB", initialBalance: 10000, icon: "📈" };
  const asset: InvestmentAsset = {
    id: "partial", assetType: "stock", name: "TEST", purchaseAmount: 10000, purchaseCommission: 0,
    purchaseAccountId: "rub", purchaseAccountAmount: 10000, currency: "RUB", purchaseDate: "2026-01-01",
    quantity: 10, status: "open", sales: [{ id: "sale-1", quantity: 4, amount: 5000, commission: 100, currency: "RUB", commissionCurrency: "RUB", exchangeRate: 1, commissionExchangeRate: 1, accountExchangeRate: 1, accountAmount: 4900, baseAmount: 4900, accountId: "rub", date: "2026-02-01" }]
  };
  assert.equal(accountBalance(rubAccount, [], [asset]), 4900);
});
