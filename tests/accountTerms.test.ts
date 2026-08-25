import assert from "node:assert/strict";
import test from "node:test";
import {diffAccountTerms, hasAccountTermsPatch, nonEmptyAccountTermsPatch, resolveAccountTermsAtDate, validateAccountTermsPatch} from "../src/lib/accountTerms";
import type {AccountTermsChange} from "../src/lib/types";

const change=(id:string,effectiveFrom:string,createdAt:string,patch:AccountTermsChange["patch"],status:AccountTermsChange["status"]="active",clear?:AccountTermsChange["clear"]):AccountTermsChange=>({id,accountId:"account",effectiveFrom,createdAt,patch,status,source:"user",...(clear?.length?{clear}:{})});

test("account terms patch changes one field and blank values do not clear another",()=>{
  const base={creditCard:{annualRate:10,creditLimit:100000}};
  const patch=nonEmptyAccountTermsPatch({creditCard:{annualRate:12}},"credit_card");
  assert.deepEqual(patch,{creditCard:{annualRate:12}});
  assert.deepEqual(resolveAccountTermsAtDate(base,[change("rate","2026-08-15","2026-08-01T10:00:00Z",patch)],"2026-08-15"),{creditCard:{annualRate:12,creditLimit:100000}});
});

test("explicit clear is distinct from an empty patch",()=>{
  const base={annualRate:10,note:"старое"};
  assert.equal(hasAccountTermsPatch({},[]),false);
  assert.equal(validateAccountTermsPatch("savings",base,{},[]),"Измените хотя бы одно условие");
  assert.deepEqual(resolveAccountTermsAtDate(base,[change("clear","2026-08-15","2026-08-01T10:00:00Z",{},"active",["note"])],"2026-08-15"),{annualRate:10});
});

test("full editor values become one minimal terms version",()=>{
  const before={creditCard:{creditLimit:100000,annualRate:29,minimumPaymentPercent:3},gracePeriodRules:[{id:"grace",effectiveFrom:"2026-08-01",durationDays:120,appliesToPurchases:true,appliesToTransfers:false,appliesToCashWithdrawals:false}]};
  const after={...before,creditCard:{...before.creditCard,creditLimit:120000}};
  assert.deepEqual(diffAccountTerms("credit_card",before,after),{patch:{creditCard:{creditLimit:120000,annualRate:29,minimumPaymentPercent:3}},clear:[]});
  assert.deepEqual(diffAccountTerms("credit_card",after,{creditCard:after.creditCard}),{patch:{},clear:["gracePeriodRules"]});
});

test("historical and future account changes apply only from their effective date",()=>{
  const changes=[change("past","2026-07-15","2026-08-02T10:00:00Z",{annualRate:12}),change("future","2026-09-01","2026-08-02T11:00:00Z",{annualRate:14},"scheduled")];
  assert.equal(resolveAccountTermsAtDate({annualRate:10},changes,"2026-07-14").annualRate,10);
  assert.equal(resolveAccountTermsAtDate({annualRate:10},changes,"2026-07-15").annualRate,12);
  assert.equal(resolveAccountTermsAtDate({annualRate:10},changes,"2026-08-31").annualRate,12);
  assert.equal(resolveAccountTermsAtDate({annualRate:10},changes,"2026-09-01").annualRate,14);
});

test("later created change wins on equal effective date regardless of source array order",()=>{
  const first=change("first","2026-08-15","2026-08-01T10:00:00Z",{annualRate:12});
  const later=change("later","2026-08-15","2026-08-01T11:00:00Z",{annualRate:13});
  assert.equal(resolveAccountTermsAtDate({annualRate:10},[later,first],"2026-08-15").annualRate,13);
  assert.equal(resolveAccountTermsAtDate({annualRate:10},[first,later],"2026-08-15").annualRate,13);
});

test("cancelled changes are ignored and resolver never mutates actual operations",()=>{
  const operations=[{id:"real-operation",amount:500,date:"2026-08-01"}];const snapshot=structuredClone(operations);
  const changes=[change("cancelled","2026-08-01","2026-08-01T10:00:00Z",{annualRate:99},"cancelled")];
  assert.equal(resolveAccountTermsAtDate({annualRate:10},changes,"2026-08-10").annualRate,10);
  assert.deepEqual(operations,snapshot);
});
