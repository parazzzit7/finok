import test from "node:test";
import assert from "node:assert/strict";
import { createDashboardSection, defaultDashboardSections, deleteDashboardSection, moveDashboardSection, normalizeDashboardSections } from "../src/lib/dashboardSections";

test("overview starts with only the protected Main section",()=>{
  const sections=defaultDashboardSections();
  assert.deepEqual(sections.map(item=>item.name),["Основное"]);
  assert.equal(sections[0].system,true);
});

test("custom overview sections can use templates and be reordered",()=>{
  const main=defaultDashboardSections();
  const investments=createDashboardSection(main,"Мои инвестиции","investments","custom-investments");
  const budget=createDashboardSection(investments,"Бюджет семьи","budget","custom-budget");
  assert.ok(investments[1].widgets.includes("investments"));
  const moved=moveDashboardSection(budget,budget[2].id,-1);
  assert.equal(moved[1].name,"Бюджет семьи");
  assert.deepEqual(moved.map(item=>item.order),[0,1,2]);
});

test("system overview cannot be deleted but custom sections can",()=>{
  const sections=createDashboardSection(defaultDashboardSections(),"Активы","assets","custom-assets");
  assert.equal(deleteDashboardSection(sections,"main").length,2);
  assert.equal(deleteDashboardSection(sections,sections[1].id).length,1);
});

test("legacy preset pages are removed during normalization",()=>{
  const normalized=normalizeDashboardSections([
    {id:"main",name:"Основное",widgets:[],order:0,system:true},
    {id:"investments",name:"Инвестиции",widgets:[],order:1,system:true},
    {id:"budget",name:"Бюджет",widgets:[],order:2,system:true},
    {id:"all",name:"Все",widgets:[],order:3,system:true}
  ]);
  assert.deepEqual(normalized.map(item=>item.id),["main"]);
});
