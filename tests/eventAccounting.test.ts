import test from "node:test";
import assert from "node:assert/strict";
import { applyEventAccounting } from "../src/lib/money";
import { UserFinancialEvent, Transaction } from "../src/lib/types";

const event:UserFinancialEvent={id:"trip",name:"Поездка",categoryId:"events",date:"2026-07-01",status:"active",createdAt:"2026-06-01T00:00:00Z"};
const operations:Transaction[]=[
  {id:"income",type:"income",amount:1000,accountId:"card",eventId:event.id,date:"2026-07-01"},
  {id:"expense",type:"expense",amount:700,accountId:"cash",eventId:event.id,date:"2026-07-02"},
  {id:"other",type:"expense",amount:50,accountId:"card",date:"2026-07-03"}
];

test("event accounting by operations keeps every linked operation",()=>{const result=applyEventAccounting(operations,[event],"by_operations");assert.equal(result.length,3);assert.equal(result.filter(item=>item.eventId===event.id).length,2)});
test("event accounting as event replaces children with one net result",()=>{const result=applyEventAccounting(operations,[event],"as_event");const summary=result.find(item=>item.isEventSummary);assert.equal(result.length,2);assert.equal(summary?.type,"income");assert.equal(summary?.amount,300);assert.ok(!result.some(item=>item.id==="income"||item.id==="expense"))});
test("negative event result is represented only as an expense",()=>{const result=applyEventAccounting([{...operations[0],amount:100},{...operations[1],amount:700}],[event],"as_event");assert.equal(result.length,1);assert.equal(result[0].type,"expense");assert.equal(result[0].amount,600)});
test("archived events keep their financial history",()=>{const result=applyEventAccounting(operations,[{...event,status:"archived"}],"as_event");assert.equal(result.find(item=>item.isEventSummary)?.amount,300)});
test("deleted or missing events leave operations independently accounted",()=>{const result=applyEventAccounting(operations,[],"as_event");assert.equal(result.length,3);assert.ok(!result.some(item=>item.isEventSummary))});
test("event summary exposes all linked accounts to account filters",()=>{const summary=applyEventAccounting(operations,[event],"as_event").find(item=>item.isEventSummary);assert.deepEqual(summary?.relatedAccountIds?.sort(),["card","cash"])});
test("event summary uses its own analytics category",()=>{const summary=applyEventAccounting(operations,[event],"as_event").find(item=>item.isEventSummary);assert.equal(summary?.categoryId,"events")});
test("zero event result is excluded from analytics",()=>{const result=applyEventAccounting([{...operations[0],amount:700},operations[1]],[event],"as_event");assert.equal(result.length,0)});
