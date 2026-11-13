import test from "node:test";
import assert from "node:assert/strict";
import { backupToState, createBackup, mergeBackup, validateBackup } from "../src/lib/backup";
import { seedState } from "../src/lib/seed";
import type {FinancialScenario} from "../src/lib/types";

test("creates and validates a complete versioned backup", () => {
  const backup=createBackup(seedState);const result=validateBackup(JSON.parse(JSON.stringify(backup)));
  assert.equal(result.ok,true);assert.equal(backup.version,1);assert.equal(backup.operations.length,seedState.transactions.length);
});

test("backup is an immutable snapshot and cannot mutate the live financial arrays",()=>{
  const state=structuredClone(seedState);const backup=createBackup(state);backup.accounts[0].name="Изменено в backup";backup.operations.splice(0,1);assert.notEqual(state.accounts[0].name,backup.accounts[0].name);assert.equal(state.transactions.length,seedState.transactions.length);
});

test("rejects malformed JSON state before it can be imported", () => {
  const backup=createBackup(seedState) as unknown as Record<string,unknown>;backup.accounts=[{id:"broken"}];
  const result=validateBackup(backup);assert.equal(result.ok,false);if(!result.ok)assert.ok(result.errors.some(error=>error.includes("accounts[0]")));
});

test("rejects unsupported backup versions", () => {
  const backup={...createBackup(seedState),version:2};const result=validateBackup(backup);assert.equal(result.ok,false);
});

test("merge keeps local records and lets imported matching ids win", () => {
  const backup=createBackup({...seedState,accounts:seedState.accounts.map(account=>account.id==="cash"?{...account,name:"Импортированный счёт"}:account)});
  backup.accounts.push({id:"new-account",name:"Новый",type:"cash",currency:"RUB",initialBalance:0,icon:"💵"});
  const merged=mergeBackup(seedState,backup);assert.equal(merged.accounts.find(account=>account.id==="cash")?.name,"Импортированный счёт");assert.ok(merged.accounts.some(account=>account.id==="new-account"));
});

test("backup preserves the audit journal",()=>{
  const state={...seedState,auditEvents:[{id:"audit-1",entityType:"account",entityId:"cash",action:"update" as const,previousValue:{initialBalance:1},nextValue:{initialBalance:2},createdAt:"2026-01-01T00:00:00.000Z"}]};
  const backup=createBackup(state);const result=validateBackup(JSON.parse(JSON.stringify(backup)));assert.equal(result.ok,true);assert.equal(backup.auditEvents?.[0].id,"audit-1");
});

test("backup preserves scenario assumptions and extended goals",()=>{const state={...seedState,scenarios:[{id:"scenario",name:"Оптимистичный",kind:"optimistic" as const,createdAt:"2026-01-01T00:00:00.000Z",assumptions:[{id:"a",type:"salary_change" as const,amount:10000,monthly:true}]}],goals:[{id:"goal",name:"Дом",targetAmount:1000000,accountId:"cash",targetDate:"2028-01-01",monthlyContribution:25000,expectedReturn:8,inflationRate:5,priority:"high" as const,linkedAccountIds:["cash"]}]};const backup=createBackup(state);const result=validateBackup(JSON.parse(JSON.stringify(backup)));assert.equal(result.ok,true);assert.equal(backup.scenarios?.[0].assumptions[0].amount,10000);assert.equal(backup.goals[0].monthlyContribution,25000)});
test("import rejects a non-object damaged payload",()=>{const result=validateBackup("not-json-state");assert.equal(result.ok,false)});
test("import rejects duplicate entity identifiers",()=>{const backup=createBackup(seedState);backup.accounts.push({...backup.accounts[0]});const result=validateBackup(backup);assert.equal(result.ok,false);if(!result.ok)assert.ok(result.errors.some(error=>error.includes("повторяющийся id")))});
test("backup preserves the selected chat processing mode",()=>{const backup=createBackup({...seedState,chatDefaults:{accountId:"cash",currency:"RUB",mode:"premium"}});assert.equal(backup.settings.chatDefaults?.mode,"premium")});
test("import rejects an unknown chat processing mode",()=>{const backup=JSON.parse(JSON.stringify(createBackup(seedState))) as {settings:{chatDefaults:{mode:string}}};backup.settings.chatDefaults.mode="unlimited";const result=validateBackup(backup);assert.equal(result.ok,false)});
test("import rejects reimbursement without a linked expense",()=>{const backup=JSON.parse(JSON.stringify(createBackup(seedState)));backup.operations.push({id:"r",type:"reimbursement",amount:10,accountId:"cash",date:"2026-01-01",linkedExpenseId:"missing"});const result=validateBackup(backup);assert.equal(result.ok,false)});
test("import rejects reimbursements above the original expense",()=>{const backup=JSON.parse(JSON.stringify(createBackup(seedState)));backup.operations.push({id:"r",type:"reimbursement",amount:999999,accountId:"cash",date:"2026-01-01",linkedExpenseId:"seed-2"});const result=validateBackup(backup);assert.equal(result.ok,false)});
test("backup preserves events and their accounting mode",()=>{const state={...seedState,events:[{id:"event",name:"Отпуск",date:"2026-07-01",status:"archived" as const,createdAt:"2026-06-01T00:00:00Z"}],eventAccountingMode:"as_event" as const};const backup=createBackup(state);assert.equal(backup.events?.[0].name,"Отпуск");assert.equal(backup.settings.eventAccountingMode,"as_event")});
test("backup preserves digest read markers and significance settings",()=>{const state={...seedState,lastDigestViewedAt:"2026-08-12T08:00:00.000Z",lastActiveAt:"2026-08-12T07:00:00.000Z",seenDigestItemIds:["digest:one"],changeDigestPreferences:{minimumAmount:9000,showRegularOperations:false,importantOnly:true,hiddenAccountIds:["cash"]}};const restored=backupToState(createBackup(state));assert.equal(restored.lastDigestViewedAt,state.lastDigestViewedAt);assert.deepEqual(restored.seenDigestItemIds,["digest:one"]);assert.deepEqual(restored.changeDigestPreferences,state.changeDigestPreferences)});
test("import rejects operation linked to a missing event",()=>{const backup=JSON.parse(JSON.stringify(createBackup(seedState)));backup.operations[0].eventId="missing";const result=validateBackup(backup);assert.equal(result.ok,false)});

test("backup keeps saved and discarded Cash scenarios with immutable baselines",()=>{
  const scenario:FinancialScenario={id:"cash-scenario",type:"new_loan",status:"saved",input:{rawText:"кредит",amount:500000,currency:"RUB",termMonths:36,annualRate:24,paymentType:"annuity",startDate:"2026-08-13"},assumptions:[],baselineSnapshot:{capturedAt:"2026-08-13T09:00:00.000Z",asOfDate:"2026-08-13",horizonMonths:60,baseCurrency:"RUB",availableBalance:80000,reserveBalance:10000,spendableBalance:70000,monthlyPlannedIncome:90000,monthlyMandatoryExpenses:40000,monthlyCreditPayments:0,monthlySubscriptions:0,existingDebt:0,balances:[],cashFlows:[],exchangeRates:[],quality:{level:"high",score:100,missing:[],warnings:[],estimated:false}},result:{currency:"RUB",inputCurrency:"RUB",scenarioAmount:500000,scenarioPrincipal:500000,monthlyPayment:19616,totalPayments:706176,overpayment:206176,safeSpendingBefore:50000,safeSpendingAfter:30384,freeCashBefore:50000,freeCashAfter:30384,minimumForecastBalance:20000,baselineMinimumForecastBalance:70000,cashGapAmount:0,projection:[],paymentSchedule:[],risks:[],saferConditions:[],missingData:[],formula:"P = S * r / (1 - (1 + r)^-n)",precisionNote:"Ориентировочный расчёт"},createdAt:"2026-08-13T09:00:00.000Z",updatedAt:"2026-08-13T09:00:00.000Z"};
  const discarded:FinancialScenario={...scenario,id:"discarded-scenario",status:"discarded"};const state={...seedState,financialScenarios:[scenario,discarded]};const backup=createBackup(state);const result=validateBackup(JSON.parse(JSON.stringify(backup)));assert.equal(result.ok,true);const restored=backupToState(backup);assert.deepEqual(restored.financialScenarios?.map(item=>item.status),["saved","discarded"]);assert.equal(restored.financialScenarios?.[0].baselineSnapshot.capturedAt,"2026-08-13T09:00:00.000Z");restored.financialScenarios![0].baselineSnapshot.availableBalance=1;assert.equal(state.financialScenarios[0].baselineSnapshot.availableBalance,80000);
});

test("legacy backup without Cash scenarios remains valid and restores an empty collection",()=>{
  const backup=createBackup(seedState);delete backup.financialScenarios;const result=validateBackup(backup);assert.equal(result.ok,true);assert.deepEqual(backupToState(backup).financialScenarios,[]);
});

test("backup validation rejects malformed Cash scenario collections without throwing",()=>{
  const backup=createBackup(seedState) as unknown as Record<string,unknown>;backup.financialScenarios={id:"not-an-array"};const result=validateBackup(backup);assert.equal(result.ok,false);if(!result.ok)assert.ok(result.errors.some(error=>error.includes("financialScenarios")));
});

test("backup validation rejects damaged nested scenario data",()=>{
  const scenario:FinancialScenario={id:"damaged",type:"large_purchase",status:"saved",input:{rawText:"покупка",amount:1000,currency:"RUB"},assumptions:[],baselineSnapshot:{capturedAt:"2026-08-13T09:00:00.000Z",asOfDate:"2026-08-13",horizonMonths:12,baseCurrency:"RUB",availableBalance:10000,reserveBalance:0,spendableBalance:10000,monthlyPlannedIncome:10000,monthlyMandatoryExpenses:5000,monthlyCreditPayments:0,monthlySubscriptions:0,existingDebt:0,balances:[],cashFlows:[],exchangeRates:[],quality:{level:"high",score:100,missing:[],warnings:[],estimated:false}},createdAt:"2026-08-13T09:00:00.000Z",updatedAt:"2026-08-13T09:00:00.000Z"};
  const backup=createBackup({...seedState,financialScenarios:[scenario]}) as unknown as {financialScenarios:Array<{baselineSnapshot:{quality:{score:unknown}}}>};backup.financialScenarios[0].baselineSnapshot.quality.score="100";const result=validateBackup(backup);assert.equal(result.ok,false);if(!result.ok)assert.ok(result.errors.some(error=>error.includes("quality.score")));
});

test("backup settings cannot override schema version or financial collections",()=>{
  const backup=createBackup(seedState) as unknown as ReturnType<typeof createBackup>&{settings:ReturnType<typeof createBackup>["settings"]&{stateSchemaVersion:number;accounts:[];financialScenarios:string}};backup.settings.stateSchemaVersion=2;backup.settings.accounts=[];backup.settings.financialScenarios="broken";const restored=backupToState(backup);assert.equal(restored.stateSchemaVersion,10);assert.equal(restored.accounts.length,seedState.accounts.length);assert.deepEqual(restored.financialScenarios,seedState.financialScenarios);
});
