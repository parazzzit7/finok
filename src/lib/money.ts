import { Account, EventAccountingMode, UserFinancialEvent, InvestmentAsset, Transaction } from "./types";
import { accountBalanceFromLedger, buildLedgerEntries } from "./ledger";
import {isDateOnlyAfter,isDateOnlyOnOrBefore,todayDateOnly} from "./dateOnly";

export const normalizeMoneyZero = (value: number) => Math.abs(value) < 1e-9 ? 0 : value;

export const formatMoney = (value: number, currency = "RUB") =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format(normalizeMoneyZero(value));

/** Presentation-only compact notation for constrained mobile summary/chart labels. */
export function formatCompactNumber(value:number){
  return new Intl.NumberFormat("ru-RU",{notation:"compact",compactDisplay:"short",maximumFractionDigits:Math.abs(value)>=100?0:1}).format(normalizeMoneyZero(value));
}

export function formatCompactMoney(value:number,currency="RUB"){
  const amount=formatCompactNumber(value);
  const symbol=new Intl.NumberFormat("ru-RU",{style:"currency",currency,currencyDisplay:"narrowSymbol",maximumFractionDigits:0}).format(0).replace(/[\d\s .,-]/g,"").trim();
  return symbol?`${amount} ${symbol}`:amount;
}

export const transactionBaseAmount = (tx: Transaction) => tx.baseAmount ?? tx.amount;

/** Archived operations stay in the ledger/history but are excluded from analytics. */
export const isActiveAnalyticsTransaction=(tx:Transaction)=>tx.recordStatus!="cancelled"&&tx.recordStatus!=="refunded"&&tx.recordStatus!=="archived"&&tx.recordStatus!=="deleted";

/** A confirmed future transaction remains one entity, but is a plan until its calendar date arrives. */
export const isEffectiveOperation=(tx:Transaction,on=todayDateOnly())=>isActiveAnalyticsTransaction(tx)&&isDateOnlyOnOrBefore(tx.date,on);
export const isPlannedOperation=(tx:Transaction,on=todayDateOnly())=>isActiveAnalyticsTransaction(tx)&&isDateOnlyAfter(tx.date,on);

export function reimbursedExpenseAmount(expenseId:string,transactions:Transaction[]){return transactions.filter(tx=>tx.type==="reimbursement"&&tx.linkedExpenseId===expenseId&&isActiveAnalyticsTransaction(tx)).reduce((sum,tx)=>sum+transactionBaseAmount(tx),0)}

/** One source of truth for compensated expense presentation and analytics. */
export function expenseCompensationSummary(expense: Transaction, transactions: Transaction[]) {
  const gross = transactionBaseAmount(expense);
  const compensated = reimbursedExpenseAmount(expense.id, transactions);
  return { gross, compensated, net: Math.max(0, gross - compensated), isFullyCompensated: compensated >= gross - 0.000001 };
}

export function remainingExpenseAmount(expense:Transaction,transactions:Transaction[]){return Math.max(0,transactionBaseAmount(expense)-reimbursedExpenseAmount(expense.id,transactions))}

export function netExpenseTransactions(transactions:Transaction[]){return transactions.map(tx=>{if(tx.type!=="expense")return tx;const original=transactionBaseAmount(tx);const remaining=remainingExpenseAmount(tx,transactions);if(remaining===original)return tx;const ratio=original>0?remaining/original:0;return{...tx,amount:tx.amount*ratio,baseAmount:remaining,parts:tx.parts?.map(part=>({...part,amount:part.amount*ratio,inputAmount:part.inputAmount===undefined?undefined:part.inputAmount*ratio,baseAmount:part.baseAmount*ratio}))}})}

export function applyEventAccounting(transactions:Transaction[],events:UserFinancialEvent[],mode:EventAccountingMode){
  if(mode==="by_operations")return transactions;
  const eventMap=new Map(events.map(event=>[event.id,event]));
  const linked=transactions.filter(tx=>tx.eventId&&eventMap.has(tx.eventId)&&(tx.type==="income"||tx.type==="expense"));
  const result=transactions.filter(tx=>!linked.includes(tx));
  for(const event of events){
    const operations=linked.filter(tx=>tx.eventId===event.id&&isActiveAnalyticsTransaction(tx));
    if(!operations.length)continue;
    const net=operations.reduce((sum,tx)=>sum+(tx.type==="income"?transactionBaseAmount(tx):-transactionBaseAmount(tx)),0);
    if(Math.abs(net)<0.000001)continue;
    const accounts=Array.from(new Set(operations.flatMap(tx=>tx.parts?.map(part=>part.accountId)??[tx.accountId])));
    result.push({id:`event-summary:${event.id}`,type:net>0?"income":"expense",amount:Math.abs(net),baseAmount:Math.abs(net),accountId:accounts[0]??"event",relatedAccountIds:accounts,title:event.name,date:event.date,categoryId:event.categoryId,comment:`Итог события · ${operations.length} операций`,eventId:event.id,isEventSummary:true,recordStatus:"active"});
  }
  return result;
}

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
  if (tx.relatedAccountIds?.includes(accountId)) return transactionBaseAmount(tx);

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
