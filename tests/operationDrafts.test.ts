import assert from "node:assert/strict";
import test from "node:test";
import { convertDraftInState, createOperationDraft, missingFieldsForDraft, normalizeOperationDraft, patchOperationDraft, transactionFromDraft, visibleOperationDrafts } from "../src/lib/operationDrafts";
import type { Account, FinanceState, OperationDraft } from "../src/lib/types";
import { backupToState, createBackup } from "../src/lib/backup";

const accounts:Account[]=[{id:"card",name:"Карта",type:"debit_card",currency:"RUB",initialBalance:10000,icon:"💳"},{id:"cash",name:"Наличные",type:"cash",currency:"RUB",initialBalance:1000,icon:"💵"}];
const state=(drafts:OperationDraft[]):FinanceState=>({stateSchemaVersion:8,dataMode:"user",onboardingCompleted:true,accounts,categories:[],transactions:[],budgets:[],forecasts:[],products:[],portfolio:[],goals:[],hiddenDashboardWidgets:[],showArchivedData:true,baseCurrency:"RUB",exchangeRates:[],reserveAccountIds:[],operationDrafts:drafts});

test("incomplete operation becomes a draft and never enters transactions",()=>{const draft=createOperationDraft({source:"cash_chat",operationType:"expense",amount:2400,currency:"RUB",date:"2026-08-11",rawText:"Потратил 2400 на обувь"},accounts);const current=state([draft]);assert.deepEqual(draft.missingFields,["sourceAccountId"]);assert.equal(draft.status,"incomplete");assert.equal(current.transactions.length,0)});

test("filling the last required field makes draft ready",()=>{const draft=createOperationDraft({source:"manual",operationType:"expense",amount:100,currency:"RUB",date:"2026-08-11"},accounts);const ready=patchOperationDraft(draft,{sourceAccountId:"card"},accounts);assert.equal(ready.status,"ready");assert.deepEqual(ready.missingFields,[])});

test("conversion creates one operation and repeated conversion is idempotent",()=>{const draft=createOperationDraft({source:"cash_chat",operationType:"expense",amount:2400,currency:"RUB",date:"2026-08-11",sourceAccountId:"card"},accounts);const first=convertDraftInState(state([draft]),draft.id);const second=convertDraftInState(first.state,draft.id);assert.equal(first.converted,true);assert.equal(second.converted,false);assert.equal(second.state.transactions.length,1);assert.equal(second.state.transactions[0].id,`draft-operation:${draft.id}`);assert.equal(second.state.operationDrafts?.[0].convertedOperationId,second.state.transactions[0].id)});

test("discarded drafts are hidden and do not alter ledger input",()=>{const draft={...createOperationDraft({source:"manual",operationType:"expense"},accounts),status:"discarded" as const};assert.deepEqual(visibleOperationDrafts([draft]),[]);assert.equal(state([draft]).transactions.length,0)});

test("transfer requires both sides",()=>{const missing=missingFieldsForDraft({operationType:"transfer",amount:500,currency:"RUB",date:"2026-08-11",sourceAccountId:"card"},accounts);assert.ok(missing.includes("destinationAccountId"));assert.ok(!missing.includes("sourceAccountId"))});

test("foreign currency requires an explicit base rate",()=>{const missing=missingFieldsForDraft({operationType:"expense",amount:10,currency:"USD",date:"2026-08-11",sourceAccountId:"card"},accounts,"RUB");assert.ok(missing.includes("exchangeRate"))});

test("category is optional and import reference survives conversion",()=>{const draft=createOperationDraft({source:"import",operationType:"expense",amount:300,currency:"RUB",date:"2026-08-11",sourceAccountId:"card",sourceReference:"file:42",importRowId:"42"},accounts);const tx=transactionFromDraft(normalizeOperationDraft(draft,accounts),state([]));assert.equal(tx.categoryId,undefined);assert.equal(tx.externalImportId,"file:42");assert.equal(tx.sourceRecordIndex,42)});

test("investment needs asset, quantity and price",()=>{const draft=createOperationDraft({source:"receipt",operationType:"investment",currency:"RUB",date:"2026-08-11",sourceAccountId:"card"},accounts);assert.deepEqual(draft.missingFields,["assetType","quantity","unitPrice"])});
test("backup preserves drafts without promoting them to operations",()=>{const draft=createOperationDraft({source:"manual",operationType:"expense",amount:50,currency:"RUB",date:"2026-08-11"},accounts);const restored=backupToState(createBackup(state([draft])));assert.equal(restored.operationDrafts?.[0].id,draft.id);assert.equal(restored.transactions.length,0)});
