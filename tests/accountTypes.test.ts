import assert from "node:assert/strict";
import test from "node:test";
import {accountBaseKindFromLegacy, accountTypeChangePreview, availableAccountTypeDefinitions, canDeleteAccountTypeDefinition, changeAccountType, DEFAULT_ACCOUNT_TYPE_DEFINITIONS, migrateAccount, normalizeAccountTypeDefinitions} from "../src/lib/accountTypes";
import type {Account, AccountTypeDefinition} from "../src/lib/types";

const account:Account={id:"account-1",name:"Счёт",type:"debit_card",currency:"RUB",initialBalance:1250,icon:"💳"};

test("legacy account types map to separate financial base kinds",()=>{
  assert.equal(accountBaseKindFromLegacy("cash"),"asset");
  assert.equal(accountBaseKindFromLegacy("credit_card"),"credit_card");
  assert.equal(accountBaseKindFromLegacy("loan"),"loan");
  assert.equal(accountBaseKindFromLegacy("loan","installment"),"installment");
  assert.equal(accountBaseKindFromLegacy("savings_account"),"savings");
  assert.equal(accountBaseKindFromLegacy("deposit"),"deposit");
  assert.equal(accountBaseKindFromLegacy("not-known" as never),"other");
});

test("account migration is idempotent and preserves ledger identity",()=>{
  const once=migrateAccount(account),twice=migrateAccount(once);
  assert.deepEqual(twice,once);
  assert.equal(once.id,account.id);assert.equal(once.initialBalance,account.initialBalance);assert.equal(once.currency,account.currency);
});

test("changing an account type keeps id, currency and balance",()=>{
  const target=DEFAULT_ACCOUNT_TYPE_DEFINITIONS.find(item=>item.id==="system:credit-card")!;
  const changed=changeAccountType(migrateAccount(account),target);
  assert.equal(changed.id,account.id);assert.equal(changed.currency,"RUB");assert.equal(changed.initialBalance,1250);
  assert.equal(changed.baseKind,"credit_card");assert.equal(changed.accountTypeDefinitionId,target.id);
  assert.deepEqual(accountTypeChangePreview("asset","credit_card").unchanged,["история операций","текущий ledger-баланс","идентификатор счёта","валюта"]);
});

test("custom type preserves baseKind and declarative field schema",()=>{
  const now="2026-08-10T00:00:00.000Z";
  const custom:AccountTypeDefinition={id:"custom:family",name:"Семейный",icon:"⌂",baseKind:"asset",isSystem:false,isEnabled:true,sortOrder:20,createdAt:now,updatedAt:now,fieldSchema:[{id:"field-1",key:"owner",label:"Владелец",type:"text",required:true},{id:"field-2",key:"role",label:"Роль",type:"select",options:[{value:"main",label:"Основной"}]}]};
  const normalized=normalizeAccountTypeDefinitions([custom]);
  assert.equal(normalized.find(item=>item.id===custom.id)?.baseKind,"asset");
  assert.deepEqual(normalized.find(item=>item.id===custom.id)?.fieldSchema,custom.fieldSchema);
});

test("hidden type is not offered when creating an account",()=>{
  const definitions=DEFAULT_ACCOUNT_TYPE_DEFINITIONS.map(item=>item.id==="system:deposit"?{...item,isEnabled:false}:item);
  assert.equal(availableAccountTypeDefinitions(definitions).some(item=>item.id==="system:deposit"),false);
});

test("used custom type cannot be deleted",()=>{
  const definition:AccountTypeDefinition={...DEFAULT_ACCOUNT_TYPE_DEFINITIONS[0],id:"custom:used",isSystem:false};
  const used={...migrateAccount(account),accountTypeDefinitionId:definition.id};
  assert.equal(canDeleteAccountTypeDefinition(definition,[used]).ok,false);
  assert.equal(canDeleteAccountTypeDefinition(definition,[]).ok,true);
});

test("old builtin definition ids migrate once without duplicates",()=>{
  const old={id:"builtin:credit-card",name:"Кредитная карта",icon:"💳",baseKind:"credit",enabled:true,custom:false,order:2} as never;
  const normalized=normalizeAccountTypeDefinitions([old]);
  assert.equal(normalized.filter(item=>item.id==="system:credit-card").length,1);
  assert.equal(normalized.find(item=>item.id==="system:credit-card")?.baseKind,"credit_card");
});
