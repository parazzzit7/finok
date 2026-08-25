import test from "node:test";
import assert from "node:assert/strict";
import type { Category, Transaction } from "../src/lib/types";
import { availableCategoryParents, groupTransactionsByAnalyticsCategory, isValidCategoryParent, normalizeCategoryHierarchy } from "../src/lib/categoryHierarchy";

const categories:Category[]=[
  {id:"food",name:"Питание",type:"expense",icon:"🍽️"},
  {id:"groceries",name:"Продукты",type:"expense",icon:"🥑",parentId:"food",showSeparatelyInAnalytics:true},
  {id:"delivery",name:"Доставка",type:"expense",icon:"🛵",parentId:"food",showSeparatelyInAnalytics:false},
  {id:"lunch",name:"Обед",type:"expense",icon:"🍜",parentId:"food",showSeparatelyInAnalytics:false},
  {id:"salary",name:"Зарплата",type:"income",icon:"💼"}
];
const expense=(id:string,categoryId:string,amount:number):Transaction=>({id,type:"expense",amount,baseAmount:amount,accountId:"card",categoryId,date:"2026-08-25"});

test("analytics folds hidden children once and preserves separately visible children",()=>{
  const grouped=groupTransactionsByAnalyticsCategory(categories,[expense("direct","food",1000),expense("grocery","groceries",5000),expense("delivery","delivery",1200),expense("lunch","lunch",800)],"expense",transaction=>transaction.baseAmount??transaction.amount);
  assert.deepEqual(grouped.map(item=>[item.category.id,item.value]),[["groceries",5000],["food",3000]]);
  assert.deepEqual(grouped.find(item=>item.category.id==="food")?.breakdown.map(item=>[item.category.id,item.value]),[["delivery",1200],["food",1000],["lunch",800]]);
  assert.equal(grouped.reduce((sum,item)=>sum+item.value,0),8000);
});

test("reparenting changes only the analytical destination",()=>{
  const house:Category={id:"house",name:"Дом",type:"expense",icon:"🏠"};
  const next=categories.map(item=>item.id==="groceries"?{...item,parentId:"house",showSeparatelyInAnalytics:false}:item).concat(house);
  const grouped=groupTransactionsByAnalyticsCategory(next,[expense("grocery","groceries",5000)],"expense",transaction=>transaction.amount);
  assert.deepEqual(grouped.map(item=>[item.category.id,item.value]),[["house",5000]]);
  assert.equal(grouped[0].transactions[0].categoryId,"groceries");
});

test("parent validation rejects self, descendants and different category types",()=>{
  assert.equal(isValidCategoryParent(categories,"food","groceries"),false);
  assert.equal(isValidCategoryParent(categories,"groceries","salary"),false);
  assert.equal(availableCategoryParents(categories,{id:"food",type:"expense"}).some(item=>item.id==="groceries"),false);
});

test("legacy invalid hierarchy is repaired without changing category IDs",()=>{
  const broken:Category[]=[{id:"a",name:"A",type:"expense",icon:"a",parentId:"b"},{id:"b",name:"B",type:"expense",icon:"b",parentId:"a"},{id:"income",name:"Income",type:"income",icon:"i",parentId:"a"}];
  const normalized=normalizeCategoryHierarchy(broken);
  assert.deepEqual(normalized.map(item=>item.id),["a","b","income"]);
  assert.ok(normalized.every(item=>!item.parentId));
  assert.ok(normalized.every(item=>item.showSeparatelyInAnalytics===true));
});
