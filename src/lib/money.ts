import { Account, InvestmentAsset, Transaction } from "./types";

export const formatMoney = (value: number, currency = "RUB") =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format(value);

export const transactionBaseAmount = (tx: Transaction) => tx.baseAmount ?? tx.amount;

export function convertViaRub(amount: number, sourceRateToRub: number, targetRateToRub: number) {
  if (!Number.isFinite(amount) || !Number.isFinite(sourceRateToRub) || !Number.isFinite(targetRateToRub) || targetRateToRub <= 0) return 0;
  return amount * sourceRateToRub / targetRateToRub;
}

export function investmentPurchaseDebit(asset: InvestmentAsset) {
  if (asset.purchaseAccountAmount !== undefined) return asset.purchaseAccountAmount;
  return asset.purchaseAmount + asset.purchaseCommission;
}

export function investmentSaleCredit(asset: InvestmentAsset) {
  if (asset.saleAccountAmount !== undefined) return asset.saleAccountAmount;
  return (asset.saleAmount ?? 0) - (asset.saleCommission ?? 0);
}

export function transactionAccountBaseAmount(tx: Transaction, accountId: string) {
  const parts = tx.parts ?? [];
  if (parts.length) {
    return parts
      .filter(part => part.accountId === accountId)
      .reduce((sum, part) => sum + Math.abs(part.baseAmount), 0);
  }

  if (tx.accountId === accountId || tx.destinationAccountId === accountId) return transactionBaseAmount(tx);
  return 0;
}

export function transactionScopedBaseAmount(tx: Transaction, accountId = "all") {
  return accountId === "all" ? transactionBaseAmount(tx) : transactionAccountBaseAmount(tx, accountId);
}

export function accountBalance(account: Account, transactions: Transaction[], investments: InvestmentAsset[] = []) {
  const transactionBalance = transactions.reduce((balance, tx) => {
    if (tx.type === "investment") return balance;

    if (tx.parts?.length) {
      return tx.parts.reduce((partBalance, part) => {
        if (part.accountId !== account.id) return partBalance;
        return part.direction === "in" ? partBalance + part.amount : partBalance - part.amount;
      }, balance);
    }

    if (tx.type === "income" && tx.accountId === account.id) return balance + tx.amount;
    if (tx.type === "expense" && tx.accountId === account.id) return balance - tx.amount;
    if (tx.type === "transfer") {
      if (tx.accountId === account.id) balance -= tx.amount;
      if (tx.destinationAccountId === account.id) balance += tx.amount;
    }
    return balance;
  }, account.initialBalance);

  return investments.reduce((balance, asset) => {
    if (asset.purchaseAccountId === account.id) balance -= investmentPurchaseDebit(asset);
    if (asset.sales?.length) {
      balance += asset.sales.filter(sale => sale.accountId === account.id).reduce((sum, sale) => sum + sale.accountAmount, 0);
    } else if (asset.status === "sold" && asset.saleAccountId === account.id) {
      balance += investmentSaleCredit(asset);
    }
    return balance;
  }, transactionBalance);
}
