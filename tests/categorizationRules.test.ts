import assert from "node:assert/strict";
import test from "node:test";
import {applyCategorizationRuleToNewTransaction,applyCategorizationRuleToTransactions,findCategorizationRuleConflicts,resolveCategorizationRule,ruleHistoryMatches,ruleMatches,sortCategorizationRules} from "../src/lib/categorizationRules";
import type {CategorizationRule,Transaction} from "../src/lib/types";

const base:CategorizationRule={id:"base",name:"Яндекс → Другое",priority:10,enabled:true,categoryId:"other",text:"Яндекс"};
const tx=(id:string,title:string,amount=1500,categoryId?:string,accountId="card")=>({id,title,amount,accountId,type:"expense",date:"2026-09-02",baseAmount:amount,categoryId} as Transaction);

test("normalizes banking spelling without broad fuzzy matching",()=>{
  assert.equal(ruleMatches({...base,text:"Перекрёсток"},tx("one","PEREKRESTOK №123")),true);
  assert.equal(ruleMatches({...base,text:"PEREKRESTOK"},tx("two","Перекрёсток")),true);
  assert.equal(ruleMatches({...base,text:"Перекрёсток"},tx("three","Супермаркет")),false);
});
test("specificity wins before legacy priority and respects account restrictions",()=>{
  const specific:CategorizationRule={...base,id:"specific",name:"Лавка → Продукты",priority:100,categoryId:"food",text:"Яндекс Лавка",transactionType:"expense"};
  const accountSpecific:CategorizationRule={...base,id:"account",priority:100,categoryId:"taxi",accountId:"card"};
  assert.equal(sortCategorizationRules([base,specific])[0].id,"specific");
  assert.equal(resolveCategorizationRule([base,accountSpecific],tx("one","Яндекс Go")).rule?.id,"account");
});
test("any and all text conditions use the same matcher as preview",()=>{
  const any:CategorizationRule={...base,id:"any",text:"Перекрёсток",textConditions:[{text:"Пятёрочка"}],matchMode:"any",categoryId:"food"};
  assert.equal(ruleMatches(any,tx("one","Пятёрочка")),true);
  assert.equal(ruleMatches(any,tx("two","Перекрёсток")),true);
  const all:CategorizationRule={...base,id:"all",text:"Яндекс Go",minAmount:undefined,maxAmount:1999};
  assert.equal(ruleMatches(all,tx("three","Яндекс Go",2100)),false);
});
test("disabled rules do not participate and equal conflicts are deterministic",()=>{
  const disabled:CategorizationRule={...base,id:"off",enabled:false,categoryId:"food"};
  assert.equal(resolveCategorizationRule([disabled],tx("one","Яндекс")).rule,undefined);
  const conflicting:CategorizationRule={...base,id:"other",categoryId:"food"};
  const resolved=resolveCategorizationRule([base,conflicting],tx("two","Яндекс"));
  assert.equal(resolved.rule?.id,"base");
  assert.deepEqual(resolved.conflicts.map(rule=>rule.id),["other"]);
  assert.deepEqual([...findCategorizationRuleConflicts([base,conflicting],[tx("two","Яндекс")],[])].sort(),["base","other"]);
});
test("manual categories and safe historical mode are never overwritten",()=>{
  const rule:CategorizationRule={...base,categoryId:"food",text:"Перекрёсток"};
  const transactions=[tx("empty","Перекрёсток"),tx("manual","Перекрёсток",1500,"cafe"),tx("other","Такси")];
  assert.equal(applyCategorizationRuleToNewTransaction({...tx("manual","Перекрёсток",1500,"cafe")},[rule]).categoryId,"cafe");
  assert.equal(ruleHistoryMatches(rule,transactions,[],"all").length,2);
  assert.equal(ruleHistoryMatches(rule,transactions,[],"uncategorized").length,1);
  const safe=applyCategorizationRuleToTransactions(rule,transactions,[],"uncategorized");
  assert.equal(safe.affected,1);assert.equal(safe.transactions.find(item=>item.id==="manual")?.categoryId,"cafe");
  const all=applyCategorizationRuleToTransactions(rule,transactions,[],"all");
  assert.equal(all.affected,2);assert.equal(all.transactions.find(item=>item.id==="manual")?.categoryId,"food");
});
