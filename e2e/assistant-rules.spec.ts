import {expect,test,type Page} from "@playwright/test";
import {seedState} from "../src/lib/seed";
import {installFinokDeviceState,readFinokDeviceState} from "./finokDeviceState";

async function openAssistant(page:Page){
  const settings=page.getByRole("button",{name:"Настройки",exact:true});
  for(let index=0;index<await settings.count();index++)if(await settings.nth(index).isVisible()){await settings.nth(index).click();break;}
  await page.locator(".settings-section-list").getByRole("button",{name:/^Помощник/}).click();
  await expect(page.getByRole("heading",{name:"Помощник",exact:true})).toBeVisible();
}

test("assistant rules preserve an unsent draft and create future-only categorization",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-390","Targeted mobile flow");
  const today=new Date().toISOString().slice(0,10);
  const state={...seedState,dataMode:"user" as const,onboardingCompleted:true,chatDefaults:{currency:"RUB",accountId:"card",mode:"local" as const},chatMessages:[],transactions:[{id:"old-perekrestok",type:"expense" as const,amount:800,baseAmount:800,accountId:"card",date:today,title:"PEREKRESTOK 0559"}],categorizationRules:[]};
  await installFinokDeviceState(page,state);
  await expect(page.getByRole("heading",{name:"Сегодня",exact:true})).toBeVisible();
  await openAssistant(page);
  const composer=page.locator(".chat-input input").first();
  await composer.fill("несохранённый текст");
  await page.getByRole("button",{name:"Правила помощника"}).click();
  await expect(page.getByRole("heading",{name:"Правила помощника",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Создать первое правило",exact:true}).click();
  await page.locator(".rule-editor input").first().fill("Перекрёсток");
  await page.locator(".rule-editor select").last().selectOption("food");
  await page.getByRole("button",{name:"Создать правило",exact:true}).click();
  await expect(page.getByRole("dialog",{name:"Применить правило к истории"})).toContainText("Найдено 1 подходящих прошлых операций");
  await page.getByRole("button",{name:"Не менять прошлые операции",exact:true}).click();
  await page.getByRole("button",{name:"Назад к помощнику"}).click();
  await expect(composer).toHaveValue("несохранённый текст");
  await composer.fill("Потратил 1500 в PEREKRESTOK");
  await page.getByRole("button",{name:"Отправить",exact:true}).click();
  await expect(page.locator(".chat-message.system").last()).toContainText("По правилу");
  await composer.fill("Категория Транспорт");
  await page.getByRole("button",{name:"Отправить",exact:true}).click();
  await expect(page.locator(".chat-message.system").last()).toContainText("Категория: Транспорт");
  await expect(page.locator(".chat-message.system").last()).not.toContainText("По правилу");
  await composer.fill("подтверждаю");
  await page.getByRole("button",{name:"Отправить",exact:true}).click();
  await expect(page.locator(".chat-message.system").last()).toContainText("Операция сохранена");
  await expect.poll(async()=>((await readFinokDeviceState(page))?.transactions.find(transaction=>transaction.id!=="old-perekrestok"&&transaction.amount===1500)?.categoryId)).toBe("transport");
});

test("transaction editor opens the shared assistant rule editor without losing the operation",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-390","Targeted mobile flow");
  const today=new Date().toISOString().slice(0,10);
  const state={...seedState,dataMode:"user" as const,onboardingCompleted:true,transactions:[{id:"editor-rule",type:"expense" as const,amount:1250,baseAmount:1250,accountId:"card",categoryId:"food",date:today,title:"PEREKRESTOK 0559 KRASNODAR RUS"}]};
  await installFinokDeviceState(page,state);
  await page.locator(".mobile-nav").getByRole("button",{name:"Операции",exact:true}).click();
  const transaction=page.locator(".transaction",{hasText:"PEREKRESTOK 0559 KRASNODAR RUS"});
  await transaction.click();
  const sheet=page.locator(".transaction-editor-sheet");
  const createRule=sheet.getByRole("button",{name:"Создать правило автокатегоризации",exact:true});
  await createRule.scrollIntoViewIfNeeded();
  await expect(createRule).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
  await createRule.click();
  await expect(page.getByRole("heading",{name:"Новое правило",exact:true})).toBeVisible();
  await expect(page.locator(".rule-editor input").first()).toHaveValue("PEREKRESTOK");
  await page.getByRole("button",{name:"К правилам помощника"}).click();
  await expect(page.getByRole("heading",{name:"Правила помощника",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Назад к помощнику"}).click();
  await expect(page.getByRole("heading",{name:"Помощник",exact:true})).toBeVisible();
  await page.locator(".assistant-screen .settings-back").click();
  await expect(page.getByRole("heading",{name:"Настройки",exact:true})).toBeVisible();
  await page.locator(".mobile-nav").getByRole("button",{name:"Операции",exact:true}).click();
  await expect(page.locator(".transaction",{hasText:"PEREKRESTOK 0559 KRASNODAR RUS"})).toBeVisible();
});

test("receipt without an OCR category uses a rule, then preserves a manual choice",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-390","Targeted mobile flow");
  const today=new Date().toISOString().slice(0,10);
  const state={...seedState,dataMode:"user" as const,onboardingCompleted:true,chatDefaults:{currency:"RUB",accountId:"card",mode:"local" as const},categorizationRules:[],transactions:[]};
  await installFinokDeviceState(page,state);
  await openAssistant(page);
  await page.getByRole("button",{name:"Правила помощника"}).click();
  await page.getByRole("button",{name:"Создать первое правило",exact:true}).click();
  await page.locator(".rule-editor input").first().fill("Перекрёсток");
  await page.locator(".rule-editor select").last().selectOption("food");
  await page.getByRole("button",{name:"Создать правило",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Правила помощника",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Назад к помощнику"}).click();
  await page.route("**/api/ai/receipt",route=>route.fulfill({contentType:"application/json",body:JSON.stringify({ok:true,receipt:{merchant:"Перекрёсток",operationDate:today,currency:"RUB",receiptTotal:1500,items:[{name:"Молоко",quantity:1,paidAmount:1500,categoryId:null,confidence:.99}]}})}));
  await page.getByRole("button",{name:"Прикрепить фото или файл"}).click();
  await page.getByRole("menuitem",{name:"Файл",exact:true}).click();
  await page.locator('input[type="file"]').nth(1).setInputFiles({name:"receipt.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9tQAAAABJRU5ErkJggg==","base64")});
  await page.getByRole("button",{name:"Отправить",exact:true}).click();
  const receipt=page.getByLabel("Черновик чека");
  await expect(receipt).toBeVisible();
  await expect(receipt.locator(".receipt-review-group-fields select")).toHaveValue("food");
  await expect(receipt).toContainText("По правилу");
  await receipt.locator(".receipt-review-group-fields select").selectOption("transport");
  await expect(receipt).not.toContainText("По правилу");
  await receipt.locator('input[type="number"]').fill("1500");
  await expect(receipt.locator(".receipt-review-group-fields select")).toHaveValue("transport");
  await receipt.getByRole("button",{name:"Добавить все",exact:true}).click();
  await expect(page.locator(".chat-message.system").last()).toContainText("Сохранено операций из чека: 1 из 1");
  await expect.poll(async()=>((await readFinokDeviceState(page))?.transactions.find(transaction=>transaction.receiptFingerprint)?.categoryId)).toBe("transport");
});

test("receipt duplicate warning survives OCR wording variation and a repeated source image",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-390","Targeted mobile flow");
  const today=new Date().toISOString().slice(0,10);
  const state={...seedState,dataMode:"user" as const,onboardingCompleted:true,chatDefaults:{currency:"RUB",accountId:"card",mode:"local" as const},categorizationRules:[],transactions:[]};
  const receipts=[
    {merchant:"Перекрёсток",operationDate:today,currency:"RUB",receiptTotal:9000,items:[{name:"Футболка черная",quantity:1,paidAmount:8000,categoryId:"food",confidence:.99},{name:"Пакет",quantity:1,paidAmount:500,categoryId:"food",confidence:.99},{name:"Носки",quantity:1,paidAmount:500,categoryId:"food",confidence:.99}]},
    {merchant:"PEREKRESTOK",operationDate:today,currency:"RUB",receiptTotal:9000,items:[{name:"Носки муж.",quantity:1,paidAmount:500,categoryId:"food",confidence:.99},{name:"ПАКЕТ П/Э",quantity:1,paidAmount:500,categoryId:"food",confidence:.99},{name:"Футболка мужская чёрная",quantity:1,paidAmount:8000,categoryId:"food",confidence:.99}]}
  ];
  let responseIndex=0;
  await installFinokDeviceState(page,state);
  await page.route("**/api/ai/receipt",route=>route.fulfill({contentType:"application/json",body:JSON.stringify({ok:true,receipt:receipts[Math.min(responseIndex++,receipts.length-1)]})}));
  await openAssistant(page);
  const original=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9tQAAAABJRU5ErkJggg==","base64");
  const attachAndSend=async(buffer:Buffer)=>{
    await page.getByRole("button",{name:"Прикрепить фото или файл"}).click();
    await page.getByRole("menuitem",{name:"Файл",exact:true}).click();
    await page.locator('input[type="file"]').nth(1).setInputFiles({name:"receipt.png",mimeType:"image/png",buffer});
    await page.getByRole("button",{name:"Отправить",exact:true}).click();
    const review=page.getByLabel("Черновик чека");
    await expect(review).toBeVisible();
    return review;
  };
  const first=await attachAndSend(original);
  await first.getByRole("button",{name:"Добавить все",exact:true}).click();
  await expect(page.locator(".chat-message.system").last()).toContainText("Сохранено операций из чека: 1 из 1");
  const exact=await attachAndSend(original);
  await expect(exact).toContainText("Похоже, этот чек уже был добавлен");
  await expect.poll(async()=>((await readFinokDeviceState(page))?.transactions.filter(transaction=>transaction.receiptFingerprint).length)).toBe(1);
  await exact.locator(".panel-title").getByRole("button",{name:"Отмена",exact:true}).click();
  const semantic=await attachAndSend(Buffer.concat([original,Buffer.from("different-source-bytes")]));
  await expect(semantic).toContainText("Похоже, этот чек уже был добавлен");
  await expect.poll(async()=>((await readFinokDeviceState(page))?.transactions.filter(transaction=>transaction.receiptFingerprint).length)).toBe(1);
});

test("assistant rule editor keeps one mobile scroll owner through extra conditions",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-390","Targeted mobile flow");
  const today=new Date().toISOString().slice(0,10);
  const state={...seedState,dataMode:"user" as const,onboardingCompleted:true,chatMessages:[],categorizationRules:[],transactions:[
    {id:"scroll-rule-1",type:"expense" as const,amount:1249,baseAmount:1249,accountId:"card",date:today,title:"Перекрёсток"},
    {id:"scroll-rule-2",type:"expense" as const,amount:830,baseAmount:830,accountId:"card",date:today,title:"PEREKRESTOK"},
    {id:"scroll-rule-3",type:"expense" as const,amount:2140,baseAmount:2140,accountId:"card",date:today,title:"Перекрёсток №123"}
  ]};
  await installFinokDeviceState(page,state);
  await openAssistant(page);
  await page.getByRole("button",{name:"Правила помощника"}).click();
  await page.getByRole("button",{name:"Создать первое правило",exact:true}).click();
  const screen=page.locator(".assistant-rules-screen");
  const input=page.locator(".rule-editor input").first();
  await input.focus();
  await expect(input).toBeVisible();
  await input.fill("Перекрёсток");
  await page.locator(".rule-editor select").last().selectOption("food");
  await expect(page.locator(".assistant-rule-preview")).toContainText("Под правило подходят 3 операции");
  const addCondition=page.getByRole("button",{name:"Добавить условие",exact:true});
  const formTop=await page.locator(".assistant-rule-form").evaluate(node=>node.getBoundingClientRect().top);
  for(let cycle=0;cycle<5;cycle++){
    await addCondition.click();
    const chooser=page.getByRole("dialog",{name:"Добавить условие"});
    await expect(chooser).toBeVisible();
    const {height,viewportHeight}=await chooser.evaluate(node=>({height:node.getBoundingClientRect().height,viewportHeight:window.innerHeight}));
    expect(height).toBeLessThan(viewportHeight*.55);
    await chooser.getByRole("button",{name:"Закрыть выбор условий",exact:true}).click();
    await expect(chooser).toBeHidden();
    await page.waitForTimeout(280);
    await expect.poll(()=>page.locator(".assistant-rule-form").evaluate(node=>node.getBoundingClientRect().top)).toBe(formTop);
    await expect(page.locator(".bottom-sheet-layer")).toHaveCount(0);
  }
  await addCondition.click();
  await page.getByRole("dialog",{name:"Добавить условие"}).getByRole("button",{name:"Название / получатель",exact:true}).click();
  await expect(page.locator(".rule-match-mode")).toBeVisible();
  await expect(page.getByRole("button",{name:"Все условия",exact:true})).toBeVisible();
  await screen.evaluate(node=>{node.scrollTop=node.scrollHeight});
  await expect.poll(()=>screen.evaluate(node=>node.scrollTop)).toBeGreaterThan(0);
  await expect(page.getByRole("button",{name:"Создать правило",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Удалить условие",exact:true}).click();
  await expect(page.locator(".rule-match-mode")).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
});

test("desktop condition picker is anchored, dismissible, and does not shift the editor",async({page},testInfo)=>{
  test.skip(!testInfo.project.name.startsWith("desktop-"),"Desktop picker flow");
  await installFinokDeviceState(page,{...seedState,dataMode:"user" as const,onboardingCompleted:true,chatMessages:[],categorizationRules:[]});
  await openAssistant(page);
  await page.getByRole("button",{name:"Правила помощника"}).click();
  await page.getByRole("button",{name:"Создать первое правило",exact:true}).click();
  const addCondition=page.getByRole("button",{name:"Добавить условие",exact:true});
  const editor=page.locator(".assistant-rule-form");
  const topBefore=await editor.evaluate(node=>node.getBoundingClientRect().top);
  await addCondition.click();
  const popover=page.locator(".rule-condition-popover");
  await expect(popover).toBeVisible();
  const geometry=await popover.evaluate((node)=>{const box=node.getBoundingClientRect(),anchor=document.querySelector(".rule-add-condition")!.getBoundingClientRect();return{width:box.width,top:box.top,anchorBottom:anchor.bottom,formTop:document.querySelector(".assistant-rule-form")!.getBoundingClientRect().top};});
  expect(geometry.width).toBeGreaterThanOrEqual(280);
  expect(geometry.width).toBeLessThanOrEqual(340);
  expect(geometry.top).toBeGreaterThanOrEqual(0);
  expect(geometry.formTop).toBe(topBefore);
  await page.mouse.click(8,8);
  await expect(popover).toHaveCount(0);
  await addCondition.click();
  await popover.getByRole("button",{name:"Счёт",exact:true}).click();
  await expect(page.locator(".rule-extra-field").filter({hasText:"Счёт"})).toBeVisible();
  await addCondition.click();
  await expect(popover.getByRole("button",{name:"Счёт",exact:true})).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
});
