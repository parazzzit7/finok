import test from "node:test";
import assert from "node:assert/strict";
import { accountBalanceFromLedger, buildLedgerEntries } from "../src/lib/ledger";
import { FinanceState } from "../src/lib/types";

const state: FinanceState = {
  accounts:[{id:"account",name:"Счёт",type:"debit",currency:"USD",initialBalance:1000,icon:"💳"}],categories:[],budgets:[],goals:[],forecasts:[],exchangeRates:[],hiddenDashboardWidgets:[],showArchivedData:true,baseCurrency:"RUB",reserveAccountIds:[],
  transactions:[{id:"income",type:"income",amount:100,baseAmount:9000,accountId:"account",date:"2026-01-01",parts:[{id:"income-part",accountId:"account",currency:"USD",amount:100,inputAmount:9000,inputCurrency:"RUB",exchangeRate:90,baseAmount:9000,direction:"in"}]},{id:"credit-opening",type:"transfer",amount:200,baseAmount:18000,accountId:"account",date:"2026-01-02",parts:[{id:"credit-part",accountId:"account",currency:"USD",amount:200,exchangeRate:90,baseAmount:18000,direction:"in"}]}],
  portfolio:[{id:"asset",assetType:"stock",name:"A",purchaseAmount:300,purchaseCommission:3,purchaseAccountAmount:303,purchaseBaseAmount:27270,purchaseAccountId:"account",currency:"USD",purchaseDate:"2026-01-03",status:"open"}],
  products:[{id:"credit",type:"loan",name:"Кредит",principal:200,currency:"USD",annualRate:10,interestFrequency:"monthly",capitalization:"simple",startDate:"2026-01-02",accountId:"account",openingTransactionId:"credit-opening",events:[]}]
};

test("normalizes heterogeneous sources into one ledger",()=>{const entries=buildLedgerEntries(state);assert.equal(entries.length,3);assert.deepEqual(entries.map(entry=>entry.sourceType),["operation","credit","investment"]);assert.ok(entries.every(entry=>entry.baseCurrency==="RUB"&&entry.accountCurrency==="USD"));});
test("calculates balance only from ledger directions",()=>{const entries=buildLedgerEntries(state);assert.equal(accountBalanceFromLedger(1000,"account",entries),997);});
test("supports historical balance cutoff",()=>{const entries=buildLedgerEntries(state);assert.equal(accountBalanceFromLedger(1000,"account",entries,"2026-01-02"),1300);});
test("cancellation preserves the original history and reverses it on cancellation date",()=>{const cancelled:FinanceState={...state,transactions:state.transactions.map(tx=>tx.id==="income"?{...tx,recordStatus:"cancelled",cancellation:{id:"cancel",cancelledAt:"2026-02-01T10:00:00.000Z",effectiveDate:"2026-02-01",reason:"Ошибка"}}:tx)};const entries=buildLedgerEntries(cancelled);assert.ok(entries.some(entry=>entry.id.startsWith("reversal:cancel")));assert.equal(accountBalanceFromLedger(1000,"account",entries,"2026-01-31"),997);assert.equal(accountBalanceFromLedger(1000,"account",entries,"2026-02-01"),897);});
test("balance adjustment fixes the balance without rewriting earlier history",()=>{const adjusted:FinanceState={...state,adjustments:[{id:"adjustment",accountId:"account",actualBalance:1000,calculatedBalance:997,amount:3,currency:"USD",exchangeRate:90,baseAmount:270,date:"2026-02-01",createdAt:"2026-02-01T10:00:00.000Z"}]};const entries=buildLedgerEntries(adjusted);assert.equal(accountBalanceFromLedger(1000,"account",entries,"2026-01-31"),997);assert.equal(accountBalanceFromLedger(1000,"account",entries,"2026-02-01"),1000);assert.equal(entries.at(-1)?.sourceType,"adjustment")});
