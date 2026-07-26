import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { accountBalanceFromLedger, buildLedgerEntries } from "../src/lib/ledger";
import { normalizeMoneyOkImport, parseMoneyOkCsv, parseMoneyOkTransferDestination } from "../src/lib/moneyOkImport";
import { applyTransactionImport } from "../src/lib/transactionImport";
import { seedState } from "../src/lib/seed";
import { FinanceState } from "../src/lib/types";

const fixture=fs.readFileSync(path.join(process.cwd(),"tests/fixtures/moneyok-sanitized.tsv"),"utf8");
const empty:FinanceState={...seedState,accounts:[],categories:[],transactions:[],products:[],portfolio:[],forecasts:[],goals:[],budgets:[],adjustments:[],reconciliations:[]};
function imported(){const model=parseMoneyOkCsv(fixture);const plan=normalizeMoneyOkImport(model,empty,"create");return{model,plan,state:applyTransactionImport(empty,plan)}}
function balance(state:FinanceState,name:string,date="2026-07-26"){const account=state.accounts.find(item=>item.name===name)!;return accountBalanceFromLedger(account.initialBalance,account.id,buildLedgerEntries(state),date)}

test("destination descriptor separates account name and explicit amount",()=>{assert.deepEqual(parseMoneyOkTransferDestination("Альфа USD (+3)"),{accountName:"Альфа USD",explicitAmount:3});assert.deepEqual(parseMoneyOkTransferDestination("ВКЛАД АЛЬФА (+50000)"),{accountName:"ВКЛАД АЛЬФА",explicitAmount:50000});assert.deepEqual(parseMoneyOkTransferDestination("СЕЙВ"),{accountName:"СЕЙВ",explicitAmount:undefined})});
test("pipeline keeps all 18 authoritative snapshot accounts including zero",()=>{const {model,plan,state}=imported();assert.equal(model.snapshots.length,18);assert.equal(plan.moneyOk.snapshotAccounts,18);assert.ok(state.accounts.some(item=>item.name==="Сбер Вклад"&&item.initialBalance===0));assert.equal(plan.moneyOk.reconciliation.every(item=>item.ok),true)});
test("pipeline never creates descriptor or deleted placeholder accounts",()=>{const {state}=imported();for(const forbidden of ["/удален/","Альфа USD (+3)","Альфа USD (+2)","Альфа USD (+45)","ВКЛАД АЛЬФА (+50000)"])assert.equal(state.accounts.some(item=>item.name===forbidden),false);assert.ok(state.transactions.some(item=>item.legacyCounterparty==="/удален/"&&!item.destinationAccountId))});
test("multicurrency transfer uses RUB source and explicit USD destination",()=>{const {state}=imported();const transfer=state.transactions.find(item=>item.amount===231&&item.type==="transfer")!;assert.equal(transfer.parts?.[0].amount,231);assert.equal(transfer.parts?.[0].currency,"RUB");assert.equal(transfer.parts?.[1].amount,3);assert.equal(transfer.parts?.[1].currency,"USD");assert.equal(state.accounts.find(item=>item.id===transfer.destinationAccountId)?.name,"Альфа USD")});
test("snapshots remain authoritative while future operations stay in history",()=>{const {state}=imported();assert.equal(balance(state,"Наличные"),680);assert.equal(balance(state,"КОПИЛКА Н"),0);assert.equal(balance(state,"Озон Рассрочка"),0);assert.equal(balance(state,"СПЛИТ"),0);assert.equal(balance(state,"Альфа USD"),50);assert.equal(balance(state,"ВКЛАД АЛЬФА"),51871.09);assert.ok(state.transactions.some(item=>item.date==="2026-07-27"&&item.amount===823.2));assert.ok(Math.abs(balance(state,"ВКЛАД АЛЬФА","2026-07-27")-52694.29)<0.001)});
test("identical real rows survive once and same file import is idempotent",()=>{const {plan,state}=imported();assert.equal(plan.transactions.filter(item=>item.date==="2026-02-16"&&item.amount===2000).length,2);const second=normalizeMoneyOkImport(parseMoneyOkCsv(fixture),state,"create");assert.equal(second.transactions.length,0);assert.equal(second.adjustments.length,0);assert.equal(second.duplicates,plan.transactions.length)});
