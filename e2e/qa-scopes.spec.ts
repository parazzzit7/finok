import {expect,test,type Page} from "@playwright/test";
import {seedState} from "../src/lib/seed";
import type {FinanceState} from "../src/lib/types";
import {installFinokDeviceState,readFinokDeviceState} from "./finokDeviceState";
import {POST as receiptPost} from "../src/app/api/ai/receipt/route";

const fixture=():FinanceState=>({...seedState,dataMode:"user",onboardingCompleted:true,accounts:[{id:"card",name:"Основная карта",type:"debit",currency:"RUB",initialBalance:10000,icon:"💳"}],transactions:[],forecasts:[],products:[],portfolio:[],chatMessages:[],chatDefaults:{currency:"RUB",mode:"local"}});
async function assistant(page:Page){await page.getByRole("button",{name:"Настройки",exact:true}).click();await page.locator(".settings-section-list").getByRole("button",{name:/^Помощник/}).click()}
async function send(page:Page,text:string){await page.getByRole("textbox",{name:"Опишите операцию…"}).fill(text);await page.getByRole("button",{name:"Отправить",exact:true}).click()}
test.beforeEach(async({},info)=>test.skip(info.project.name!=="iphone-393","Canonical isolated QA scopes"));

test("chat amount correction preserves intent and commits only the corrected amount",async({page})=>{
 await installFinokDeviceState(page,fixture());await assistant(page);
 await send(page,"вчера потратил 850 рублей на продукты с Основной карты");
 await send(page,"ой, не 850, а 950");
 await expect(page.locator(".chat-message.system").last()).toContainText("950");
 expect((await readFinokDeviceState(page))!.transactions).toHaveLength(0);
 await send(page,"подтверждаю");
 await expect.poll(async()=>(await readFinokDeviceState(page))!.transactions.length).toBe(1);
 const tx=(await readFinokDeviceState(page))!.transactions[0];expect(tx.amount).toBe(950);expect(tx.accountId).toBe("card");expect(tx.type).toBe("expense");
});

test("chat batch previews two independent operations before explicit confirmation",async({page})=>{
 await installFinokDeviceState(page,fixture());await assistant(page);
 await send(page,"вчера 500 рублей на продукты и 1200 на такси с Основной карты");
 const batch=page.locator(".chat-batch");await expect(batch).toBeVisible();await expect(batch).toContainText("500");await expect(batch).toContainText(/1\s?200/);
 expect((await readFinokDeviceState(page))!.transactions).toHaveLength(0);
 await batch.getByRole("button",{name:"Создать фактические операции",exact:true}).click();
 await expect.poll(async()=>(await readFinokDeviceState(page))!.transactions.length).toBe(2);
 const tx=(await readFinokDeviceState(page))!.transactions;expect(tx.map(t=>t.amount).sort((a,b)=>a-b)).toEqual([500,1200]);expect(tx.every(t=>t.accountId==="card"&&t.type==="expense")).toBe(true);expect(tx[0].date).toBe(tx[1].date);
});

test("forecast confirmation keeps future projection unchanged and current balance untouched",async({page})=>{
 const date=await page.evaluate(()=>{const d=new Date();d.setDate(d.getDate()+2);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`});
 await installFinokDeviceState(page,{...fixture(),forecasts:[{id:"future",type:"expense",repeat:"once",amount:1200,accountId:"card",categoryId:"food",startDate:date,comment:"Изолированный прогноз"}]});
 await page.getByRole("button",{name:"План",exact:true}).click();await page.locator(".plan-tabs").getByRole("button",{name:"Прогноз",exact:true}).click();
 const summary=page.locator(".summary-grid");await expect(summary.locator(".primary-card strong")).toContainText(/8\s?800/);await expect(summary.locator("strong.expense")).toContainText(/1\s?200/);
 await page.locator(".forecast-events-panel").getByRole("button",{name:/Подтвердить/}).click();
 await expect.poll(async()=>(await readFinokDeviceState(page))!.transactions.length).toBe(1);
 await expect(summary.locator(".primary-card strong")).toContainText(/8\s?800/);await expect(summary.locator("strong.expense")).toContainText(/1\s?200/);
 await page.getByRole("button",{name:"Деньги",exact:true}).click();await expect(page.locator('[data-account-id="card"] .compact-account-balance')).toContainText(/10\s?000/);
 const state=(await readFinokDeviceState(page))!;expect(state.transactions[0].date).toBe(date);expect(state.forecasts[0].occurrenceActions![0].transactionId).toBe(state.transactions[0].id);
});

test("receipt rejects forged image bytes through the real local route without saving data",async({page})=>{
 await installFinokDeviceState(page,fixture());let status=0;
 // Invoke the real server handler with a synthetic key only inside this test.
 // Invalid bytes return before any model call. No external receipt is uploaded.
 await page.route("**/api/ai/receipt",async route=>{
  const previous=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY="isolated-invalid-image-fixture";
  try{const request=route.request();const response=await receiptPost(new Request("http://localhost/api/ai/receipt",{method:"POST",headers:request.headers(),body:request.postDataBuffer()!}));status=response.status;await route.fulfill({status,contentType:"application/json",body:await response.text()})}
  finally{if(previous===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=previous}
 });
 await page.getByRole("button",{name:"Операции",exact:true}).click();await page.locator(".quick-add-accessory").click();
 await page.locator('.operation-sheet input[type="file"]').setInputFiles({name:"synthetic.png",mimeType:"image/png",buffer:Buffer.from("this is deliberately not an image")});
 await expect(page.locator(".operation-inline-error")).toContainText("Файл не похож на поддерживаемое изображение чека");expect(status).toBe(400);expect((await readFinokDeviceState(page))!.transactions).toHaveLength(0);
});
