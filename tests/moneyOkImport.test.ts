import test from "node:test";
import assert from "node:assert/strict";
import { accountBalanceFromLedger, buildLedgerEntries } from "../src/lib/ledger";
import { applyTransactionImport, parseDelimited, prepareTransactionImport, suggestImportMapping } from "../src/lib/transactionImport";
import { seedState } from "../src/lib/seed";

const moneyOk=`"Дата"\t"Сумма"\t"Валюта"\t"Счет"\t"Статья"\t"Группа статей"\t"Комментарий"
"2026.01.01"\t"1000.00"\t"RUB"\t"Карта"\t"Остаток на счете"\t""\t"Старт"
"2026.01.02"\t"-125.50"\t"RUB"\t"Карта"\t"Продукты"\t"Еда"\t"Первая строка
Вторая строка"
"2026.01.03"\t"500.00"\t"RUB"\t"Карта"\t"Зарплата"\t"Доходы"\t"Аванс"
"2026.01.04"\t"-200.00"\t"RUB"\t"Карта"\t"Перевод"\t"Накопительный"\t"На цель"
"2026.01.05"\t"-10.25"\t"USD"\t"Долларовая карта"\t"Кафе"\t"Еда"\t"Coffee"
"2026.01.06"\t"0.00"\t"RUB"\t"Карта"\t"Продукты"\t"Еда"\t"Ноль"
""\t""\t""\t""\t""\t""\t""`;

function planFor(text=moneyOk,state:{accounts:any[];categories:any[];transactions:any[];adjustments?:any[]}={accounts:[],categories:[],transactions:[]}){const parsed=parseDelimited(text);return{parsed,plan:prepareTransactionImport(parsed.rows,suggestImportMapping(parsed.headers),state,"create")}}

test("MoneyOK TSV detects columns and preserves multiline comments",()=>{const {parsed,plan}=planFor();const mapping=suggestImportMapping(parsed.headers);assert.equal(mapping.group,"Группа статей");assert.equal(plan.sourceRows,7);const expense=plan.transactions.find(item=>item.type==="expense"&&item.amount===125.5);assert.ok(expense);assert.equal(expense.comment,"Первая строка\nВторая строка");const category=plan.categories.find(item=>item.id===expense.categoryId);assert.equal(category?.name,"Продукты");assert.equal(plan.categories.find(item=>item.id===category?.parentId)?.name,"Еда")});

test("MoneyOK signed amounts produce expenses and income",()=>{const {plan}=planFor();assert.ok(plan.transactions.some(item=>item.type==="expense"&&item.amount===125.5));assert.ok(plan.transactions.some(item=>item.type==="income"&&item.amount===500))});

test("MoneyOK account balance is opening balance rather than income",()=>{const {plan}=planFor();assert.equal(plan.transactions.filter(item=>item.title==="Остаток на счете").length,0);const card=plan.accounts.find(item=>item.name==="Карта");assert.ok(card);assert.equal(card.initialBalance,1000)});

test("MoneyOK transfer is one neutral transfer between two accounts",()=>{const {plan}=planFor();const transfer=plan.transactions.find(item=>item.type==="transfer");assert.ok(transfer?.destinationAccountId);assert.equal(plan.transactions.filter(item=>item.type==="transfer").length,1);const state={...seedState,accounts:plan.accounts,categories:plan.categories,transactions:plan.transactions,adjustments:plan.adjustments};const entries=buildLedgerEntries(state);const source=plan.accounts.find(item=>item.id===transfer?.accountId)!;const destination=plan.accounts.find(item=>item.id===transfer?.destinationAccountId)!;const sourceChange=accountBalanceFromLedger(0,source.id,entries)-accountBalanceFromLedger(0,source.id,entries,"2026-01-03");const destinationChange=accountBalanceFromLedger(0,destination.id,entries)-accountBalanceFromLedger(0,destination.id,entries,"2026-01-03");assert.equal(sourceChange,-200);assert.equal(destinationChange,200)});

test("MoneyOK creates a USD account and keeps its currency",()=>{const {plan}=planFor();const usd=plan.accounts.find(item=>item.name==="Долларовая карта");assert.equal(usd?.currency,"USD");assert.ok(plan.transactions.some(item=>item.accountId===usd?.id&&item.amount===10.25))});

test("MoneyOK zero and empty rows are skipped with reasons",()=>{const {plan}=planFor();assert.equal(plan.issues.length,2);assert.match(plan.issues[0].reason,/нулевая/);assert.match(plan.issues[1].reason,/не указана сумма/)});

test("MoneyOK repeated import only reports duplicates",()=>{const {plan:first}=planFor();const imported=applyTransactionImport({...seedState,accounts:[],categories:[],transactions:[],adjustments:[]},first);const {plan:second}=planFor(moneyOk,imported);assert.equal(second.transactions.length,0);assert.equal(second.adjustments.length,0);assert.equal(second.accounts.length,0);assert.equal(second.categories.length,0);assert.equal(second.duplicates,4)});
