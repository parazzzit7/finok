import test from "node:test";
import assert from "node:assert/strict";
import {getCombinedAccountHistory} from "../src/lib/accountHistory";
import type {Account,AuditEvent} from "../src/lib/types";

test("account history combines metadata and terms without mutating either source",()=>{
  const account:Account={id:"card",name:"Кредитка",type:"credit_card",baseKind:"credit_card",currency:"RUB",initialBalance:0,icon:"💳",termsChanges:[{id:"terms-1",accountId:"card",effectiveFrom:"2026-08-28",createdAt:"2026-08-28T08:00:00.000Z",updatedAt:"2026-08-30T09:00:00.000Z",patch:{creditCard:{creditLimit:20_000}},source:"user",status:"active"}]};
  const events:AuditEvent[]=[{id:"account-1",entityType:"account",entityId:"card",action:"update",createdAt:"2026-08-29T10:00:00.000Z"},{id:"other",entityType:"account",entityId:"cash",action:"update",createdAt:"2026-08-31T10:00:00.000Z"}];
  const before=JSON.stringify({account,events});

  const combined=getCombinedAccountHistory(account,events);

  assert.equal(combined.length,2);
  assert.deepEqual(combined.map(item=>item.kind),["terms","account"]);
  assert.deepEqual(combined.map(item=>item.id),["terms:terms-1","account:account-1"]);
  assert.equal(JSON.stringify({account,events}),before);
});
