import test from "node:test";
import assert from "node:assert/strict";
import { CategoryMatcher, CATEGORY_ICON_CONFIDENCE_THRESHOLD, NEUTRAL_CATEGORY_ICON } from "../src/services/categoryMatcher";
import type { Category } from "../src/lib/types";

const categories:Category[]=[
  {id:"food",name:"Еда",type:"expense",icon:"🛒"},
  {id:"health",name:"Здоровье",type:"expense",icon:"🩺"},
  {id:"salary",name:"Зарплата",type:"income",icon:"💼"},
  {id:"gift-expense",name:"Подарки",type:"expense",icon:"🎁"},
];

test("semantic food synonyms and supermarket brands resolve to one concept",()=>{
  const matcher=new CategoryMatcher(categories);
  for(const name of ["Продукты","Супермаркеты","Пятёрочка","Магнит","Лента","Перекрёсток"]){
    const result=matcher.match({name,type:"expense"});
    assert.equal(result.match?.id,"food",name);
    assert.equal(result.shouldMerge,true,name);
    assert.equal(result.icon.icon,"🛒",name);
  }
});

test("icon selection distinguishes restaurant, cafe, taxi, fuel and internet",()=>{
  const matcher=new CategoryMatcher([]);
  const examples:[[string,"income"|"expense",string],...Array<[string,"income"|"expense",string]>]=[
    ["Рестораны","expense","🍽️"],["Кафе","expense","☕"],["Такси","expense","🚕"],["Бензин","expense","⛽"],["Интернет","expense","🌐"],["Криптовалюта","expense","₿"],
  ];
  for(const [name,type,icon] of examples)assert.equal(matcher.suggestIcon({name,type}).icon,icon,name);
});

test("related health concepts can merge while keeping the existing category icon",()=>{
  const result=new CategoryMatcher(categories).match({name:"Аптеки",type:"expense"});
  assert.equal(result.match?.id,"health");
  assert.equal(result.shouldMerge,true);
  assert.equal(result.icon.icon,"💊");
  assert.equal(result.match?.icon,"🩺");
});

test("type is a hard boundary for category matching",()=>{
  const result=new CategoryMatcher(categories).match({name:"Подарки",type:"income"});
  assert.notEqual(result.match?.id,"gift-expense");
  assert.equal(result.icon.icon,"🎁");
});

test("related but financially distinct income concepts are not merged automatically",()=>{
  const result=new CategoryMatcher(categories).match({name:"Подработка",type:"income"});
  assert.equal(result.match?.id,"salary");
  assert.equal(result.shouldMerge,false);
  assert.equal(result.icon.icon,"💻");
});

test("unknown meaning uses a neutral icon and requires review",()=>{
  const result=new CategoryMatcher(categories).match({name:"XYZ 4815",type:"expense"});
  assert.equal(result.shouldMerge,false);
  assert.equal(result.icon.icon,NEUTRAL_CATEGORY_ICON);
  assert.ok(result.icon.confidence<CATEGORY_ICON_CONFIDENCE_THRESHOLD);
});

test("personal dictionary overrides generic semantics and explains the choice",()=>{
  const result=new CategoryMatcher(categories,{learning:[{id:"learned:темки",sourceText:"Темки",normalizedSource:"темки",type:"expense",targetCategoryId:"gift-expense",icon:"🎁",uses:2,sources:["manual"],updatedAt:"2026-08-02T12:00:00.000Z"}]}).match({name:"Темки",type:"expense"});
  assert.equal(result.match?.id,"gift-expense");
  assert.equal(result.icon.icon,"🎁");
  assert.equal(result.matchConfidence,1);
  assert.equal(result.learned,true);
  assert.equal(result.explanation.method,"personal_dictionary");
});
