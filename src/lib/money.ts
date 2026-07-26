import { Account, InvestmentAsset, Transaction } from "./types";
import { accountBalanceFromLedger, buildLedgerEntries } from "./ledger";

export const formatMoney = (value: number, currency = "RUB") =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format(value);

export const transactionBaseAmount = (tx: Transaction) => tx.baseAmount ?? tx.amount;

export function reimbursedExpenseAmount(expenseId:string,transactions:Transaction[]){return transactions.filter(tx=>tx.type==="reimbursement"&&tx.linkedExpenseId===expenseId&&tx.recordStatus!=="cancelled").reduce((sum,tx)=>sum+transactionBaseAmount(tx),0)}

export function remainingExpenseAmount(expense:Transaction,transactions:Transaction[]){return Math.max(0,transactionBaseAmount(expense)-reimbursedExpenseAmount(expense.id,transactions))}

export function netExpenseTransactions(transactions:Transaction[]){return transactions.map(tx=>{if(tx.type!=="expense")return tx;const original=transactionBaseAmount(tx);const remaining=remainingExpenseAmount(tx,transactions);if(remaining===original)return tx;const ratio=original>0?remaining/original:0;return{...tx,amount:tx.amount*ratio,baseAmount:remaining,parts:tx.parts?.map(part=>({...part,amount:part.amount*ratio,inputAmount:part.inputAmount===undefined?undefined:part.inputAmount*ratio,baseAmount:part.baseAmount*ratio}))}})}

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
  const entries=buildLedgerEntries({accounts:[account],transactions,portfolio:investments,products:[]});
  return accountBalanceFromLedger(account.initialBalance,account.id,entries);
}
