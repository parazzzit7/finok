import {expect, test, type Locator, type Page} from "@playwright/test";
import {seedState} from "../src/lib/seed";
import type {FinanceState} from "../src/lib/types";
import {expectNoPageOverflow, expectSheetLayout} from "./mobileAssertions";

const targetProjects=new Set(["iphone-390","iphone-393"]);
const screenshotDirectory="artifacts/financial-scenarios-2026-08-13";

function addMonths(value:string,months:number){
  const date=new Date(`${value}T00:00:00Z`),day=date.getUTCDate();
  date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+months);
  date.setUTCDate(Math.min(day,new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()));
  return date.toISOString().slice(0,10);
}

function scenarioFixture():FinanceState{
  const today=new Date().toISOString().slice(0,10);
  return {
    ...seedState,
    stateSchemaVersion:10,
    dataMode:"user",
    onboardingCompleted:true,
    accounts:[
      {id:"spending",name:"Основной счёт",type:"bank_account",baseKind:"asset",accountTypeDefinitionId:"system:asset",currency:"RUB",initialBalance:180_000,icon:"💳"},
      {id:"reserve",name:"Резерв",type:"savings_account",baseKind:"savings",accountTypeDefinitionId:"system:savings",currency:"RUB",initialBalance:120_000,icon:"💰"},
      {id:"existing-loan",name:"Действующий кредит",type:"loan",baseKind:"loan",accountTypeDefinitionId:"system:loan",currency:"RUB",initialBalance:-120_000,icon:"🏦",baseTerms:{loan:{principal:120_000,annualRate:16,termMonths:24,paymentType:"annuity",startDate:today,firstPaymentDate:addMonths(today,1),plannedPaymentAmount:7_500}}}
    ],
    transactions:[],
    forecasts:[
      {id:"scenario-salary",type:"income",repeat:"monthly",amount:100_000,accountId:"spending",categoryId:"salary",startDate:today,comment:"Зарплата"},
      {id:"scenario-rent",type:"expense",repeat:"monthly",amount:40_000,accountId:"spending",categoryId:"home",startDate:today,comment:"Аренда"},
      {id:"scenario-subscription",type:"expense",repeat:"monthly",amount:1_500,accountId:"spending",categoryId:"fun",startDate:today,comment:"Подписки",isSubscription:true,subscriptionStatus:"active"}
    ],
    products:[],
    portfolio:[],
    goals:[],
    reserveAccountIds:["reserve"],
    financialScenarios:[],
    scenarios:[],
    chatMessages:[],
    auditEvents:[],
    adjustments:[],
    reconciliations:[],
    operationDrafts:[],
    reviewItems:[],
    importBatches:[]
  };
}

async function installState(page:Page,state:FinanceState){
  await page.goto("/");
  await expect(page.locator("main.loading")).toBeHidden();
  await page.evaluate(async next=>{
    localStorage.clear();
    const database=await new Promise<IDBDatabase>((resolve,reject)=>{
      const request=indexedDB.open("finok-device-v1",1);
      request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains("state"))request.result.createObjectStore("state")};
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
    await new Promise<void>((resolve,reject)=>{
      const transaction=database.transaction("state","readwrite");
      transaction.objectStore("state").put(next,"finance-state");
      transaction.oncomplete=()=>resolve();transaction.onerror=()=>reject(transaction.error);transaction.onabort=()=>reject(transaction.error);
    });
    database.close();
  },state);
  await page.reload();
  await expect(page.getByRole("heading",{name:"Сегодня",exact:true})).toBeVisible();
}

async function persistedState(page:Page):Promise<FinanceState>{
  return page.evaluate(async()=>{
    const database=await new Promise<IDBDatabase>((resolve,reject)=>{
      const request=indexedDB.open("finok-device-v1",1);
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
    const state=await new Promise<FinanceState>((resolve,reject)=>{
      const request=database.transaction("state","readonly").objectStore("state").get("finance-state");
      request.onsuccess=()=>resolve(request.result as FinanceState);request.onerror=()=>reject(request.error);
    });
    database.close();return state;
  });
}

async function increasePersistedBalance(page:Page,accountId:string,delta:number){
  await page.evaluate(async({accountId,delta})=>{
    const database=await new Promise<IDBDatabase>((resolve,reject)=>{
      const request=indexedDB.open("finok-device-v1",1);
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
    const transaction=database.transaction("state","readwrite"),store=transaction.objectStore("state");
    const current=await new Promise<FinanceState>((resolve,reject)=>{
      const request=store.get("finance-state");request.onsuccess=()=>resolve(request.result as FinanceState);request.onerror=()=>reject(request.error);
    });
    store.put({...current,accounts:current.accounts.map(account=>account.id===accountId?{...account,initialBalance:account.initialBalance+delta}:account)},"finance-state");
    await new Promise<void>((resolve,reject)=>{transaction.oncomplete=()=>resolve();transaction.onerror=()=>reject(transaction.error);transaction.onabort=()=>reject(transaction.error)});
    database.close();
  },{accountId,delta});
}

async function openAssistant(page:Page){
  await page.locator(".mobile-nav").getByRole("button",{name:"Настройки",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Настройки",exact:true}).first()).toBeVisible();
  await page.locator(".settings-section-list").getByRole("button",{name:/^Помощник/}).click();
  await expect(page.getByRole("heading",{name:"Помощник",exact:true})).toBeVisible();
}

function composer(page:Page){return page.locator(".chat-input input").first()}

async function send(page:Page,text:string){
  await composer(page).fill(text);
  await page.getByRole("button",{name:"Отправить",exact:true}).click();
  await expect(composer(page)).toHaveValue("");
}

function realFinancialData(state:FinanceState){
  return {
    accounts:state.accounts,
    products:state.products,
    transactions:state.transactions
  };
}

async function expectContainedWidth(locator:Locator){
  const width=await locator.evaluate(node=>({scroll:node.scrollWidth,client:node.clientWidth}));
  expect(width.scroll).toBeLessThanOrEqual(width.client);
}

test.beforeEach(async({page},testInfo)=>{
  test.skip(!targetProjects.has(testInfo.project.name),"Финансовые сценарии проверяются на iPhone 390/393");
  await page.emulateMedia({reducedMotion:"reduce"});
  await installState(page,scenarioFixture());
});

test("Кэш уточняет кредитный сценарий, сохраняет snapshot и не создаёт реальный кредит",async({page},testInfo)=>{
  test.slow();
  const initial=await persistedState(page),initialRealData=realFinancialData(initial);
  await openAssistant(page);
  await expect(page.locator(".chat-messages .cash-cat-icon")).toHaveCount(0);

  await send(page,"Что будет, если я возьму кредит 500 000 ₽?");
  const clarification=page.locator(".chat-message.system").last();
  await expect(clarification).toContainText("Уточните");
  await expect(clarification).toContainText("срок");
  await expect(clarification).toContainText("процентную ставку");
  await expect(clarification).toContainText("тип платежа");
  await expect(clarification).not.toContainText("сумму кредита");

  await send(page,"На 3 года под 24%, аннуитетный платёж, начиная сегодня, без комиссии.");
  const card=page.getByTestId("financial-scenario-card");
  await expect(card).toBeVisible();
  await expect(card).toContainText("Кредит");
  await expect(card).toContainText(/платёж в месяц/i);
  await expect(card).toContainText("Всего выплат");
  await expect(card).toContainText("Переплата");
  await expect(card).toContainText("Свободно в месяц");
  await expect(card).toContainText("Минимальный баланс");
  await expect(page.locator(".chat-message.system").last()).toContainText(/не созда[её]т кредит/i);
  await expect(page.locator(".chat-messages .cash-cat-icon")).toHaveCount(0);
  await expectContainedWidth(card);await expectNoPageOverflow(page);
  expect(realFinancialData(await persistedState(page))).toEqual(initialRealData);
  await card.locator(".scenario-metrics").evaluate(node=>node.scrollIntoView({block:"center",inline:"nearest"}));
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:`${screenshotDirectory}/iphone-393-calculated.png`,fullPage:false});

  const detailsButton=card.getByRole("button",{name:"Показать детали",exact:true});
  await detailsButton.scrollIntoViewIfNeeded();
  const chatMessages=page.locator(".chat-messages"),chatScrollBeforeDetails=await chatMessages.evaluate(node=>node.scrollTop);
  await detailsButton.click();
  const details=page.getByTestId("financial-scenario-details");
  await expect(details).toBeVisible();
  await expect(details).toContainText("Что произойдёт");
  await expect(details).toContainText("Что изменится в бюджете");
  await expect(details).toContainText("Основные риски");
  await expect(details).toContainText("При каких условиях устойчивее");
  await expect(details).toContainText("Какие данные неполные");
  await expect(details).toContainText("Использованные данные");
  await expect(details).toContainText("Предположение:");
  await expect(details).toContainText("Формула и точность");
  await expect(page.locator("body")).toHaveCSS("position","fixed");
  await expect(page.locator(".app-shell")).toHaveAttribute("inert","");
  await expectSheetLayout(page,details);
  const touch=await page.locator("[data-scroll-lock-overlay]").last().evaluate(layer=>{
    const body=layer.querySelector<HTMLElement>("[data-overlay-scroll-body]")!;
    const backdropEvent=new Event("touchmove",{bubbles:true,cancelable:true});layer.dispatchEvent(backdropEvent);
    const bodyEvent=new Event("touchmove",{bubbles:true,cancelable:true});body.dispatchEvent(bodyEvent);
    return{backdropBlocked:backdropEvent.defaultPrevented,bodyAllowed:!bodyEvent.defaultPrevented};
  });
  expect(touch).toEqual({backdropBlocked:true,bodyAllowed:true});
  await expect.poll(()=>details.evaluate(node=>node===document.activeElement||node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Tab");
  expect(await details.evaluate(node=>node.contains(document.activeElement))).toBe(true);
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:`${screenshotDirectory}/iphone-393-details.png`,fullPage:false});
  await details.getByRole("button",{name:"Готово",exact:true}).click();
  await expect(details).toBeHidden();
  await expect(detailsButton).toBeFocused();
  await expect(page.locator("body")).not.toHaveAttribute("data-scroll-locked");
  await expect.poll(()=>chatMessages.evaluate((node,before)=>Math.abs(node.scrollTop-before),chatScrollBeforeDetails)).toBeLessThanOrEqual(2);

  await card.getByRole("button",{name:"Сравнить",exact:true}).click();
  const comparison=page.getByTestId("financial-scenario-comparison");
  await expect(comparison).toBeVisible();
  await expect(comparison.locator("article")).toHaveCount(2);
  await expect(comparison).toContainText("36 мес.");
  await expect(comparison).toContainText("60 мес.");
  await expect(comparison).toContainText("Платёж");
  await expect(comparison).toContainText("Переплата");
  await expectContainedWidth(comparison);await expectNoPageOverflow(page);
  await comparison.locator(".scenario-comparison-cards").evaluate(node=>node.scrollIntoView({block:"start",inline:"nearest"}));
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:`${screenshotDirectory}/iphone-393-comparison.png`,fullPage:false});

  const saveButton=card.getByRole("button",{name:"Сохранить сценарий",exact:true});
  await saveButton.click();
  await expect(card.getByRole("button",{name:/Сценарий сохранён/})).toBeDisabled();
  await expect.poll(async()=>((await persistedState(page)).financialScenarios??[]).filter(item=>item.status==="saved").length).toBe(1);
  const saved=await persistedState(page),savedScenario=saved.financialScenarios!.find(item=>item.status==="saved")!;
  expect(realFinancialData(saved)).toEqual(initialRealData);

  await increasePersistedBalance(page,"spending",50_000);
  const expectedRealDataAfterBalanceUpdate={...initialRealData,accounts:initialRealData.accounts.map(account=>account.id==="spending"?{...account,initialBalance:account.initialBalance+50_000}:account)};
  expect(realFinancialData(await persistedState(page))).toEqual(expectedRealDataAfterBalanceUpdate);
  await page.reload();
  await expect(page.locator(".mobile-nav")).toBeVisible();
  await openAssistant(page);
  const restoredCard=page.getByTestId("financial-scenario-card");
  await expect(restoredCard).toBeVisible();
  await restoredCard.getByRole("button",{name:"Пересчитать по актуальным данным",exact:true}).click();
  const resaveButton=restoredCard.getByRole("button",{name:"Сохранить сценарий",exact:true});
  await expect(resaveButton).toBeEnabled();
  const beforeResave=await persistedState(page);
  expect(beforeResave.financialScenarios?.find(item=>item.id===savedScenario.id)?.baselineSnapshot.availableBalance).toBe(savedScenario.baselineSnapshot.availableBalance);
  const recalculatedDetailsButton=restoredCard.getByRole("button",{name:"Показать детали",exact:true});
  await recalculatedDetailsButton.click();
  const recalculatedDetails=page.getByTestId("financial-scenario-details");
  await expect(recalculatedDetails.locator(".scenario-definition-list>div").filter({hasText:"Доступные остатки"})).toContainText(/350\s*000/);
  await recalculatedDetails.getByRole("button",{name:"Готово",exact:true}).click();
  await expect(recalculatedDetails).toBeHidden();
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:`${screenshotDirectory}/iphone-393-recalculated.png`,fullPage:false});
  await resaveButton.click();
  await expect(restoredCard.getByRole("button",{name:/Сценарий сохранён/})).toBeDisabled();
  await expect.poll(async()=>{
    const scenario=(await persistedState(page)).financialScenarios?.find(item=>item.id===savedScenario.id);
    return scenario?.baselineSnapshot.availableBalance??0;
  }).toBeGreaterThanOrEqual(savedScenario.baselineSnapshot.availableBalance+50_000);
  const recalculated=await persistedState(page);
  expect(realFinancialData(recalculated)).toEqual(expectedRealDataAfterBalanceUpdate);

  const chatScrollBeforeKeyboard=await chatMessages.evaluate(node=>node.scrollTop);
  await composer(page).focus();
  const keyboardHeight=await page.evaluate(()=>{
    const viewport=window.visualViewport!,height=Math.max(420,window.innerHeight-300);
    Object.defineProperty(viewport,"height",{configurable:true,value:height});viewport.dispatchEvent(new Event("resize"));return height;
  });
  await expect(page.locator("html")).toHaveClass(/keyboard-open/);
  await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--visual-viewport-height").trim())).toBe(`${keyboardHeight}px`);
  await expect.poll(async()=>{const box=await page.locator(".chat-input").boundingBox();return Math.round((box?.y??0)+(box?.height??0))}).toBeLessThanOrEqual(keyboardHeight+1);
  const inputBox=await composer(page).boundingBox();expect(inputBox).not.toBeNull();expect(inputBox!.y+inputBox!.height).toBeLessThanOrEqual(keyboardHeight+1);
  expect(Math.abs(await chatMessages.evaluate(node=>node.scrollTop)-chatScrollBeforeKeyboard)).toBeLessThanOrEqual(8);
  await expectContainedWidth(page.locator(".assistant-screen"));await expectNoPageOverflow(page);
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:`${screenshotDirectory}/iphone-393-keyboard.png`,fullPage:false});
  await page.evaluate(()=>{const viewport=window.visualViewport!;Object.defineProperty(viewport,"height",{configurable:true,value:window.innerHeight});viewport.dispatchEvent(new Event("resize"))});
  await expect(page.locator("html")).not.toHaveClass(/keyboard-open/);
  await expect.poll(()=>chatMessages.evaluate((node,before)=>Math.abs(node.scrollTop-before),chatScrollBeforeKeyboard)).toBeLessThanOrEqual(2);

  const createButton=restoredCard.getByRole("button",{name:"Создать реальный продукт",exact:true});
  await createButton.scrollIntoViewIfNeeded();await createButton.click();
  const preview=page.getByTestId("financial-scenario-create-preview");
  await expect(preview).toBeVisible();
  await expect(preview.getByRole("heading",{name:"Создать кредитный счёт?",exact:true})).toBeVisible();
  await expect(preview).toContainText("Сценарий сам по себе не меняет данные");
  await expect(preview).toContainText("Откроется обычная форма кредитного счёта");
  await expect(preview).toContainText("комиссия не создаётся автоматически");
  await expect(preview).toContainText("Кредитный счёт появится только после отдельного подтверждения и сохранения формы");
  await expect(preview).toContainText(/500\s*000/);
  await expect(page.locator("body")).toHaveCSS("position","fixed");
  await expectSheetLayout(page,preview);await expectNoPageOverflow(page);
  expect(realFinancialData(await persistedState(page))).toEqual(expectedRealDataAfterBalanceUpdate);
  await preview.locator("[data-overlay-scroll-body]").evaluate(node=>node.scrollTo({top:0,behavior:"auto"}));
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:`${screenshotDirectory}/iphone-393-create-preview.png`,fullPage:false});

  await preview.getByRole("button",{name:"Продолжить к форме кредита",exact:true}).click();
  const accountForm=page.locator(".account-form-sheet");
  await expect(accountForm).toBeVisible();
  await expect(accountForm.getByRole("heading",{name:"Новый счёт",exact:true})).toBeVisible();
  await expect(accountForm.getByRole("radio",{name:"Кредит",exact:true})).toHaveAttribute("aria-checked","true");
  await expect(accountForm.getByLabel(/^Название/)).toHaveValue("Кредит по сценарию");
  await expect(accountForm.getByRole("combobox",{name:"Валюта",exact:true})).toHaveValue("RUB");
  await expect(accountForm.getByLabel("Начальный баланс",{exact:true})).toHaveValue("-500000");
  await expect(accountForm.getByLabel("Срок, мес.",{exact:true})).toHaveValue("36");
  await expect(accountForm.getByLabel("Ставка, %",{exact:true})).toHaveValue("24");
  await expect(accountForm.getByRole("combobox",{name:"Тип платежа",exact:true})).toHaveValue("annuity");
  await expect(accountForm.getByLabel("Дата начала",{exact:true})).not.toHaveValue("");
  await expect(accountForm).toContainText("Комиссия в сценарии принята равной нулю и не создаётся отдельной операцией автоматически");
  await expect(page.locator("body")).toHaveCSS("position","fixed");
  expect(realFinancialData(await persistedState(page))).toEqual(expectedRealDataAfterBalanceUpdate);
  await accountForm.getByLabel("Срок, мес.",{exact:true}).evaluate(node=>node.closest(".mobile-form-section")?.scrollIntoView({block:"start",inline:"nearest"}));
  await expect(accountForm.getByLabel("Срок, мес.",{exact:true})).toBeInViewport();
  await expect(accountForm.getByLabel("Ставка, %",{exact:true})).toBeInViewport();
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:`${screenshotDirectory}/iphone-393-account-form-preview.png`,fullPage:false});
  page.once("dialog",async dialog=>{expect(dialog.message()).toContain("не будут сохранены");await dialog.accept()});
  await accountForm.getByRole("button",{name:"Закрыть форму",exact:true}).click();
  await expect(accountForm).toBeHidden();
  await expect(page.locator("[data-scroll-lock-overlay]")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-scroll-locked");
  await expect(page.locator(".app-shell")).not.toHaveAttribute("inert","");
  await expectNoPageOverflow(page);
  expect(realFinancialData(await persistedState(page))).toEqual(expectedRealDataAfterBalanceUpdate);
});
