import test from "node:test";
import assert from "node:assert/strict";
import { accrueByDay, rateOn } from "../src/lib/productMath";
import { resolveProductTermsAtDate, hasProductTermsPatch, nonEmptyProductTermsPatch } from "../src/lib/productTerms";
import { creditAccountBalancePresentation, canonicalAccountType } from "../src/lib/accountTypes";
import type { FinancialProduct } from "../src/lib/types";

const product: FinancialProduct = { id:"deposit-1", type:"deposit", name:"Вклад", principal:100000, currency:"RUB", annualRate:10, interestFrequency:"monthly", capitalization:"simple", startDate:"2026-01-01", accountId:"account-1" };
const change = (id:string, effectiveFrom:string, createdAt:string, patch:NonNullable<FinancialProduct["termsChanges"]>[number]["patch"]) => ({ id, productId:product.id, effectiveFrom, createdAt, patch, source:"user" as const });

test("product terms: patch changes one field without clearing the rest", () => {
  const resolved=resolveProductTermsAtDate(product,[change("rate","2026-02-01","2026-02-02T10:00:00Z",{annualRate:14})],"2026-02-03");
  assert.equal(resolved.annualRate,14); assert.equal(resolved.name,"Вклад"); assert.equal(resolved.accountId,"account-1");
});
test("product terms: future change does not act early and acts on its date", () => {
  const changes=[change("future","2026-09-01","2026-08-01T10:00:00Z",{annualRate:14})];
  assert.equal(resolveProductTermsAtDate(product,changes,"2026-08-31").annualRate,10);
  assert.equal(resolveProductTermsAtDate(product,changes,"2026-09-01").annualRate,14);
});
test("product terms: later created change wins on equal effective date", () => {
  const changes=[change("first","2026-02-01","2026-02-01T10:00:00Z",{annualRate:12}),change("later","2026-02-01","2026-02-02T10:00:00Z",{annualRate:14})];
  assert.equal(resolveProductTermsAtDate(product,changes,"2026-02-01").annualRate,14);
});
test("product terms: historical rate splits interest periods without changing events", () => {
  const changed={...product,termsChanges:[change("history","2026-02-01","2026-03-01T10:00:00Z",{annualRate:20})],events:[{id:"event",type:"deposit_contribution" as const,amount:1000,principalAmount:1000,interestAmount:0,date:"2026-01-20"}]};
  assert.equal(rateOn(changed,"2026-01-31"),10); assert.equal(rateOn(changed,"2026-02-01"),20);
  assert.ok(accrueByDay(changed,"2026-03-01").interest > 350); assert.equal(changed.events?.[0].amount,1000);
});
test("product terms: empty patch is rejected and loans cannot receive capitalization", () => {
  assert.equal(hasProductTermsPatch({}),false);
  assert.deepEqual(nonEmptyProductTermsPatch({capitalization:"capitalized",annualRate:12},"loan"),{annualRate:12});
});
test("account type: debit to credit retains account identity and shows debt semantics", () => {
  const account={id:"same-id",type:"debit_card" as const}; const edited={...account,type:"credit_card" as const};
  assert.equal(edited.id,account.id); assert.equal(canonicalAccountType(edited.type),"credit_card");
  assert.deepEqual(creditAccountBalancePresentation(-500),{amount:500,kind:"debt",label:"Задолженность"});
});
