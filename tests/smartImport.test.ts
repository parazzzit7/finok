import test from "node:test";
import assert from "node:assert/strict";
import { seedState } from "../src/lib/seed";
import type { FinanceState } from "../src/lib/types";
import { DefaultImportCommitService } from "../src/services/importCommitService";
import { prepareSmartImport } from "../src/services/importPipeline";
import { DefaultImportRollbackService } from "../src/services/importRollbackService";
import { MockAiProvider } from "../src/services/aiProvider";
import { migrateAccount } from "../src/lib/accountTypes";

const cleanState=():FinanceState=>({...seedState,transactions:[],products:[],portfolio:[],exchangeRates:[],importBatches:[],auditEvents:[]});
const file=(name:string,text:string)=>({name,mimeType:name.endsWith(".json")?"application/json":"text/csv",text});
const expenses=file("expenses.csv",`Дата;Сумма;Счёт;Категория;Тип;Валюта;Комментарий
20.07.2026;-1 250,50;Основная карта;Еда;Расход;RUB;Супермаркет`);

test("smart import recognizes CSV expenses",async()=>{
  const preview=await prepareSmartImport(expenses,cleanState());
  const transaction=preview.candidates.find(item=>item.kind==="transaction"&&item.status==="ready");
  assert.ok(transaction&&transaction.kind==="transaction");assert.equal(transaction.entity.type,"expense");assert.equal(transaction.entity.amount,1250.5);assert.equal(transaction.entity.categoryId,"food");
});

test("transfer is one linked operation with two movements",async()=>{
  const input=file("transfer.csv",`Дата;Сумма;Счёт;Счёт назначения;Тип;Валюта
2026-07-21;5000;Основная карта;Наличные;Перевод;RUB`);
  const preview=await prepareSmartImport(input,cleanState());const transfer=preview.candidates.find(item=>item.kind==="transfer");
  assert.ok(transfer&&transfer.kind==="transfer");assert.equal(transfer.status,"ready");assert.equal(transfer.entity.parts?.length,2);assert.equal(transfer.entity.destinationAccountId,"cash");
});

test("explicit commission is imported as a separate expense",async()=>{
  const input=file("transfer-fee.csv",`Дата;Сумма;Счёт;Счёт назначения;Тип;Валюта;Комиссия
2026-07-21;5000;Основная карта;Наличные;Перевод;RUB;75`);const preview=await prepareSmartImport(input,cleanState());const ready=preview.candidates.filter(item=>item.status==="ready");assert.equal(ready.filter(item=>item.kind==="transfer").length,1);const fee=ready.find(item=>item.kind==="transaction"&&item.entity.title?.startsWith("Комиссия"));assert.ok(fee&&fee.kind==="transaction");assert.equal(fee.entity.amount,75);
});

test("multiple accounts are recognized before commit",async()=>{
  const input=file("accounts.json",JSON.stringify({accounts:[{account:"Кошелёк",accountType:"cash",currency:"RUB",balance:1500},{account:"Брокер",accountType:"investment",currency:"USD",balance:0}]}));
  const preview=await prepareSmartImport(input,cleanState());const accounts=preview.candidates.filter(item=>item.kind==="account"&&item.status==="ready");
  assert.equal(accounts.length,2);assert.deepEqual(accounts.map(item=>item.kind==="account"&&item.entity.type),["cash","brokerage"]);
});

test("compound purchase keeps multiple categories and payment sources",async()=>{
  const input=file("split.json",JSON.stringify({transactions:[{date:"2026-07-23",amount:1000,currency:"RUB",account:"Основная карта",type:"expense",allocations:[{category:"Еда",amount:600},{category:"Транспорт",amount:400}],payments:[{account:"Основная карта",amount:700},{account:"Наличные",amount:300}]}]}));
  const preview=await prepareSmartImport(input,cleanState());const transaction=preview.candidates.find(item=>item.kind==="transaction"&&item.status==="ready");assert.ok(transaction&&transaction.kind==="transaction");assert.equal(transaction.entity.allocations?.length,2);assert.equal(transaction.entity.parts?.length,2);
});

test("unknown table structure can be mapped through an injected AI adapter",async()=>{
  const input=file("unknown.table",`A;B;C;D
2026-07-20;-100;Основная карта;RUB`);const provider=new MockAiProvider({mapping:{date:"A",amount:"B",account:"C",currency:"D"},confidence:.96});const preview=await prepareSmartImport(input,cleanState(),{provider});assert.equal(preview.mapping.account,"C");assert.ok(preview.candidates.some(item=>item.kind==="transaction"&&item.status==="ready"));
});

test("loan without interest rate stays in review",async()=>{
  const input=file("loan.json",JSON.stringify({loans:[{title:"Кредит на ремонт",amount:500000,currency:"RUB",startDate:"2026-07-01",account:"Основная карта",interestFrequency:"monthly",capitalization:"simple"}]}));
  const preview=await prepareSmartImport(input,cleanState());const loan=preview.candidates.find(item=>item.kind==="loan");
  assert.equal(loan?.status,"needsReview");assert.ok(preview.questions.some(question=>question.id.includes("interestRate")));
});

test("deposit with complete rate data is ready",async()=>{
  const input=file("deposit.json",JSON.stringify({deposits:[{title:"Накопительный вклад",amount:100000,currency:"RUB",startDate:"2026-07-01",account:"Основная карта",interestRate:14.5,interestFrequency:"monthly",capitalization:"capitalized"}]}));
  const preview=await prepareSmartImport(input,cleanState());const deposit=preview.candidates.find(item=>item.kind==="deposit");
  assert.equal(deposit?.status,"ready");if(deposit?.kind==="deposit")assert.equal(deposit.entity.annualRate,14.5);
});

test("unknown category requires a choice and can be created",async()=>{
  const input=file("coffee.csv",`Дата;Сумма;Счёт;Категория;Тип;Валюта
2026-07-22;-350;Основная карта;Кофе навынос;Расход;RUB`);
  const first=await prepareSmartImport(input,cleanState());const question=first.questions.find(item=>item.id.startsWith("category:expense:"));assert.ok(question);
  const second=await prepareSmartImport(input,cleanState(),{batchId:first.batchId,answers:{[question.id]:"create"}});
  assert.ok(second.candidates.some(item=>item.kind==="category"&&item.status==="ready"));assert.ok(second.candidates.some(item=>item.kind==="transaction"&&item.status==="ready"));
});

test("repeated file rows are detected as duplicates",async()=>{
  const state=cleanState();const first=await prepareSmartImport(expenses,state);const committed=new DefaultImportCommitService().commit(state,first);assert.equal(committed.ok,true);if(!committed.ok)return;assert.ok(committed.state.localPatterns?.some(pattern=>pattern.kind==="import_mapping"&&pattern.key==="дата"&&pattern.value==="date"));
  const second=await prepareSmartImport(expenses,committed.state);assert.ok(second.candidates.some(item=>item.status==="duplicate"));
});

test("latest import batch rolls back all tagged entities",async()=>{
  const state=cleanState();const preview=await prepareSmartImport(expenses,state);const committed=new DefaultImportCommitService().commit(state,preview);assert.equal(committed.ok,true);if(!committed.ok)return;
  const rolledBack=new DefaultImportRollbackService().rollback(committed.state,preview.batchId);assert.equal(rolledBack.ok,true);if(!rolledBack.ok)return;
  assert.equal(rolledBack.state.transactions.length,state.transactions.length);assert.equal(rolledBack.state.importBatches?.[0].status,"rolled_back");
});

test("corrupted JSON is rejected before preview commit",async()=>{
  const preview=await prepareSmartImport(file("broken.json",`{"transactions":[`),cleanState());assert.equal(preview.canCommit,false);assert.ok(preview.errors.some(error=>error.includes("повреждён")));
});

test("safe normalization fixes values and removes technical rows without questions",async()=>{
  const input=file("normalized.csv",`Дата;Сумма;Счёт;Категория;Тип;Валюта
14.06.2026;1 250,50 ₽;Основная   карта;Еда;Расход;₽
Дата;Сумма;Счёт;Категория;Тип;Валюта
Итого;1 250,50;;;;`);
  const preview=await prepareSmartImport(input,cleanState());const transaction=preview.candidates.find(item=>item.kind==="transaction"&&item.status==="ready");
  assert.ok(transaction&&transaction.kind==="transaction");assert.equal(transaction.entity.date,"2026-06-14");assert.equal(transaction.entity.amount,1250.5);assert.ok(preview.issueSummary.autoFixed>=5);assert.equal(preview.questions.length,0);assert.equal(preview.skippedRows,2);
});

test("similar account ambiguities are grouped and keep a safe broad type",async()=>{
  const input=file("family.csv",`Дата;Сумма;Счёт;Тип;Валюта
2026-06-10;-100;Семейный;Расход;RUB
2026-06-11;-200;Семейный;Расход;RUB`);
  const preview=await prepareSmartImport(input,cleanState());const question=preview.questions.find(item=>item.id==="account:семейный:type");const account=preview.candidates.find(item=>item.kind==="account"&&item.entity.name==="Семейный");
  assert.ok(question);assert.deepEqual(question.rowIndexes,[2,3]);assert.equal(question.applyScope,"account");assert.ok(account&&account.kind==="account");assert.equal(account.entity.type,"bank_account");assert.equal(account.status,"ready");
});

test("every clarification has context and a mobile-completable fallback",async()=>{
  const input=file("missing.csv",`Дата;Сумма;Счёт;Тип;Валюта
2026-06-14;-;Основная карта;Расход;RUB`);const preview=await prepareSmartImport(input,cleanState());const question=preview.questions.find(item=>item.field==="amount");
  assert.ok(question);assert.equal(question.issueClass,"critical");assert.equal(question.context.rowIndex,2);assert.equal(question.context.rawValues["Сумма"],"-");assert.ok(question.options.length>0);assert.equal(question.allowManual,true);assert.equal(question.allowSkip,true);assert.equal(question.allowDefer,true);
  const skipped=await prepareSmartImport(input,cleanState(),{batchId:preview.batchId,answers:{[question.id]:"__skip__"}});assert.ok(skipped.candidates.some(item=>item.rowIndex===2&&item.status==="skipped"));assert.ok(!skipped.questions.some(item=>item.id===question.id));
});

test("credit card type is inferred from signals with an explanation",async()=>{
  const input=file("credit.json",JSON.stringify({accounts:[{account:"Кредитка СБЕР",currency:"RUB",balance:-35000}]}));const preview=await prepareSmartImport(input,cleanState());const account=preview.candidates.find(item=>item.kind==="account");
  assert.ok(account&&account.kind==="account");assert.equal(account.entity.type,"credit_card");assert.equal(account.entity.initialBalance,-35000);assert.equal(account.status,"ready");assert.ok(preview.corrections.some(item=>item.reason.includes("отрицательный баланс")||item.reason.includes("кредит")));
});

test("legacy account types migrate without losing purpose",()=>{
  const debit=migrateAccount({id:"legacy-card",name:"Карта",type:"debit",currency:"RUB",initialBalance:10,icon:"💳"});const savings=migrateAccount({id:"legacy-savings",name:"Копилка",type:"savings",currency:"RUB",initialBalance:20,icon:"💰"});
  assert.equal(debit.type,"debit_card");assert.equal(debit.initialBalance,10);assert.equal(savings.type,"savings_account");assert.equal(savings.purpose,"savings");
});
