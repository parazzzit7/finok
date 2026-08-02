import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { accountBalanceFromLedger, buildLedgerEntries } from "../src/lib/ledger";
import { inferMoneyOkAccountType, normalizeMoneyOkImport, parseMoneyOkCsv, parseMoneyOkTransferDestination } from "../src/lib/moneyOkImport";
import { applyTransactionImport } from "../src/lib/transactionImport";
import { seedState } from "../src/lib/seed";
import { FinanceState } from "../src/lib/types";
import { categorySourceKey } from "../src/services/categoryMatcher";

const fixture=fs.readFileSync(path.join(process.cwd(),"tests/fixtures/moneyok-sanitized.tsv"),"utf8");
const empty:FinanceState={...seedState,accounts:[],categories:[],transactions:[],products:[],portfolio:[],forecasts:[],goals:[],budgets:[],adjustments:[],reconciliations:[]};
function imported(){const model=parseMoneyOkCsv(fixture);const plan=normalizeMoneyOkImport(model,empty,"create");return{model,plan,state:applyTransactionImport(empty,plan)}}
function balance(state:FinanceState,name:string,date="2026-07-26"){const account=state.accounts.find(item=>item.name===name)!;return accountBalanceFromLedger(account.initialBalance,account.id,buildLedgerEntries(state),date)}

test("destination descriptor separates account name and explicit amount",()=>{assert.deepEqual(parseMoneyOkTransferDestination("Альфа USD (+3)"),{accountName:"Альфа USD",explicitAmount:3});assert.deepEqual(parseMoneyOkTransferDestination("ВКЛАД АЛЬФА (+50000)"),{accountName:"ВКЛАД АЛЬФА",explicitAmount:50000});assert.deepEqual(parseMoneyOkTransferDestination("СЕЙВ"),{accountName:"СЕЙВ",explicitAmount:undefined})});
test("pipeline keeps all 18 authoritative snapshot accounts including zero",()=>{const {model,plan,state}=imported();assert.equal(model.snapshots.length,18);assert.equal(plan.moneyOk.snapshotAccounts,18);assert.ok(state.accounts.some(item=>item.name==="Сбер Вклад"&&item.initialBalance===0));assert.equal(plan.moneyOk.reconciliation.every(item=>item.ok),true)});
test("MoneyOK exposes confidence for every risky import decision",()=>{const {plan}=imported();assert.ok(plan.moneyOk.decisions.some(item=>item.kind==="account_type"));assert.ok(plan.moneyOk.decisions.some(item=>item.kind==="archive"&&item.confidence.requiresReview));assert.ok(plan.moneyOk.decisions.some(item=>item.kind==="commission"&&item.confidence.score===0));assert.ok(plan.moneyOk.accounts.every(item=>item.confidence&&item.confidence.factors.length>0))});
test("pipeline never creates descriptor or deleted placeholder accounts",()=>{const {state}=imported();for(const forbidden of ["/удален/","Альфа USD (+3)","Альфа USD (+2)","Альфа USD (+45)","ВКЛАД АЛЬФА (+50000)"])assert.equal(state.accounts.some(item=>item.name===forbidden),false);assert.ok(state.transactions.some(item=>item.legacyCounterparty==="/удален/"&&!item.destinationAccountId))});
test("multicurrency transfer uses RUB source and explicit USD destination",()=>{const {state}=imported();const transfer=state.transactions.find(item=>item.amount===231&&item.type==="transfer")!;assert.equal(transfer.parts?.[0].amount,231);assert.equal(transfer.parts?.[0].currency,"RUB");assert.equal(transfer.parts?.[1].amount,3);assert.equal(transfer.parts?.[1].currency,"USD");assert.equal(state.accounts.find(item=>item.id===transfer.destinationAccountId)?.name,"Альфа USD")});
test("snapshots remain authoritative while future operations stay in history",()=>{const {state}=imported();assert.equal(balance(state,"Наличные"),680);assert.equal(balance(state,"КОПИЛКА Н"),0);assert.equal(balance(state,"Озон Рассрочка"),3623);assert.equal(balance(state,"СПЛИТ"),0);assert.equal(balance(state,"Альфа USD"),50);assert.equal(balance(state,"ВКЛАД АЛЬФА"),51871.09);assert.ok(state.transactions.some(item=>item.date==="2026-07-27"&&item.amount===823.2));assert.ok(Math.abs(balance(state,"ВКЛАД АЛЬФА","2026-07-27")-52694.29)<0.001)});
test("identical real rows survive once and same file import is idempotent",()=>{const {plan,state}=imported();assert.equal(plan.transactions.filter(item=>item.date==="2026-02-16"&&item.amount===2000).length,2);const second=normalizeMoneyOkImport(parseMoneyOkCsv(fixture),state,"create");assert.equal(second.transactions.length,0);assert.equal(second.adjustments.length,0);assert.equal(second.categories.length,0);assert.equal(second.categoryUpdates?.length,0);assert.equal(second.duplicates,plan.transactions.length)});

test("technical BOM separator rows are ignored instead of reported as broken operations",()=>{
  const input=`"Дата"\t"Сумма"\t"Валюта"\t"Счет"\t"Статья"\t"Группа статей"\t"Комментарий"
"2026.01.01"\t"100"\t"RUB"\t"Карта"\t"Остаток на счете"\t""\t""
""\t""\t""\t""\t""\t""\t"\uFEFF"`;
  const model=parseMoneyOkCsv(input);assert.equal(model.sourceRows,1);assert.equal(model.ignoredRows,1);assert.equal(model.issues.length,0);
});

test("recognized header variants are also used to read values",()=>{
  const input=`" дата "\t"Сумма"\t"Валюта"\t"Счёт"\t"Статья"\t"Группа статей"\t"Комментарий"
"2026.01.01"\t"100"\t"RUB"\t"Карта"\t"Остаток на счете"\t""\t""`;
  const model=parseMoneyOkCsv(input);assert.equal(model.snapshots[0]?.accountName,"Карта");assert.equal(model.issues.length,0);
});

test("overlapping exports import only new semantic occurrences",()=>{
  const header=`"Дата"\t"Сумма"\t"Валюта"\t"Счет"\t"Статья"\t"Группа статей"\t"Комментарий"`;
  const firstText=`${header}
"2026.01.03"\t"90"\t"RUB"\t"Карта"\t"Остаток на счете"\t""\t""
"2026.01.03"\t"0"\t"RUB"\t"Наличные"\t"Остаток на счете"\t""\t""
"2026.01.02"\t"-10"\t"RUB"\t"Карта"\t"Покупка"\t"Еда"\t""`;
  const secondText=`${header}
"2026.01.04"\t"80"\t"RUB"\t"Карта"\t"Остаток на счете"\t""\t""
"2026.01.04"\t"10"\t"RUB"\t"Наличные"\t"Остаток на счете"\t""\t""
"2026.01.02"\t"-10"\t"RUB"\t"Карта"\t"Покупка"\t"Еда"\t""
"2026.01.04"\t"-10"\t"RUB"\t"Карта"\t"Перевод"\t"Наличные"\t""`;
  const first=normalizeMoneyOkImport(parseMoneyOkCsv(firstText),empty,"create");const state=applyTransactionImport(empty,first);const second=normalizeMoneyOkImport(parseMoneyOkCsv(secondText),state,"create");
  assert.equal(second.duplicates,1);assert.equal(second.transactions.length,1);assert.equal(second.adjustments.length,0);assert.equal(second.moneyOk.reconciliation.every(item=>item.ok),true);
});

test("an unverified destination does not create a ghost account",()=>{
  const input=`"Дата"\t"Сумма"\t"Валюта"\t"Счет"\t"Статья"\t"Группа статей"\t"Комментарий"
"2026.01.02"\t"90"\t"RUB"\t"Карта"\t"Остаток на счете"\t""\t""
"2026.01.01"\t"-10"\t"RUB"\t"Карта"\t"Перевод"\t"Удалённая карта"\t""`;
  const plan=normalizeMoneyOkImport(parseMoneyOkCsv(input),empty,"create");const transfer=plan.transactions.find(item=>item.type==="transfer");
  assert.equal(plan.accounts.some(item=>item.name==="Удалённая карта"),false);assert.equal(transfer?.destinationAccountId,undefined);assert.equal(transfer?.legacyCounterparty,"Удалённая карта");assert.equal(plan.moneyOk.unresolvedReferences.length,1);
});

test("existing account type and archive overrides are committed without duplicate accounts",()=>{
  const {model,state}=imported();const preview=normalizeMoneyOkImport(model,state,"create");const account=preview.moneyOk.accounts.find(item=>item.name==="Безналичные")!;
  const plan=normalizeMoneyOkImport(model,state,"create",{[account.key]:{type:"debit_card",archived:true}});const next=applyTransactionImport(state,plan);
  assert.equal(plan.accounts.length,0);assert.equal(plan.accountUpdates?.length,1);assert.equal(next.accounts.length,state.accounts.length);assert.equal(next.accounts.find(item=>item.name==="Безналичные")?.type,"debit_card");assert.equal(next.accounts.find(item=>item.name==="Безналичные")?.archived,true);
});

test("semantic deduplication recognizes transactions imported by the legacy file-hash identity",()=>{
  const {model,state}=imported();const legacy:FinanceState={...state,transactions:state.transactions.map((transaction,index)=>{const {importSemanticId:_,...rest}=transaction;return{...rest,externalImportId:`moneyok:legacy:${index}`}})};
  const plan=normalizeMoneyOkImport(model,legacy,"create");assert.equal(plan.transactions.length,0);assert.equal(plan.duplicates,state.transactions.length);assert.equal(plan.adjustments.length,0);
});

test("account inference avoids substring traps and recognizes general debt signals",()=>{
  assert.equal(inferMoneyOkAccountType("Безналичные"),"bank_account");assert.equal(inferMoneyOkAccountType("Кредитная карта"),"credit_card");assert.equal(inferMoneyOkAccountType("Рассрочка магазина"),"loan");assert.equal(inferMoneyOkAccountType("Микрозайм"),"loan");
});

test("category import preserves parent structure and semantically combines sibling synonyms",()=>{
  const input=`"Дата"\t"Сумма"\t"Валюта"\t"Счет"\t"Статья"\t"Группа статей"\t"Комментарий"
"2026.01.02"\t"80"\t"RUB"\t"Карта"\t"Остаток на счете"\t""\t""
"2026.01.01"\t"-10"\t"RUB"\t"Карта"\t"Продукты"\t"Еда"\t""
"2026.01.01"\t"-10"\t"RUB"\t"Карта"\t"Супермаркеты"\t"Еда"\t""`;
  const state:FinanceState={...empty,categories:[{id:"food",name:"Еда",type:"expense",icon:"🛒"}]};
  const plan=normalizeMoneyOkImport(parseMoneyOkCsv(input),state,"create");
  const child=plan.categories.find(item=>item.name==="Продукты")!;
  assert.equal(child.parentId,"food");
  assert.equal(child.icon,"🛒");
  assert.equal(plan.transactions[0].categoryId,child.id);
  assert.equal(plan.transactions[1].categoryId,child.id);
  assert.deepEqual(plan.moneyOk.categoryStats,{found:3,merged:2,created:1,iconsAutomatic:1,needsReview:0,lowConfidence:[]});
});

test("an exact category outside the imported parent is reused without a duplicate and flagged",()=>{
  const input=`"Дата"\t"Сумма"\t"Валюта"\t"Счет"\t"Статья"\t"Группа статей"\t"Комментарий"
"2026.01.02"\t"90"\t"RUB"\t"Карта"\t"Остаток на счете"\t""\t""
"2026.01.01"\t"-10"\t"RUB"\t"Карта"\t"Аптеки"\t"Здоровье"\t""`;
  const state:FinanceState={...empty,categories:[{id:"pharmacy",name:"Аптеки",type:"expense",icon:"💊"}]};
  const plan=normalizeMoneyOkImport(parseMoneyOkCsv(input),state,"create");
  assert.equal(plan.categories.filter(item=>item.name==="Аптеки").length,0);
  assert.equal(plan.transactions[0].categoryId,"pharmacy");
  assert.equal(plan.moneyOk.categories.find(item=>item.sourceName==="Аптеки")?.status,"needs_review");
});

test("category preview supports refusing a merge and manually changing an existing icon",()=>{
  const input=`"Дата"\t"Сумма"\t"Валюта"\t"Счет"\t"Статья"\t"Группа статей"\t"Комментарий"
"2026.01.02"\t"90"\t"RUB"\t"Карта"\t"Остаток на счете"\t""\t""
"2026.01.01"\t"-10"\t"RUB"\t"Карта"\t"Аптеки"\t""\t""`;
  const state:FinanceState={...empty,categories:[{id:"health",name:"Здоровье",type:"expense",icon:"🩺"}]};
  const model=parseMoneyOkCsv(input);const key=categorySourceKey({name:"Аптеки",type:"expense"});
  const automatic=normalizeMoneyOkImport(model,state,"create");
  assert.equal(automatic.categories.length,0);assert.equal(automatic.moneyOk.categories[0].targetName,"Здоровье");assert.equal(automatic.moneyOk.categories[0].status,"matched");
  const separate=normalizeMoneyOkImport(model,state,"create",{},{[key]:{createNew:true}});
  assert.equal(separate.categories[0].name,"Аптеки");assert.equal(separate.categories[0].icon,"💊");
  const changed=normalizeMoneyOkImport(model,state,"create",{},{[key]:{targetId:"health",icon:"💊"}});const importedState=applyTransactionImport(state,changed);
  assert.equal(changed.categoryUpdates?.length,1);assert.equal(importedState.categories.find(item=>item.id==="health")?.icon,"💊");
});

test("low confidence category is created with a neutral icon and reported for review",()=>{
  const input=`"Дата"\t"Сумма"\t"Валюта"\t"Счет"\t"Статья"\t"Группа статей"\t"Комментарий"
"2026.01.02"\t"90"\t"RUB"\t"Карта"\t"Остаток на счете"\t""\t""
"2026.01.01"\t"-10"\t"RUB"\t"Карта"\t"XYZ 4815"\t""\t""`;
  const plan=normalizeMoneyOkImport(parseMoneyOkCsv(input),empty,"create");
  assert.equal(plan.categories[0].icon,"❓");assert.equal(plan.moneyOk.categories[0].status,"needs_review");assert.deepEqual(plan.moneyOk.categoryStats.lowConfidence,["XYZ 4815"]);
});
