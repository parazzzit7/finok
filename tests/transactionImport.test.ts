import test from "node:test";
import assert from "node:assert/strict";
import { applyTransactionImport, parseDelimited, prepareTransactionImport, suggestImportMapping } from "../src/lib/transactionImport";
import { seedState } from "../src/lib/seed";

const csv=`Дата;Сумма;Счёт;Категория;Тип;Валюта;Комментарий
23.07.2026;-1 250,50;Карта банка;Продукты;Расход;RUB;Магазин
2026-07-24;5000;Новый кошелёк;;;USD;
плохая дата;;Карта банка;;;;`;
test("CSV columns are detected and values are normalized",()=>{const parsed=parseDelimited(csv);const mapping=suggestImportMapping(parsed.headers);assert.equal(mapping.date,"Дата");const plan=prepareTransactionImport(parsed.rows,mapping,{accounts:[],categories:[],transactions:[]},"create");assert.equal(plan.transactions.length,2);assert.equal(plan.transactions[0].amount,1250.5);assert.equal(plan.transactions[0].date,"2026-07-23");assert.equal(plan.accounts.length,2);assert.equal(plan.categories.length,1);assert.equal(plan.issues.length,1)});
test("partially filled rows import without optional category or title",()=>{const parsed=parseDelimited(csv);const plan=prepareTransactionImport(parsed.rows,suggestImportMapping(parsed.headers),{accounts:[],categories:[],transactions:[]},"empty");const partial=plan.transactions.find(item=>item.date==="2026-07-24");assert.ok(partial);assert.equal(partial?.categoryId,undefined);assert.equal(partial?.title,undefined)});
test("missing accounts are planned automatically and import applies atomically",()=>{const parsed=parseDelimited(csv);const plan=prepareTransactionImport(parsed.rows,suggestImportMapping(parsed.headers),{accounts:[],categories:[],transactions:[]},"create");const before={...seedState,accounts:[],categories:[],transactions:[]};const after=applyTransactionImport(before,plan);assert.equal(before.transactions.length,0);assert.equal(after.transactions.length,2);assert.equal(after.accounts.length,2)});
test("loading the same file twice produces duplicates instead of new rows",()=>{const parsed=parseDelimited(csv);const mapping=suggestImportMapping(parsed.headers);const first=prepareTransactionImport(parsed.rows,mapping,{accounts:[],categories:[],transactions:[]},"create");const second=prepareTransactionImport(parsed.rows,mapping,{accounts:first.accounts,categories:first.categories,transactions:first.transactions},"create");assert.equal(second.transactions.length,0);assert.equal(second.duplicates,2)});
