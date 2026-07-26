import test from "node:test";
import assert from "node:assert/strict";
import { clearUserData } from "../src/lib/dataCleanup";
import { seedState } from "../src/lib/seed";

test("selective user data cleanup keeps unrelated data",()=>{const state={...seedState,chatMessages:[{id:"m",role:"user" as const,author:"user" as const,text:"тест",createdAt:"2026-01-01"}],portfolio:[],products:[]};const next=clearUserData(state,["chat"]);assert.equal(next.chatMessages?.length,0);assert.equal(next.accounts.length,state.accounts.length);assert.equal(next.transactions.length,state.transactions.length)});
test("clearing accounts also removes account-dependent entities",()=>{const next=clearUserData(seedState,["accounts"]);assert.equal(next.accounts.length,0);assert.equal(next.transactions.length,0);assert.equal(next.products.length,0);assert.equal(next.portfolio.length,0);assert.equal(next.forecasts.length,0);assert.equal(next.goals.length,0)});
test("clearing categories removes references without deleting operations",()=>{const next=clearUserData(seedState,["categories"]);assert.equal(next.categories.length,0);assert.equal(next.transactions.length,seedState.transactions.length);assert.ok(next.transactions.every(item=>!item.categoryId));assert.equal(next.budgets.length,0)});
