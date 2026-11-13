import assert from "node:assert/strict";
import test from "node:test";
import {isEffectiveOperation,isPlannedOperation} from "../src/lib/money";
import type {Transaction} from "../src/lib/types";

const operation=(date:string):Transaction=>({id:`operation-${date}`,type:"expense",amount:15000,baseAmount:15000,accountId:"cash",date,recordStatus:"active"});

test("confirmed future operation stays planned until its local calendar date",()=>{
  const future=operation("2026-09-01"),today=operation("2026-08-28"),past=operation("2026-08-27");
  assert.equal(isEffectiveOperation(future,"2026-08-28"),false);
  assert.equal(isPlannedOperation(future,"2026-08-28"),true);
  assert.equal(isEffectiveOperation(today,"2026-08-28"),true);
  assert.equal(isPlannedOperation(today,"2026-08-28"),false);
  assert.equal(isEffectiveOperation(past,"2026-08-28"),true);
});

test("inactive records are neither facts nor plans",()=>{
  const cancelled={...operation("2026-09-01"),recordStatus:"cancelled" as const};
  assert.equal(isEffectiveOperation(cancelled,"2026-09-02"),false);
  assert.equal(isPlannedOperation(cancelled,"2026-08-28"),false);
});
