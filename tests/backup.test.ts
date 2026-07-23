import test from "node:test";
import assert from "node:assert/strict";
import { createBackup, mergeBackup, validateBackup } from "../src/lib/backup";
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
