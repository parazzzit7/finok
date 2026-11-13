import assert from "node:assert/strict";
import test from "node:test";
import {buildLedgerEntries,accountBalanceFromLedger} from "../src/lib/ledger";
import {generateFinancialEvents, unifiedFinancialEvents} from "../src/lib/financialEvents";
import {generateInAppNotifications} from "../src/lib/financialNotifications";
import {buildImportDiff} from "../src/lib/importDiff";
import {dedupeReviewItems, resolveReviewItems, reviewItemsFromImport, reviewSummary} from "../src/lib/reviewQueue";
import type {Account, FinancialEvent, ReviewItem, Transaction} from "../src/lib/types";
import type {SmartImportPreview} from "../src/types/import";

const loan:Account={id:"loan",name:"Кредит",type:"loan",baseKind:"loan",currency:"RUB",initialBalance:-12000,icon:"🏦",baseTerms:{loan:{principal:12000,termMonths:3,firstPaymentDate:"2026-08-12",plannedPaymentAmount:4000}},termsChanges:[{id:"rate",accountId:"loan",effectiveFrom:"2026-09-01",createdAt:"2026-08-01T10:00:00Z",patch:{annualRate:16},source:"user",status:"scheduled"}]};

test("financial events are deterministic and deduplicated",()=>{const first=generateFinancialEvents([loan],[],"2026-08-11",90),second=generateFinancialEvents([loan],[],"2026-08-11",90);assert.deepEqual(first,second);assert.equal(new Set(first.map(item=>item.deduplicationKey)).size,first.length);assert.ok(first.some(item=>item.sourceType==="credit_payment"));assert.ok(first.some(item=>item.sourceType==="rate_change"));});
test("actual linked payment completes event without mutating transaction",()=>{const paymentId="planned:loan:2026-08-12";const transactions:Transaction[]=[{id:"fact",type:"expense",amount:4000,accountId:"loan",date:"2026-08-12",plannedPaymentId:paymentId}];const before=structuredClone(transactions);const events=generateFinancialEvents([loan],transactions,"2026-08-12",30);assert.ok(events.some(item=>item.date==="2026-08-12"&&item.status==="completed"));assert.deepEqual(transactions,before)});
test("manual and generated events share one feed",()=>{const generated:FinancialEvent[]=[{id:"g",sourceType:"rate_change",sourceId:"loan",date:"2026-09-01",title:"Ставка",status:"upcoming",deduplicationKey:"same",generated:true}];const result=unifiedFinancialEvents(generated,[{id:"trip",name:"Поездка",date:"2026-08-20",status:"active",createdAt:"2026-08-01T00:00:00Z"}],"2026-08-11");assert.equal(result.length,2);assert.equal(result[0].sourceType,"manual")});
test("in-app notifications do not duplicate",()=>{const events=generateFinancialEvents([loan],[],"2026-08-11",30);const first=generateInAppNotifications(events,"2026-08-11",{enabled:true,daysBefore:[1],onDueDate:true,onOverdue:true,onRateChange:true,onGraceEnd:true,onLimitThreshold:true,onInsufficientFunds:true});assert.equal(new Set(first.map(item=>item.deduplicationKey)).size,first.length);assert.ok(first.some(item=>item.eventId.includes("2026-08-12")))});

const preview={batchId:"b",fileName:"x.csv",fileHash:"h",format:"csv",headers:[],mapping:{},candidates:[{id:"dup",kind:"transaction",rowIndex:2,status:"duplicate",issues:[],confidence:1,entity:{id:"t",type:"expense",amount:1,accountId:"a",date:"2026-08-01"}}],questions:[{id:"q",rowIndexes:[2],field:"accountType",prompt:"Уточните тип",explanation:"Низкая уверенность",group:"accounts",issueClass:"ambiguous",confidence:"low",reason:"Недостаточно данных",impact:"Группировка",context:{rowIndex:2,rawValues:{},transformedValues:{},neighborRows:[]},options:[{value:"asset",label:"Дебетовый",valid:true}],allowManual:true,allowSkip:true,allowDefer:true}],corrections:[],errors:[],sourceRows:1,readyRows:0,skippedRows:0,issueSummary:{autoFixed:0,suggested:0,ambiguous:1,critical:0},canCommit:false} satisfies SmartImportPreview;
test("review queue deduplicates and supports bulk resolution",()=>{const items=reviewItemsFromImport(preview,"2026-08-11T00:00:00Z"),duplicated=dedupeReviewItems([...items,...items]);assert.equal(duplicated.length,2);assert.equal(reviewSummary(duplicated).total,2);const resolved=resolveReviewItems(duplicated,duplicated.map(item=>item.id),"Проверено");assert.ok(resolved.every(item=>item.status==="resolved"));});
test("import diff never treats a missing source row as deletion",()=>{assert.deepEqual(buildImportDiff(preview),{newOperations:0,duplicates:1,changedSnapshots:0,newAccounts:0,missingReferences:0,adjustments:0,newCategories:0})});

// ReviewQueue's former Plan UI was unmounted in 5a4a992. Exercise the same
// domain operation used by useFinance.resolveReviewQueue, without inventing UI.
test("review resolution preserves ledger balances and generated events and is idempotent",()=>{
  const review:ReviewItem={id:"review-loan",type:"account_type",severity:"warning",title:"Уточните тип",description:"Synthetic review fixture",status:"pending",createdAt:"2026-08-11T00:00:00Z"};
  const transactions:Transaction[]=[{id:"payment",type:"expense",amount:4000,accountId:"loan",date:"2026-08-12",plannedPaymentId:"planned:loan:2026-08-12"}];
  const state={accounts:[loan],transactions,portfolio:[],products:[],reviewItems:[review]};const original=structuredClone(state);
  const ledger=buildLedgerEntries(state);const balances=Object.fromEntries(state.accounts.map(a=>[a.id,accountBalanceFromLedger(a.initialBalance,a.id,ledger)]));
  const events=generateFinancialEvents(state.accounts,state.transactions,"2026-08-12",90,balances);
  const resolved={...state,reviewItems:resolveReviewItems(state.reviewItems,[review.id],"Проверено","resolved","2026-08-12T10:00:00Z")};
  assert.equal(resolved.reviewItems[0].status,"resolved");assert.equal(resolved.reviewItems[0].resolution,"Проверено");assert.equal(reviewSummary(resolved.reviewItems).total,0);
  assert.deepEqual(state,original);assert.deepEqual(resolved.transactions,original.transactions);assert.deepEqual(buildLedgerEntries(resolved),ledger);
  assert.deepEqual(Object.fromEntries(resolved.accounts.map(a=>[a.id,accountBalanceFromLedger(a.initialBalance,a.id,buildLedgerEntries(resolved))])),balances);
  assert.deepEqual(generateFinancialEvents(resolved.accounts,resolved.transactions,"2026-08-12",90,balances),events);
  const repeated={...resolved,reviewItems:resolveReviewItems(resolved.reviewItems,[review.id],"Повторное применение","resolved","2026-08-13T10:00:00Z")};
  assert.deepEqual(repeated,resolved);assert.strictEqual(repeated.reviewItems[0],resolved.reviewItems[0]);assert.deepEqual(buildLedgerEntries(repeated),ledger);assert.deepEqual(generateFinancialEvents(repeated.accounts,repeated.transactions,"2026-08-12",90,balances),events);
});
