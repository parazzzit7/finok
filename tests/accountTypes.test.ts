import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_ACCOUNT_TYPE_DEFINITIONS, definitionForAccount, isCreditAccount, migrateAccount, normalizeAccountTypeDefinitions } from "../src/lib/accountTypes";
import { hasAccountTermsPatch, nonEmptyAccountTermsPatch, resolveAccountTermsAtDate, validateAccountTermsPatch } from "../src/lib/accountTerms";
import type { Account, AccountTermsChange, AccountTypeDefinition } from "../src/lib/types";

const base:Account={id:"account-1",name:"Счёт",type:"debit_card",currency:"RUB",initialBalance:100,icon:"💳"};

test("migration separates legacy type from financial baseKind without replacing the account",()=>{
  const migrated=migrateAccount({...base,type:"debit_card"});
  assert.equal(migrated.id,base.id);assert.equal(migrated.initialBalance,100);assert.equal(migrated.type,"debit_card");assert.equal(migrated.baseKind,"asset");assert.equal(migrated.accountTypeDefinitionId,"builtin:debit");
  assert.deepEqual(migrateAccount(migrated),migrated);
  const credit=migrateAccount({...base,type:"credit_card"});assert.equal(credit.baseKind,"credit");assert.equal(isCreditAccount(credit),true);
  const installment=migrateAccount({...base,type:"loan",subtype:"installment"});assert.equal(installment.baseKind,"installment");
});

test("custom type keeps its schema and hidden definitions still resolve existing accounts",()=>{
  const custom:AccountTypeDefinition={id:"custom:family",name:"Семейный",icon:"⌂",baseKind:"asset",enabled:false,custom:true,fieldSchema:[{id:"owner",label:"Владелец",type:"text",required:true},{id:"cycle",label:"Период",type:"recurrence"}]};
  const definitions=normalizeAccountTypeDefinitions([...DEFAULT_ACCOUNT_TYPE_DEFINITIONS,custom]);
  assert.deepEqual(definitions.find(item=>item.id===custom.id)?.fieldSchema,custom.fieldSchema);
  assert.equal(definitionForAccount({...base,baseKind:"asset",accountTypeDefinitionId:custom.id},definitions)?.name,"Семейный");
});

test("account terms resolver applies past and future changes only from effectiveFrom",()=>{
  const changes:AccountTermsChange[]=[
    {id:"past",accountId:base.id,effectiveFrom:"2026-07-15",createdAt:"2026-08-02T10:00:00Z",patch:{annualInterestRate:12},source:"user"},
    {id:"future",accountId:base.id,effectiveFrom:"2026-09-01",createdAt:"2026-08-03T10:00:00Z",patch:{annualInterestRate:14},source:"user"}
  ];
  const account={...base,baseKind:"savings" as const,baseTerms:{annualInterestRate:10},termsChanges:changes};
  assert.equal(resolveAccountTermsAtDate(account,changes,"2026-07-14").annualInterestRate,10);
  assert.equal(resolveAccountTermsAtDate(account,changes,"2026-07-15").annualInterestRate,12);
  assert.equal(resolveAccountTermsAtDate(account,changes,"2026-08-31").annualInterestRate,12);
  assert.equal(resolveAccountTermsAtDate(account,changes,"2026-09-01").annualInterestRate,14);
});

test("later created change wins when effective dates match",()=>{
  const changes:AccountTermsChange[]=[
    {id:"a",accountId:base.id,effectiveFrom:"2026-08-01",createdAt:"2026-08-01T09:00:00Z",patch:{annualInterestRate:11},source:"user"},
    {id:"b",accountId:base.id,effectiveFrom:"2026-08-01",createdAt:"2026-08-02T09:00:00Z",patch:{annualInterestRate:13},source:"user"}
  ];
  assert.equal(resolveAccountTermsAtDate({baseTerms:{annualInterestRate:10},termsChanges:changes},changes,"2026-08-10").annualInterestRate,13);
});

test("empty fields do not zero values and empty patch is rejected",()=>{
  assert.deepEqual(nonEmptyAccountTermsPatch({annualInterestRate:undefined,comment:""}),{});
  assert.equal(hasAccountTermsPatch({annualInterestRate:undefined}),false);
  assert.equal(resolveAccountTermsAtDate({baseTerms:{annualInterestRate:10,minimumBalance:5000},termsChanges:[]},[],"2026-08-10").minimumBalance,5000);
});

test("special conditions stay in their financial kind",()=>{
  assert.equal(validateAccountTermsPatch("credit",{graceEnabled:true,cashFreeLimit:50000,cashOverLimitFee:300}).ok,true);
  assert.equal(validateAccountTermsPatch("installment",{installmentAmount:120000,installmentTerm:12,installmentPayment:10000,commission:0}).ok,true);
  assert.equal(validateAccountTermsPatch("savings",{annualInterestRate:12,savingsCapitalization:true}).ok,true);
  assert.equal(validateAccountTermsPatch("credit",{savingsCapitalization:true}).ok,false);
  assert.equal(validateAccountTermsPatch("installment",{savingsCapitalization:true}).ok,false);
});
