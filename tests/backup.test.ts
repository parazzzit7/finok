import test from "node:test";
import assert from "node:assert/strict";
import { backupToState, createBackup, mergeBackup, validateBackup } from "../src/lib/backup";
import { seedState } from "../src/lib/seed";

test("creates and validates a complete versioned backup", () => {
  const backup=createBackup(seedState);const result=validateBackup(JSON.parse(JSON.stringify(backup)));
  assert.equal(result.ok,true);assert.equal(backup.version,1);assert.equal(backup.operations.length,seedState.transactions.length);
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
