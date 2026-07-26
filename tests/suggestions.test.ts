import test from "node:test";
import assert from "node:assert/strict";
import { nameSuggestions } from "../src/lib/suggestions";

test("suggestions are deduplicated and prefix matches rank first",()=>{
  assert.deepEqual(nameSuggestions(["Кофе","Такси","кофе","Кофейня"],"коф"),["Кофе","Кофейня"]);
});

test("suggestions use only the user-scoped history supplied by caller",()=>{
  const currentUser=["Зарплата","Премия"];
  assert.deepEqual(nameSuggestions(currentUser,""),currentUser);
  assert.ok(!nameSuggestions(currentUser,"").includes("Чужая операция"));
});
