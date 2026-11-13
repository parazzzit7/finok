import { expect, test, type Page } from "@playwright/test";
import {expectClickable,expectFieldVisible,expectNoPageOverflow,expectOverlayReleased,expectSheetLayout} from "./mobileAssertions";
import {installFinokDeviceState,readFinokDeviceState} from "./finokDeviceState";
import {seedState} from "../src/lib/seed";

const mobileProjects=new Set(["iphone-375","iphone-390","iphone-393","iphone-430","iphone-landscape"]);

async function ready(page:Page){
  await page.goto("/");
  const onboarding=page.getByRole("heading",{name:"Начните со своих денег"});
  if(await onboarding.isVisible().catch(()=>false))await page.getByRole("button",{name:/Посмотреть демо/}).click();
  await expect(page.getByRole("heading",{name:"Сегодня",exact:true})).toBeVisible();
}

async function go(page:Page,name:"Сегодня"|"Операции"|"План"|"Деньги"|"Настройки"){
  await page.locator(".mobile-nav").getByRole("button",{name,exact:true}).click();
  await expect(page.getByRole("heading",{name,exact:true}).first()).toBeVisible();
}

async function installTransactionDetailsFixture(page:Page){
  const fixture={...seedState,accounts:[...seedState.accounts,{id:"eur",name:"Евро",type:"cash" as const,currency:"EUR",initialBalance:800,icon:"€"}],transactions:[
    {id:"details-income",type:"income" as const,amount:300,baseAmount:300,accountId:"card",categoryId:"salary",title:"Зарплата",date:"2026-08-02",comment:"Продал игристое коллеге"},
    {id:"details-expense",type:"expense" as const,amount:1250,baseAmount:1250,accountId:"card",categoryId:"food",title:"Большая семейная покупка",date:"2026-08-03",comment:"Очень длинный комментарий, который должен переноситься внутри строки и не расширять мобильный sheet за пределы iPhone"},
    {id:"details-transfer",type:"transfer" as const,amount:5000,baseAmount:5000,accountId:"card",destinationAccountId:"cash",title:"Перевод на наличные",date:"2026-08-04",parts:[{id:"transfer-out",operationGroupId:"group-rub",accountId:"card",currency:"RUB",amount:5000,exchangeRate:1,baseAmount:5000,direction:"out" as const},{id:"transfer-in",operationGroupId:"group-rub",accountId:"cash",currency:"RUB",amount:5000,exchangeRate:1,baseAmount:5000,direction:"in" as const}]},
    {id:"details-fx",type:"transfer" as const,amount:10000,baseAmount:10000,accountId:"card",destinationAccountId:"eur",title:"Покупка евро",date:"2026-08-05",transferExchangeRate:100,parts:[{id:"fx-out",operationGroupId:"group-fx",accountId:"card",currency:"RUB",amount:10000,exchangeRate:1,baseAmount:10000,direction:"out" as const},{id:"fx-in",operationGroupId:"group-fx",accountId:"eur",currency:"EUR",amount:100,exchangeRate:100,baseAmount:10000,direction:"in" as const}]},
    {id:"details-compound",type:"expense" as const,amount:1800,baseAmount:1800,accountId:"card",categoryId:"food",title:"Составная покупка",date:"2026-08-06",parts:[{id:"compound-main",operationGroupId:"group-compound",accountId:"card",currency:"RUB",amount:1700,exchangeRate:1,baseAmount:1700,direction:"out" as const},{id:"compound-extra",operationGroupId:"group-compound",accountId:"card",currency:"RUB",amount:100,exchangeRate:1,baseAmount:100,direction:"out" as const}]},
    {id:"details-commission",type:"expense" as const,amount:75,baseAmount:75,accountId:"card",title:"Комиссия банка",date:"2026-08-06",comment:"Комиссия за перевод"},
    {id:"details-import",type:"expense" as const,amount:90,baseAmount:90,accountId:"cash",title:"Импорт без категории",date:"2026-08-07",importSource:"moneyok",externalImportId:"moneyok:record:42",sourceRecordIndex:41,importBatchId:"details-batch"},
    {id:"details-reimbursement",type:"reimbursement" as const,amount:250,baseAmount:250,accountId:"card",title:"Возмещение",date:"2026-08-08",linkedExpenseId:"details-expense"}
  ],importBatches:[{id:"details-batch",fileName:"money-ok-export.csv",fileHash:"fixture",createdAt:"2026-08-07T10:00:00.000Z",status:"completed" as const,counts:{transactions:1},duplicateCount:0,errorCount:0,backupKey:"fixture",source:"moneyok" as const}],auditEvents:[{id:"details-created",entityType:"transaction",entityId:"details-income",action:"create" as const,createdAt:"2026-08-02T10:00:00.000Z"}]};
  await installFinokDeviceState(page,fixture);
  await expect(page.getByRole("heading",{name:"Сегодня",exact:true})).toBeVisible();
}

async function openProduct(page:Page){
  await go(page,"Деньги");
  await page.locator(".money-tabs").getByRole("button",{name:"Вклады",exact:true}).click();
  const opener=page.locator(".panel").filter({has:page.getByRole("heading",{name:"Вклады",exact:true})}).last().getByRole("button",{name:"Создать",exact:true});
  await opener.click();
  await expect(page.getByRole("heading",{name:"Вклад",exact:true})).toBeVisible();
  return opener;
}

test.beforeEach(async({page},testInfo)=>{test.skip(!mobileProjects.has(testInfo.project.name)&&!testInfo.project.name.startsWith("desktop-"),"Целевые viewport");await ready(page)});

test("нижняя навигация остаётся hit-target после повторной прокрутки",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильная навигация");
  if(testInfo.project.name!=="iphone-landscape")await page.getByText("Подробная аналитика",{exact:true}).click();
  const content=page.locator(".content");
  for(const direction of ["down","up","down"] as const){
    await content.evaluate((node,next)=>node.scrollTo(0,next==="down"?node.scrollHeight:0),direction);
    for(const name of ["Операции","План","Деньги","Настройки","Сегодня"] as const){
      const button=page.locator(".mobile-nav").getByRole("button",{name,exact:true});
      const box=await button.boundingBox();expect(box).not.toBeNull();
      const hit=await page.evaluate(({x,y,label})=>{const target=document.elementFromPoint(x,y);return {label:(target?.closest("button")?.textContent??"").trim(),tag:target?.tagName??""}}, {x:(box?.x??0)+(box?.width??0)/2,y:(box?.y??0)+(box?.height??0)/2,label:name});
      expect(hit.label,`${name}: elementFromPoint=${hit.tag}`).toBe(name);
      await button.click();
      await expect(page.getByRole("heading",{name,exact:true}).first()).toBeVisible();
      await content.evaluate((node,next)=>node.scrollTo(0,next==="down"?node.scrollHeight:0),direction);
    }
  }
  const geometry=await page.evaluate(()=>{const content=document.querySelector<HTMLElement>(".content")!;const nav=document.querySelector<HTMLElement>(".sidebar")!;return {paddingBottom:Number.parseFloat(getComputedStyle(content).paddingBottom),navHeight:nav.getBoundingClientRect().height,position:getComputedStyle(nav).position,z:Number(getComputedStyle(nav).zIndex),parentTransform:getComputedStyle(nav.parentElement!).transform}});
  expect(geometry.position).toBe("fixed");expect(geometry.z).toBeGreaterThan(20);expect(geometry.parentTransform).toBe("none");expect(geometry.paddingBottom).toBeGreaterThanOrEqual(geometry.navHeight);
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/mobile-ux/audit/after-nav-scroll-393.png",fullPage:false});
});

test("длинные имена счетов остаются компактными в списке и переводе",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Компактные mobile surfaces");
  const sourceName="Основная зарплатная карта для ежедневных расходов и обязательных платежей с очень длинным служебным названием".repeat(2);
  const targetName="Накопительный счёт для большой финансовой цели и резервного фонда".repeat(3);
  const fixture={...seedState,accounts:seedState.accounts.map(account=>account.id==="card"?{...account,name:sourceName}:account.id==="cash"?{...account,name:targetName}:account),transactions:[{id:"long-account-transfer",type:"transfer" as const,amount:500,baseAmount:500,accountId:"card",destinationAccountId:"cash",date:"2026-09-01",parts:[{id:"long-transfer-out",operationGroupId:"long-transfer",accountId:"card",currency:"RUB",amount:500,exchangeRate:1,baseAmount:500,direction:"out" as const},{id:"long-transfer-in",operationGroupId:"long-transfer",accountId:"cash",currency:"RUB",amount:500,exchangeRate:1,baseAmount:500,direction:"in" as const}]}]};
  await installFinokDeviceState(page,fixture);
  await go(page,"Деньги");
  const accountCard=page.locator('[data-account-id="card"]'),accountName=accountCard.locator(".account-card-main strong");
  await expect(accountCard).toBeVisible();await expect(accountName).toHaveCSS("-webkit-line-clamp","2");
  expect(await accountCard.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(0);
  await go(page,"Операции");
  const transfer=page.locator(".transfer-transaction").filter({hasText:"Перевод между счетами"});
  await expect(transfer).toBeVisible();await expectNoPageOverflow(page);
  const labels=transfer.locator(".transfer-details span");
  await expect(labels.first()).toHaveAttribute("aria-label",new RegExp(sourceName));
  expect(await labels.allTextContents()).toEqual(expect.arrayContaining([expect.stringContaining("…")]));
});

test("sheet вклада имеет независимые header, body и footer без horizontal overflow",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильный bottom sheet");
  const content=page.locator(".content");
  const opener=await openProduct(page);
  await expect(page.getByRole("button",{name:"Вклад",exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(page.getByLabel("Счёт списания")).toBeVisible();
  await expect(page.getByText("Счёт списания для вклада",{exact:true})).toHaveCount(0);
  const scrollBefore=await content.evaluate(node=>node.scrollTop);
  await page.mouse.move(8,200);await page.mouse.wheel(0,700);await page.waitForTimeout(80);
  expect(await content.evaluate(node=>node.scrollTop)).toBe(scrollBefore);
  await expect(page.locator("body")).toHaveCSS("position","fixed");
  await expect(page.locator(".content")).toHaveAttribute("inert","");
  await page.locator(".form-disclosure summary").click();
  await expect(page.getByLabel("Капитализация процентов")).toBeVisible();
  const sheet=page.locator(".product-sheet");const body=sheet.locator(".bottom-sheet-body");const footer=sheet.locator(".bottom-sheet-footer");
  const closeBox=await page.getByRole("button",{name:"Закрыть",exact:true}).boundingBox();expect(closeBox?.width).toBeGreaterThanOrEqual(44);expect(closeBox?.height).toBeGreaterThanOrEqual(44);
  const widths=await page.evaluate(()=>{const root=document.documentElement;const sheet=document.querySelector<HTMLElement>(".product-sheet")!;const body=document.querySelector<HTMLElement>(".product-sheet .bottom-sheet-body")!;return {document:[root.scrollWidth,root.clientWidth],sheet:[sheet.scrollWidth,sheet.clientWidth],body:[body.scrollWidth,body.clientWidth]}});
  expect(widths.document[0]).toBe(widths.document[1]);expect(widths.sheet[0]).toBe(widths.sheet[1]);expect(widths.body[0]).toBe(widths.body[1]);
  const before=await sheet.boundingBox();await body.dispatchEvent("pointerdown",{pointerId:17,clientX:320,clientY:260});await body.dispatchEvent("pointermove",{pointerId:17,clientX:60,clientY:260});await body.dispatchEvent("pointerup",{pointerId:17,clientX:60,clientY:260});const after=await sheet.boundingBox();expect(after?.x).toBe(before?.x);expect(await body.evaluate(node=>node.scrollLeft)).toBe(0);
  const footerBox=await footer.boundingBox();expect(footerBox).not.toBeNull();expect((footerBox?.y??Infinity)+(footerBox?.height??0)).toBeLessThanOrEqual(page.viewportSize()!.height+1);
  await page.getByRole("button",{name:"Кредит",exact:true}).click();await expect(page.getByRole("heading",{name:"Кредит",exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"Кредит",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"Вклад",exact:true}).click();
  await page.getByRole("button",{name:"Закрыть",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Вклад",exact:true})).toBeHidden();
  await expect(opener).toBeFocused();expect(await content.evaluate(node=>node.scrollTop)).toBe(scrollBefore);
  if(testInfo.project.name==="iphone-393"){await openProduct(page);await page.locator(".form-disclosure summary").click();await page.waitForTimeout(300);await page.screenshot({path:"artifacts/mobile-ux/audit/after-deposit-expanded-393.png",fullPage:false});await page.mouse.click(page.viewportSize()!.width/2,2);await expect(page.getByRole("heading",{name:"Вклад",exact:true})).toBeHidden()}
});

test("единый scroll lock удерживает вложенный overlay и блокирует touchmove на backdrop",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильный scroll lock");
  await openProduct(page);await expect(page.locator("body")).toHaveCSS("position","fixed");
  const touch=await page.evaluate(()=>{
    const layer=document.querySelector<HTMLElement>("[data-scroll-lock-overlay]")!;const scrollBody=layer.querySelector<HTMLElement>("[data-overlay-scroll-body]")!;
    const backdropEvent=new Event("touchmove",{bubbles:true,cancelable:true});layer.dispatchEvent(backdropEvent);
    const bodyEvent=new Event("touchmove",{bubbles:true,cancelable:true});scrollBody.dispatchEvent(bodyEvent);
    return {backdropBlocked:backdropEvent.defaultPrevented,bodyAllowed:!bodyEvent.defaultPrevented};
  });
  expect(touch).toEqual({backdropBlocked:true,bodyAllowed:true});
  await page.evaluate(()=>{const nested=document.createElement("div");const scrollBody=document.createElement("div");nested.id="nested-scroll-lock-test";nested.dataset.scrollLockOverlay="";scrollBody.dataset.overlayScrollBody="";nested.append(scrollBody);document.body.append(nested)});
  await page.getByRole("button",{name:"Закрыть",exact:true}).click();await expect(page.getByRole("heading",{name:"Вклад",exact:true})).toBeHidden();await expect(page.locator("body")).toHaveCSS("position","fixed");
  await page.evaluate(()=>document.getElementById("nested-scroll-lock-test")?.remove());await expect(page.locator("body")).toHaveCSS("position","static");
});

test("длинные разделы Настройки используют scroll страницы и не теряют нижний контент",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильные полноэкранные разделы");
  await go(page,"Настройки");
  const content=page.locator(".content"),nav=page.locator(".sidebar");
  for(const section of ["Мои данные","Счета","Настройки аналитики"] as const){
    await page.locator(".settings-section-list").getByRole("button",{name:new RegExp(`^${section}`)}).click();
    const screen=page.locator(".settings-section-screen").filter({has:page.getByRole("heading",{name:section,exact:true})});
    await expect(screen).toBeVisible();
    const scrollOwners=await page.evaluate(()=>[...document.querySelectorAll<HTMLElement>(".app-shell *")].filter(item=>["auto","scroll"].includes(getComputedStyle(item).overflowY)).map(item=>item.className));
    expect(scrollOwners).toEqual(["content"]);
    for(const top of [0,1,0,1,0,1])await content.evaluate((node,to)=>node.scrollTo(0,to?node.scrollHeight:0),top);
    const target=section==="Мои данные"?screen.locator(".legacy-import"):section==="Счета"?screen.locator(".settings-archive"):screen.getByText("Видимость аналитики",{exact:true});
    await expect(target).toBeVisible();
    const geometry=await Promise.all([content.evaluate(node=>({top:node.scrollTop,max:node.scrollHeight-node.clientHeight})),target.boundingBox(),nav.boundingBox()]);
    expect(geometry[0].top).toBeGreaterThanOrEqual(geometry[0].max-1);expect(geometry[1]).not.toBeNull();expect(geometry[2]).not.toBeNull();expect((geometry[1]?.y??Infinity)+(geometry[1]?.height??0)).toBeLessThanOrEqual((geometry[2]?.y??-Infinity)-1);
    if(section==="Мои данные"){
      const smartImport=screen.locator(".smart-import-panel"),fileButton=smartImport.getByRole("button",{name:"Выбрать файл",exact:true});
      await content.evaluate(node=>node.scrollTo(0,0));
      await expect(fileButton).toBeVisible();
      const importGeometry=await Promise.all([smartImport.boundingBox(),fileButton.boundingBox()]);
      expect(importGeometry[0]).not.toBeNull();expect(importGeometry[1]).not.toBeNull();expect((importGeometry[1]?.y??Infinity)+(importGeometry[1]?.height??0)).toBeLessThanOrEqual((importGeometry[0]?.y??-Infinity)+(importGeometry[0]?.height??0)+1);
    }
    await screen.getByRole("button",{name:"Назад"}).click();
    await expect(screen).toBeHidden();
  }
});

test("редактор подписки сохраняет scroll и держит Save в visual viewport",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393"].includes(testInfo.project.name),"Целевые iPhone viewport");
  const fixture={...seedState,forecasts:[...seedState.forecasts,{id:"long-subscription",type:"expense" as const,repeat:"monthly" as const,amount:799,accountId:"card",categoryId:"food",startDate:"2026-09-01",comment:"Длинная подписка",isSubscription:true,subscriptionStatus:"active" as const}]};
  await installFinokDeviceState(page,fixture);
  await expect(page.getByRole("heading",{name:"Сегодня",exact:true})).toBeVisible();await go(page,"План");await page.locator(".plan-tabs").getByRole("button",{name:"Подписки",exact:true}).click();await page.getByRole("button",{name:/Длинная подписка/}).click();
  const screen=page.locator(".subscription-detail-screen"),body=screen.locator(".subscription-detail-scroll"),footer=screen.locator(".subscription-save-bar"),save=footer.getByRole("button",{name:"Сохранить изменения"}),name=screen.getByLabel(/Название/);
  await expect(screen).toBeVisible();await expect(page.locator(".sidebar")).toHaveCSS("visibility","hidden");await name.fill("Подписка без скачков");
  const layout=await screen.evaluate(node=>{const scroll=node.querySelector<HTMLElement>(".subscription-detail-scroll")!,footer=node.querySelector<HTMLElement>(".subscription-save-bar")!;const verticalOwners=[node,...node.querySelectorAll<HTMLElement>("*")].filter(item=>["auto","scroll"].includes(getComputedStyle(item).overflowY)&&item.scrollHeight>item.clientHeight+1).map(item=>item.className);return{screenOverflow:getComputedStyle(node).overflowY,bodyOverflow:getComputedStyle(scroll).overflowY,bodyMax:scroll.scrollHeight-scroll.clientHeight,owners:verticalOwners,footerBottom:footer.getBoundingClientRect().bottom,screenBottom:node.getBoundingClientRect().bottom,horizontal:node.scrollWidth-node.clientWidth}});
  expect(layout.screenOverflow).toBe("hidden");expect(layout.bodyOverflow).toBe("auto");expect(layout.bodyMax).toBeGreaterThan(0);expect(layout.owners).toEqual(["subscription-detail-scroll"]);expect(layout.footerBottom).toBeLessThanOrEqual(layout.screenBottom+1);expect(layout.horizontal).toBeLessThanOrEqual(0);

  await body.evaluate(node=>node.scrollTo(0,node.scrollHeight));const settled=await body.evaluate(node=>node.scrollTop);expect(settled).toBeGreaterThan(0);await page.waitForTimeout(2500);expect(await body.evaluate(node=>node.scrollTop)).toBeCloseTo(settled,0);await expectClickable(save,page);
  const endGap=await body.evaluate(node=>node.getBoundingClientRect().bottom-node.lastElementChild!.getBoundingClientRect().bottom);expect(endGap).toBeLessThanOrEqual(16);

  await body.evaluate(node=>node.scrollTo(0,0));const bodyBox=await body.boundingBox();expect(bodyBox).not.toBeNull();await page.mouse.move((bodyBox?.x??0)+(bodyBox?.width??0)/2,(bodyBox?.y??0)+(bodyBox?.height??0)/2);await page.mouse.wheel(0,900);await page.waitForTimeout(500);const flickEnd=await body.evaluate(node=>node.scrollTop);expect(flickEnd).toBeGreaterThan(0);await page.waitForTimeout(1000);expect(await body.evaluate(node=>node.scrollTop)).toBeCloseTo(flickEnd,0);

  await body.evaluate(node=>node.scrollTo(0,node.scrollHeight));const beforeSelect=await body.evaluate(node=>node.scrollTop);await screen.getByLabel("Счёт").selectOption("cash");await screen.getByLabel("Категория").selectOption("home");await screen.getByLabel("Статус").selectOption("paused");expect(await body.evaluate(node=>node.scrollTop)).toBeCloseTo(beforeSelect,0);

  const date=screen.getByRole("button",{name:"Следующее списание"});await date.scrollIntoViewIfNeeded();const beforePicker=await body.evaluate(node=>node.scrollTop);await date.click();const picker=page.locator(".finok-date-wheel-sheet");await expect(picker).toBeVisible();await picker.getByRole("listbox",{name:"День"}).getByRole("option",{name:"15",exact:true}).click();await picker.getByRole("button",{name:"Готово",exact:true}).click();await expect(picker).toBeHidden();await expect.poll(()=>body.evaluate(node=>node.scrollTop)).toBeCloseTo(beforePicker,0);

  await name.focus();const keyboardHeight=await page.evaluate(()=>{const viewport=window.visualViewport!;const height=Math.max(240,window.innerHeight-240);Object.defineProperty(viewport,"height",{configurable:true,value:height});viewport.dispatchEvent(new Event("resize"));return height});await expect(page.locator("html")).toHaveClass(/keyboard-open/);const keyboardFooter=await footer.boundingBox();expect((keyboardFooter?.y??Infinity)+(keyboardFooter?.height??0)).toBeLessThanOrEqual(keyboardHeight+1);await page.evaluate(()=>{const viewport=window.visualViewport!;Object.defineProperty(viewport,"height",{configurable:true,value:window.innerHeight});viewport.dispatchEvent(new Event("resize"));(document.activeElement as HTMLElement|null)?.blur()});await expect(page.locator("html")).not.toHaveClass(/keyboard-open/);
  await body.evaluate(node=>node.scrollTo(0,node.scrollHeight));const afterKeyboard=await body.evaluate(node=>node.scrollTop);await page.waitForTimeout(500);expect(await body.evaluate(node=>node.scrollTop)).toBeCloseTo(afterKeyboard,0);await save.click();await expect(screen).toBeHidden();await expect(page.getByRole("button",{name:/Подписка без скачков/})).toBeVisible();await expect(page.locator(".sidebar")).toHaveCSS("visibility","visible");
});

test("drag sheet ограничен, различает направление и всегда snap-back после cancel",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Границы drag bottom sheet");
  await openProduct(page);
  const sheet=page.locator(".product-sheet");const handle=sheet.locator(".bottom-sheet-handle");
  await expect(sheet).toBeVisible();
  await handle.dispatchEvent("pointerdown",{pointerId:71,button:0,clientX:120,clientY:180});await handle.dispatchEvent("pointermove",{pointerId:71,clientX:120,clientY:-260});await page.waitForTimeout(30);
  const upward=await sheet.evaluate(node=>Number.parseFloat(node.style.getPropertyValue("--sheet-drag")||"0"));expect(Math.abs(upward)).toBeLessThan(20);
  await handle.dispatchEvent("pointercancel",{pointerId:71,clientX:120,clientY:-260});await expect.poll(()=>sheet.evaluate(node=>node.style.getPropertyValue("--sheet-drag"))).toBe("");
  await handle.dispatchEvent("pointerdown",{pointerId:72,button:0,clientX:120,clientY:180});await handle.dispatchEvent("pointermove",{pointerId:72,clientX:260,clientY:190});await handle.dispatchEvent("pointerup",{pointerId:72,clientX:260,clientY:190});
  await expect(sheet).toBeVisible();
  await handle.dispatchEvent("pointerdown",{pointerId:73,button:0,clientX:120,clientY:180});await handle.dispatchEvent("pointermove",{pointerId:73,clientX:120,clientY:228});await handle.dispatchEvent("pointerup",{pointerId:73,clientX:120,clientY:228});
  await expect(sheet).toBeVisible();
  const handleBox=await handle.boundingBox();expect(handleBox).not.toBeNull();const x=(handleBox?.x??0)+(handleBox?.width??0)/2,y=(handleBox?.y??0)+(handleBox?.height??0)/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y+130,{steps:6});await page.mouse.up();
  await expect(sheet).toBeHidden();
  await expectOverlayReleased(page,0);
});

test("Сегодня переносит создание операции в карточку денег на счетах",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильная карточка денег на счетах");
  const recent=page.locator(".today-recent");
  const money=page.locator(".today-money");
  await expect(page.locator(".quick-add-accessory")).toHaveCount(0);
  await expect(recent.getByRole("button",{name:"Добавить",exact:true})).toHaveCount(0);
  await expect(money.getByRole("button",{name:"＋ Добавить",exact:true})).toBeVisible();
  await expect(recent.getByRole("button",{name:"Все",exact:true})).toBeVisible();
  await recent.getByRole("button",{name:"Все",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Операции",exact:true})).toBeVisible();
  await go(page,"Сегодня");
  await money.getByRole("button",{name:"＋ Добавить",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Новая операция",exact:true})).toBeVisible();
});

test("активное поле и footer остаются внутри visual viewport клавиатуры",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильная клавиатура");
  await openProduct(page);await page.locator(".form-disclosure summary").click();
  const keyboardHeight=await page.evaluate(()=>{const viewport=window.visualViewport!;const height=Math.max(180,window.innerHeight-160);Object.defineProperty(viewport,"height",{configurable:true,value:height});viewport.dispatchEvent(new Event("resize"));return height});
  await expect(page.locator("html")).toHaveClass(/keyboard-open/);await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--visual-viewport-height").trim())).toBe(`${keyboardHeight}px`);
  const comment=page.getByLabel("Комментарий");await comment.focus();
  const body=page.locator(".product-sheet .bottom-sheet-body");await expect.poll(async()=>{const field=await comment.boundingBox();const box=await body.boundingBox();return Boolean(field&&box&&field.y+field.height<=box.y+box.height+1&&field.y>=box.y-1)}).toBe(true);
  const footer=await page.locator(".product-sheet .bottom-sheet-footer").boundingBox();expect((footer?.y??Infinity)+(footer?.height??0)).toBeLessThanOrEqual(keyboardHeight+1);
  const keyboardScroll=await body.evaluate(node=>node.scrollTop);expect(keyboardScroll).toBeGreaterThan(0);
  await page.evaluate(()=>{const viewport=window.visualViewport!;Object.defineProperty(viewport,"height",{configurable:true,value:window.innerHeight});viewport.dispatchEvent(new Event("resize"))});
  await expect(page.locator("html")).not.toHaveClass(/keyboard-open/);await expect.poll(()=>body.evaluate((node,previous)=>node.scrollTop-Math.min(previous,node.scrollHeight-node.clientHeight),keyboardScroll)).toBe(0);expect(await body.evaluate(node=>node.scrollTop)).toBeGreaterThan(0);
});

test("форма операции из Сегодня сохраняет ширину и доступный footer",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильная форма операции");
  await page.locator(".today-money").getByRole("button",{name:"＋ Добавить",exact:true}).click();
  const sheet=page.locator(".operation-sheet"),footer=sheet.locator(".sheet-footer");
  await expect(sheet).toBeVisible();await expectSheetLayout(page,sheet);await expectNoPageOverflow(page);
  const widths=await sheet.evaluate(node=>({sheet:[node.scrollWidth,node.clientWidth],document:[document.documentElement.scrollWidth,document.documentElement.clientWidth]}));
  expect(widths.sheet[0]).toBeLessThanOrEqual(widths.sheet[1]);expect(widths.document[0]).toBeLessThanOrEqual(widths.document[1]);
  const footerBox=await footer.boundingBox();expect((footerBox?.y??Infinity)+(footerBox?.height??0)).toBeLessThanOrEqual(page.viewportSize()!.height+1);
});

test("форма операции показывает smart actions только для расхода и выбирает корректную дату wheel-пикером",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393","desktop-1440"].includes(testInfo.project.name),"Расход и wheel-пикер на целевых viewport");
  await page.locator(".today-money").getByRole("button",{name:"＋ Добавить",exact:true}).click();
  const form=page.locator(".operation-sheet");
  await expect(form.getByRole("button",{name:"Чек",exact:true})).toBeVisible();await expect(form.getByRole("button",{name:"Описать",exact:true})).toBeVisible();
  await form.getByRole("button",{name:"Доход",exact:true}).click();await expect(form.getByRole("button",{name:"Чек",exact:true})).toHaveCount(0);await expect(form.getByRole("button",{name:"Описать",exact:true})).toHaveCount(0);
  await form.getByRole("button",{name:"Перевод",exact:true}).click();await expect(form.getByRole("button",{name:"Чек",exact:true})).toHaveCount(0);await expect(form.getByRole("button",{name:"Описать",exact:true})).toHaveCount(0);
  await form.getByRole("button",{name:"Расход",exact:true}).click();await expect(form.getByRole("button",{name:"Чек",exact:true})).toBeVisible();
  await form.locator(".operation-date-trigger").click();
  const picker=page.locator(".finok-date-wheel-sheet"),columns=picker.locator(".date-wheel-column");
  await expect(picker).toBeVisible();await expect(columns).toHaveCount(3);await expect(picker.locator('input[type="date"]')).toHaveCount(0);await expect(page.locator("body")).toHaveCSS("position","fixed");expect(await columns.nth(0).evaluate(node=>getComputedStyle(node).scrollSnapType)).toBe("y mandatory");
  const pickerBox=await picker.boundingBox();expect(pickerBox?.height).toBeLessThanOrEqual(440);
  const selectWheel=async(column:number,label:string)=>{const option=columns.nth(column).getByRole("option",{name:label,exact:true});await option.click();await page.waitForTimeout(450);await expect(option).toHaveAttribute("aria-selected","true")};
  await selectWheel(2,"2025");await selectWheel(1,"марта");await selectWheel(0,"31");await selectWheel(1,"февраля");
  await expect(columns.nth(0).getByRole("option",{name:"28",exact:true})).toHaveAttribute("aria-selected","true");
  await picker.getByRole("button",{name:"Готово",exact:true}).click();await expect(picker).toBeHidden();await expect(form.locator(".operation-date-trigger")).toContainText("28 февраля");
});

test("wheel различает слабый и сильный flick, останавливается касанием и не выходит за 2222",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-390","Физика wheel на базовом iPhone viewport");
  await page.locator(".today-money").getByRole("button",{name:"＋ Добавить",exact:true}).click();
  await page.locator(".operation-date-trigger").click();
  const year=page.locator(".finok-date-wheel-sheet .date-wheel-column").nth(2);
  const selected=async()=>Number(await year.getByRole("option",{selected:true}).textContent());
  const reset=async(value:number)=>{await year.getByRole("option",{name:String(value),exact:true}).click();await page.waitForTimeout(450);expect(await selected()).toBe(value)};
  const box=await year.boundingBox();expect(box).not.toBeNull();const x=(box?.x??0)+(box?.width??0)/2,y=(box?.y??0)+(box?.height??0)*.72;
  await reset(2050);
  await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(100);await page.mouse.move(x,y-10);await page.waitForTimeout(100);await page.mouse.up();await page.waitForTimeout(850);
  const weak=await selected();
  await reset(2050);
  await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(12);await page.mouse.move(x,y-80);await page.waitForTimeout(12);await page.mouse.up();await page.waitForTimeout(850);
  const strong=await selected();expect(strong-2050).toBeGreaterThan(weak-2050);
  await reset(2050);
  await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(12);await page.mouse.move(x,y-100);await page.mouse.up();await page.waitForTimeout(60);
  await page.mouse.move(x,y);await page.mouse.down();const stoppedAt=await year.evaluate(node=>node.scrollTop);await page.waitForTimeout(160);expect(Math.abs((await year.evaluate(node=>node.scrollTop))-stoppedAt)).toBeLessThan(3);await page.mouse.up();await page.waitForTimeout(450);
  expect(Math.abs((await year.evaluate(node=>node.scrollTop))/40-Math.round((await year.evaluate(node=>node.scrollTop))/40))).toBeLessThan(.05);
  await reset(2221);await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-140);await page.mouse.up();await page.waitForTimeout(850);expect(await selected()).toBeLessThanOrEqual(2222);
});

test("подтверждённая будущая операция остаётся в Планах до своей даты",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Планы на iPhone");
  const future={...seedState,transactions:[...(seedState.transactions??[]),{id:"future-confirmed-rent",type:"expense" as const,amount:15000,baseAmount:15000,accountId:"card",categoryId:"food",title:"Будущая аренда",date:"2099-09-01",recordStatus:"active" as const}]};
  await installFinokDeviceState(page,future);
  await go(page,"Операции");
  await expect(page.getByText("Будущая аренда",{exact:true})).toHaveCount(0);
  await page.getByRole("tab",{name:/Планы/}).click();
  await expect(page.getByText("Будущая аренда",{exact:true})).toBeVisible();await expect(page.locator(".transactions")).toContainText("План");
});

test("детали счёта держат действия в обычном flow, а операции не создают вложенный scroll",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393"].includes(testInfo.project.name),"Детали счёта на целевых iPhone viewport");
  const credit={id:"layout-credit",name:"Кредитка layout",type:"credit_card" as const,baseKind:"credit_card" as const,currency:"RUB",initialBalance:-24000,icon:"💳",baseTerms:{creditCard:{creditLimit:100000,annualRate:14}},termsChanges:[{id:"layout-terms",accountId:"layout-credit",effectiveFrom:"2026-08-28",createdAt:"2026-08-28T08:00:00.000Z",patch:{creditCard:{creditLimit:120000,annualRate:16}},source:"user" as const,status:"active" as const}]};
  const fixture={...seedState,accountRecentOperationsLimit:10,accounts:[...seedState.accounts,credit],transactions:[...seedState.transactions,...Array.from({length:10},(_,index)=>({id:`layout-operation-${index}`,type:"expense" as const,amount:100+index,baseAmount:100+index,accountId:"layout-credit",categoryId:"food",title:`Операция ${index+1}`,date:`2026-08-${String(10+index).padStart(2,"0")}`}))],auditEvents:[...(seedState.auditEvents??[]),{id:"layout-metadata",entityType:"account",entityId:"layout-credit",action:"update" as const,previousValue:{name:"Кредитка"},nextValue:{name:"Кредитка layout"},createdAt:"2026-08-29T10:00:00.000Z"}]};
  await installFinokDeviceState(page,fixture);await expect(page.getByRole("heading",{name:"Сегодня",exact:true})).toBeVisible();
  await go(page,"Деньги");await page.locator('[data-account-id="layout-credit"]').click();
  const detail=page.locator(".account-detail-screen"),actions=detail.locator(".account-action-list"),recent=detail.locator(".account-recent-transactions"),history=detail.locator(".account-combined-history"),danger=detail.locator(".account-danger-action");
  await expect(actions.getByRole("button",{name:/Редактировать данные и условия/})).toBeVisible();await expect(actions.getByRole("button",{name:/Сверить баланс/})).toBeVisible();await expect(recent.getByRole("button")).toHaveCount(10);
  const flow=await page.evaluate(()=>{const screen=document.querySelector<HTMLElement>(".account-detail-screen")!,actions=document.querySelector<HTMLElement>(".account-action-list")!,recent=document.querySelector<HTMLElement>(".account-recent-transactions")!,history=document.querySelector<HTMLElement>(".account-combined-history")!;const rows=[...actions.querySelectorAll<HTMLElement>("button")];return{screenDisplay:getComputedStyle(screen).display,screenOverflow:getComputedStyle(screen).overflowY,recentOverflow:getComputedStyle(recent).overflowY,recentOwnScroll:recent.scrollHeight-recent.clientHeight,actionsHeight:actions.getBoundingClientRect().height,rowsHeight:rows.reduce((sum,row)=>sum+row.getBoundingClientRect().height,0),actionsBottom:actions.getBoundingClientRect().bottom,recentTop:recent.closest("section")!.getBoundingClientRect().top,recentBottom:recent.closest("section")!.getBoundingClientRect().bottom,historyTop:history.getBoundingClientRect().top,horizontal:screen.scrollWidth-screen.clientWidth,shrinking:[...screen.children].map(child=>getComputedStyle(child).flexShrink)}});
  expect(flow.screenDisplay).toBe("flex");expect(flow.screenOverflow).toMatch(/auto|scroll/);expect(flow.recentOverflow).toBe("visible");expect(flow.recentOwnScroll).toBe(0);expect(flow.actionsHeight).toBeGreaterThanOrEqual(flow.rowsHeight-1);expect(flow.recentTop).toBeGreaterThanOrEqual(flow.actionsBottom);expect(flow.historyTop).toBeGreaterThanOrEqual(flow.recentBottom);expect(flow.horizontal).toBeLessThanOrEqual(0);expect(flow.shrinking.every(value=>value==="0")).toBe(true);
  await expect(history.getByText("История условий и изменений (2)",{exact:true})).toBeVisible();await history.locator("summary").click();await expect(history.getByText("Изменены данные",{exact:true})).toBeVisible();await expect(history.getByText("Изменены условия",{exact:true})).toBeVisible();await expect(detail.getByText(/^История изменений/)).toHaveCount(0);await expect(detail.getByText(/^История условий \(/)).toHaveCount(0);
  await detail.evaluate(node=>node.scrollTo(0,node.scrollHeight));const dangerBox=await danger.boundingBox(),navBox=await page.locator(".mobile-nav").boundingBox();expect(dangerBox).not.toBeNull();expect(navBox).not.toBeNull();expect((dangerBox?.y??Infinity)+(dangerBox?.height??0)).toBeLessThanOrEqual((navBox?.y??0)+1);
  await detail.getByRole("button",{name:"Назад"}).click();await page.locator('[data-account-id="cash"]').click();const cashActions=page.locator(".account-detail-screen .account-action-list");await expect(cashActions.getByRole("button",{name:/Редактировать/})).toBeVisible();await expect(cashActions.getByRole("button",{name:/Сверить баланс/})).toBeVisible();await expect(page.locator(".account-detail-screen .account-recent-transactions .empty")).toHaveText("Операций по счёту пока нет.");
});

test("новый счёт использует один scroll-body и сохраняется из доступного footer",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393","iphone-landscape","desktop-1440"].includes(testInfo.project.name),"Целевые размеры формы счёта");
  if(testInfo.project.name.startsWith("desktop-")){await page.getByRole("navigation",{name:"Основная навигация"}).getByRole("button",{name:"Деньги",exact:true}).click();await expect(page.getByRole("heading",{name:"Деньги",exact:true})).toBeVisible()}else await go(page,"Деньги");
  const opener=page.locator(".accounts-compact-summary").getByRole("button",{name:/Счёт/});
  const content=page.locator(".content"),backgroundBefore=await content.evaluate(node=>node.scrollTop);
  await opener.click();
  const sheet=page.locator(".account-form-sheet"),body=sheet.locator(".sheet-body"),footer=sheet.locator(".sheet-footer"),name=page.getByLabel(/Название/),balance=page.getByLabel("Начальный баланс"),cta=footer.getByRole("button",{name:"Создать счёт"});
  await expect(sheet).toBeVisible();await expectSheetLayout(page,sheet);await expectNoPageOverflow(page);
  await expect(name).toHaveAttribute("type","text");await expect(name).toHaveAttribute("inputmode","text");
  for(const type of ["Дебетовый счёт","Накопительный счёт","Кредитная карта","Кредит","Рассрочка","Вклад","Инвестиционный счёт","Электронный кошелёк","Другой тип"]){const option=sheet.getByRole("radio",{name:type,exact:true});await option.click();await expect(option).toHaveAttribute("aria-checked","true")}
  await expect(page.getByTestId("custom-type-picker")).toBeVisible();await page.getByRole("radio",{name:"Кредитная карта",exact:true}).click();await expect(page.getByLabel("Кредитный лимит")).toHaveAttribute("inputmode","decimal");await page.getByRole("radio",{name:"Дебетовый счёт",exact:true}).click();
  await name.focus();await expect(name).toBeFocused();await name.fill("Мобильный счёт");
  await expect(balance).toHaveAttribute("inputmode","decimal");
  const keyboardHeight=await page.evaluate(()=>{const viewport=window.visualViewport!;const height=Math.max(220,window.innerHeight-220);Object.defineProperty(viewport,"height",{configurable:true,value:height});viewport.dispatchEvent(new Event("resize"));return height});
  await balance.focus();await balance.fill("12500,50");await expectFieldVisible(balance,body);await expectSheetLayout(page,sheet);
  const footerBox=await footer.boundingBox();expect((footerBox?.y??Infinity)+(footerBox?.height??0)).toBeLessThanOrEqual(keyboardHeight+1);
  await body.evaluate(node=>node.scrollTo(0,node.scrollHeight));await expectClickable(cta,page);
  await page.mouse.move(8,120);await page.mouse.wheel(0,500);expect(await content.evaluate(node=>node.scrollTop)).toBe(backgroundBefore);
  await expect(page.locator("body")).toHaveCSS("position","fixed");await expect(page.locator(".content")).toHaveAttribute("inert","");
  const widths=await sheet.evaluate(node=>({sheet:[node.scrollWidth,node.clientWidth],document:[document.documentElement.scrollWidth,document.documentElement.clientWidth]}));expect(widths.sheet[0]).toBeLessThanOrEqual(widths.sheet[1]);expect(widths.document[0]).toBeLessThanOrEqual(widths.document[1]);
  await page.evaluate(()=>{const viewport=window.visualViewport!;Object.defineProperty(viewport,"height",{configurable:true,value:window.innerHeight});viewport.dispatchEvent(new Event("resize"))});
  await cta.click();await expect(sheet).toBeHidden();await expect(page.getByText("Мобильный счёт",{exact:true})).toBeVisible();
  await expect.poll(async()=>((await readFinokDeviceState(page))?.accounts.some(account=>account.name==="Мобильный счёт")??false)).toBe(true);
  await expect(opener).toBeFocused();
});

test("типы счетов, custom type и смена типа сохраняют account ID",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393","desktop-1440"].includes(testInfo.project.name),"Каноническая проверка типизации счетов");
  if(testInfo.project.name==="desktop-1440"){await page.getByRole("navigation",{name:"Основная навигация"}).getByRole("button",{name:"Деньги",exact:true}).click();await expect(page.getByRole("heading",{name:"Деньги",exact:true})).toBeVisible()}else await go(page,"Деньги");
  const opener=page.locator(".accounts-compact-summary").getByRole("button",{name:/Счёт/});
  await opener.click();let sheet=page.locator(".account-form-sheet");await sheet.getByRole("radio",{name:"Другой тип",exact:true}).click();await expect(sheet.getByTestId("custom-type-picker")).toBeVisible();await sheet.getByRole("button",{name:"Создать новый тип"}).click();await sheet.getByLabel("Название типа").fill("Семейный тип");await sheet.getByLabel("Финансовая природа").selectOption("asset");await sheet.getByRole("button",{name:"Добавить тип"}).click();await expect(sheet.getByRole("radio",{name:"Семейный тип",exact:true})).toHaveAttribute("aria-checked","true");await sheet.getByLabel(/Название/).fill("E2E custom");await sheet.getByLabel("Начальный баланс").fill("10");await sheet.locator(".sheet-footer").getByRole("button",{name:"Создать счёт"}).click();await expect(page.getByText("E2E custom",{exact:true})).toBeVisible();
  const card=page.locator("[data-account-id]",{hasText:"E2E custom"});const accountId=await card.getAttribute("data-account-id");expect(accountId).toBeTruthy();await card.click();await page.getByRole("button",{name:/Редактировать данные и условия/}).click();sheet=page.locator(".account-form-sheet");await sheet.getByLabel("Тип счёта").selectOption("system:credit-card");await expect(sheet.getByText("Что изменится",{exact:true})).toBeVisible();await expect(sheet.getByText("идентификатор счёта",{exact:true})).toBeVisible();if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/account-types-stage1-2026-08-10/iphone-393-type-change.png",fullPage:false});await sheet.locator(".sheet-footer").getByRole("button",{name:"Сохранить изменения"}).click();await page.getByRole("button",{name:"Назад"}).click();const moved=page.locator(`[data-account-id="${accountId}"]`);await expect(moved).toContainText("E2E custom");await expect(moved).toContainText("Кредитная карта");expect(await moved.getAttribute("data-account-id")).toBe(accountId);await page.locator(".money-tabs").getByRole("button",{name:"Долги",exact:true}).click();await expect(page.locator(`[data-account-id="${accountId}"]`)).toHaveCount(0);await expectNoPageOverflow(page);
});

test("единый редактор счёта создаёт одну текущую версию условий",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393","desktop-1440"].includes(testInfo.project.name),"Условия счёта на целевых размерах");
  if(testInfo.project.name==="desktop-1440"){await page.getByRole("navigation",{name:"Основная навигация"}).getByRole("button",{name:"Деньги",exact:true}).click()}else await go(page,"Деньги");
  const opener=page.locator(".accounts-compact-summary").getByRole("button",{name:/Счёт/});await opener.click();let sheet=page.locator(".account-form-sheet");await sheet.getByRole("radio",{name:"Кредитная карта",exact:true}).click();await sheet.getByLabel(/Название/).fill("E2E условия");await sheet.getByLabel("Начальный баланс").fill("-1000");await sheet.getByLabel("Кредитный лимит").fill("100000");await sheet.getByLabel("Ставка, %").fill("14");await sheet.locator(".sheet-footer").getByRole("button",{name:"Создать счёт"}).click();
  await page.locator("[data-account-id]",{hasText:"E2E условия"}).click();await page.getByRole("button",{name:/^Редактировать данные и условия/}).click();sheet=page.locator(".account-form-sheet");const body=sheet.locator(".sheet-body");await expectSheetLayout(page,sheet);await expectNoPageOverflow(page);await expect(sheet.getByLabel("Кредитный лимит")).toHaveValue("100000");await expect(sheet.getByLabel("Ставка, %")).toHaveValue("14");await sheet.getByLabel("Ставка, %").fill("16");await expectFieldVisible(sheet.getByLabel("Ставка, %"),body);await sheet.locator(".sheet-footer").getByRole("button",{name:"Сохранить изменения"}).click();const history=page.locator(".account-combined-history");await expect(history).toContainText("История условий и изменений");await history.locator("summary").click();await expect(history).toContainText("Действует");await expect(history.getByRole("button",{name:"Изменить"})).toHaveCount(0);await expect(history.getByRole("button",{name:"Отменить"})).toHaveCount(0);await expectNoPageOverflow(page);
});

test("тап по операции сразу открывает editor без двойного scroll",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-393","Каноническая проверка редактора операции");
  const initialScrollY=await page.evaluate(()=>window.scrollY);
  await go(page,"Операции");await page.locator(".transaction").first().click();
  const sheet=page.locator(".transaction-editor-sheet");await expect(sheet).toBeVisible();await expect(sheet.getByRole("heading",{name:"Редактирование операции"})).toBeVisible();await expectSheetLayout(page,sheet);await expectNoPageOverflow(page);
  await sheet.getByRole("button",{name:/Сумма/}).click();await expect(sheet.getByLabel("Новая сумма")).toBeVisible();await sheet.getByRole("button",{name:"Готово",exact:true}).click();
  await page.screenshot({path:"artifacts/mobile-regression-2026-08-10/transaction-edit-iphone-393.png",fullPage:false});
  await sheet.getByRole("button",{name:"Закрыть форму"}).click();await expect(page.getByRole("heading",{name:"Редактирование операции"})).toBeHidden();await expectOverlayReleased(page,initialScrollY);
});

test("вклад получает версию условий без переполнения на iPhone",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393"].includes(testInfo.project.name),"Проверка patch-формы вклада");
  await openProduct(page);
  await page.getByLabel("Название").fill("Тестовый вклад");
  await page.getByLabel("Сумма").fill("100000");
  await page.getByLabel("Ставка, %").fill("10");
  await page.getByRole("button",{name:"Создать",exact:true}).click();
  const depositRow=page.locator(".loan-product-row",{hasText:"Тестовый вклад"});
  await expect(depositRow).toBeVisible();
  await depositRow.click();
  await page.getByRole("button",{name:"Редактировать",exact:true}).click();
  const sheet=page.locator(".product-sheet").filter({has:page.getByRole("heading",{name:"Редактировать вклад",exact:true})});
  await expect(sheet).toBeVisible(); await expectNoPageOverflow(page);
  await page.getByLabel("Ставка, %").fill("14");
  await page.getByLabel("Дата применения изменений").click();
  const datePicker=page.locator(".finok-date-wheel-sheet"),dateColumns=datePicker.locator(".date-wheel-column");
  const selectEffectiveDate=async(column:number,label:string)=>{const option=dateColumns.nth(column).getByRole("option",{name:label,exact:true});await option.click();await page.waitForTimeout(450);await expect(option).toHaveAttribute("aria-selected","true")};
  await selectEffectiveDate(2,"2099");await selectEffectiveDate(1,"сентября");await selectEffectiveDate(0,"1");await datePicker.getByRole("button",{name:"Готово",exact:true}).click();
  await page.getByRole("button",{name:"Сохранить изменения",exact:true}).click();
  await expect.poll(async()=>((await readFinokDeviceState(page))?.products.find(product=>product.name==="Тестовый вклад")?.termsChanges?.[0]?.effectiveFrom)).toBe("2099-09-01");
  const futureTerms=page.getByRole("heading",{name:"Будущие изменения условий",exact:true});
  await futureTerms.scrollIntoViewIfNeeded();
  await expect(futureTerms).toBeVisible();
  await expect(page.getByText(/С 01 сент\./)).toBeVisible();
  const widths=await page.evaluate(()=>{const detail=document.querySelector<HTMLElement>(".deposit-detail-screen");return {document:[document.documentElement.scrollWidth,document.documentElement.clientWidth],detail:detail?[detail.scrollWidth,detail.clientWidth]:[0,0]}});
  expect(widths.document[0]).toBeLessThanOrEqual(widths.document[1]); expect(widths.detail[0]).toBeLessThanOrEqual(widths.detail[1]);
});

test("компактный editor и Подробнее не переполняют iPhone",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393"].includes(testInfo.project.name),"Целевые размеры editor операции");
  await installTransactionDetailsFixture(page);await go(page,"Операции");
  for(const title of ["Зарплата","Большая семейная покупка","Перевод на наличные","Покупка евро"]){
    await page.locator(".transaction").filter({has:page.getByText(title,{exact:true})}).click();
    const sheet=page.locator(".transaction-editor-sheet");await expect(sheet).toBeVisible();await expectSheetLayout(page,sheet);await expectNoPageOverflow(page);
    const widths=await sheet.evaluate(node=>({scroll:node.scrollWidth,client:node.clientWidth}));expect(widths.scroll).toBe(widths.client);
    await sheet.getByLabel("Подробнее").click();await sheet.getByRole("button",{name:"Подробнее",exact:true}).click();await expect(sheet.getByRole("heading",{name:"Подробнее",exact:true}).last()).toBeVisible();await expect(sheet.getByText("История изменений",{exact:true})).toBeVisible();await sheet.getByRole("button",{name:/К редактированию/}).click();
    if(title==="Зарплата"){
      await expect(sheet.getByRole("button",{name:/Категория/})).toHaveCount(1);
      if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/transaction-details-2026-08-10/income-iphone-393.png",fullPage:false});
    }
    await sheet.getByRole("button",{name:"Закрыть форму"}).click();await expect(sheet).toBeHidden();
  }
});

test("технические поля изолированы в Подробнее, editor остаётся компактным",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-393","Расширенная проверка состояний editor");
  await installTransactionDetailsFixture(page);await go(page,"Операции");
  for(const title of ["Составная покупка","Комиссия банка","Импорт без категории","Возмещение"]){
    await page.locator(".transaction").filter({has:page.getByText(title,{exact:true})}).click();const sheet=page.locator(".transaction-editor-sheet");await expectSheetLayout(page,sheet);
    await expect(sheet.getByText("ID операции",{exact:true})).toHaveCount(0);
    await sheet.getByLabel("Подробнее").click();await sheet.getByRole("button",{name:"Подробнее",exact:true}).click();
    if(title==="Составная покупка")await expect(sheet.getByText("ID группы",{exact:true})).toBeVisible();
    if(title==="Комиссия банка")await expect(sheet.getByText("История изменений",{exact:true})).toBeVisible();
    if(title==="Импорт без категории"){
      await expect(sheet.getByText("moneyok",{exact:false})).toBeVisible();await expectSheetLayout(page,sheet);
    }
    await sheet.getByRole("button",{name:/К редактированию/}).click();
    await sheet.getByRole("button",{name:"Закрыть форму"}).click();
  }
});

test("чат занимает visual viewport и composer прилегает к нижнему краю",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильный чат");
  await go(page,"Настройки");await page.locator(".settings-section-list").getByRole("button",{name:/^Помощник/}).click();await expect(page.getByRole("heading",{name:"Помощник",exact:true})).toBeVisible();
  const viewport=page.viewportSize()!;const screen=await page.locator(".assistant-screen").boundingBox();const panel=await page.locator(".assistant-screen .chat-panel").boundingBox();const composer=await page.locator(".chat-input").boundingBox();
  expect(screen?.x).toBe(0);expect(screen?.width).toBe(viewport.width);expect(screen?.height).toBe(viewport.height);expect(panel?.x).toBe(0);expect(panel?.width).toBe(viewport.width);expect((composer?.y??0)+(composer?.height??0)).toBeGreaterThanOrEqual(viewport.height-1);
  await expect(page.locator(".sidebar")).toHaveCSS("visibility","hidden");
  const widths=await page.evaluate(()=>({document:[document.documentElement.scrollWidth,document.documentElement.clientWidth],chat:[document.querySelector<HTMLElement>(".assistant-screen")!.scrollWidth,document.querySelector<HTMLElement>(".assistant-screen")!.clientWidth]}));expect(widths.document[0]).toBe(widths.document[1]);expect(widths.chat[0]).toBe(widths.chat[1]);
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/mobile-ux/audit/after-chat-393.png",fullPage:false});
  await page.getByRole("textbox",{name:"Опишите операцию…"}).focus();await page.evaluate(()=>{document.documentElement.style.setProperty("--visual-viewport-height","520px");document.documentElement.classList.add("keyboard-open")});
  await expect.poll(async()=>{const box=await page.locator(".chat-input").boundingBox();return Math.round((box?.y??0)+(box?.height??0))}).toBe(520);
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/mobile-ux/audit/after-chat-keyboard-393.png",fullPage:false});
});

test("чат изолирует header и подтверждает удаление прямо внутри bubble",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393"].includes(testInfo.project.name),"Целевые размеры чата");
  await go(page,"Настройки");await page.locator(".settings-section-list").getByRole("button",{name:/^Помощник/}).click();
  const geometry=await page.evaluate(()=>{const content=document.querySelector<HTMLElement>(".content")!,header=document.querySelector<HTMLElement>(".assistant-screen .settings-screen-head")!,messages=document.querySelector<HTMLElement>(".assistant-screen .chat-messages")!;return{contentOverflow:getComputedStyle(content).overflowY,headerTouch:getComputedStyle(header).touchAction,messageOverflow:getComputedStyle(messages).overflowY}});
  expect(geometry).toEqual({contentOverflow:"hidden",headerTouch:"none",messageOverflow:"auto"});
  const input=page.getByRole("textbox",{name:"Опишите операцию…"});await input.fill("Тестовое сообщение для удаления");await input.press("Enter");
  const bubble=page.locator(".chat-bubble.outgoing").last();await expect(bubble).toContainText("Тестовое сообщение для удаления");await bubble.getByRole("button",{name:"Удалить сообщение"}).click();await expect(bubble).toContainText("Хотите удалить?");await expect(bubble.getByRole("button",{name:"Да",exact:true})).toBeVisible();await bubble.getByRole("button",{name:"Нет",exact:true}).click();await expect(bubble).toContainText("Тестовое сообщение для удаления");await bubble.getByRole("button",{name:"Удалить сообщение"}).click();await bubble.getByRole("button",{name:"Да",exact:true}).click();await expect(page.locator(".chat-bubble.outgoing",{hasText:"Тестовое сообщение для удаления"})).toHaveCount(0);
});

test("desktop 1280 и 1440 сохраняют layout без переполнения",async({page},testInfo)=>{
  test.skip(!testInfo.project.name.startsWith("desktop-"),"Desktop regression");
  const expectDesktopWidth = async () => {
    await expectNoPageOverflow(page);
    const layout = await page.locator(".app-shell").evaluate(root => ({
      availableWidth: document.documentElement.clientWidth,
      left: root.getBoundingClientRect().left,
      right: root.getBoundingClientRect().right,
      scrollWidth: root.scrollWidth,
      clientWidth: root.clientWidth
    }));
    expect(layout.left).toBeGreaterThanOrEqual(0);
    expect(layout.right).toBeLessThanOrEqual(layout.availableWidth);
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
  };
  await expect(page.locator(".desktop-nav")).toBeVisible();
  await expectDesktopWidth();
  await page.locator(".desktop-nav").getByRole("button",{name:"Деньги",exact:true}).click();await page.locator(".money-tabs").getByRole("button",{name:"Вклады",exact:true}).click();
  const opener=page.locator(".panel").filter({has:page.getByRole("heading",{name:"Вклады",exact:true})}).last().getByRole("button",{name:"Создать",exact:true});
  await opener.click();
  await expect(page.locator(".product-sheet")).toBeVisible();
  expect((await page.locator(".product-sheet").boundingBox())?.width).toBeLessThanOrEqual(620);
  await expectDesktopWidth();
  await page.keyboard.press("Escape");await expect(page.locator(".product-sheet")).toBeHidden();await expect(opener).toBeFocused();
});

test("кредитная карта получает versioned условия без mobile overflow",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393","desktop-1440"].includes(testInfo.project.name),"Кредитные условия на целевых размерах");
  if(testInfo.project.name==="desktop-1440")await page.getByRole("navigation",{name:"Основная навигация"}).getByRole("button",{name:"Деньги",exact:true}).click();else await go(page,"Деньги");
  await page.locator(".accounts-compact-summary").getByRole("button",{name:/Счёт/}).click();let sheet=page.locator(".account-form-sheet");await sheet.getByRole("radio",{name:"Кредитная карта",exact:true}).click();await sheet.getByLabel(/Название/).fill("E2E кредитная карта");await sheet.getByLabel("Начальный баланс").fill("-1000");await sheet.getByLabel("Кредитный лимит").fill("50000");await expectSheetLayout(page,sheet);await expectNoPageOverflow(page);await sheet.locator(".sheet-footer").getByRole("button",{name:"Создать счёт"}).click();
  await expect(page.getByText("E2E кредитная карта",{exact:true})).toBeVisible();await expect(page.getByText("Кредитная карта · RUB",{exact:true})).toBeVisible();await page.getByText("E2E кредитная карта",{exact:true}).click();await page.getByRole("button",{name:/Редактировать данные и условия/}).click();sheet=page.locator(".account-form-sheet");await sheet.getByLabel("Кредитный лимит").fill("60000");await sheet.locator(".sheet-footer").getByRole("button",{name:"Сохранить изменения"}).click();await expect(page.getByText("Доступно",{exact:true})).toBeVisible();await expectNoPageOverflow(page);if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/credit-products-stage3-2026-08-11/iphone-393-credit-card.png",fullPage:false});
});

test("долги показывают компактный список Loan-продуктов, а credit account остаётся в счетах",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393","desktop-1440"].includes(testInfo.project.name),"Целевые размеры долгов");
  const fixture={...seedState,accounts:[...seedState.accounts,{id:"credit-card",name:"Кредитка Сбер",type:"credit_card" as const,baseKind:"credit_card" as const,currency:"RUB",initialBalance:-24000,icon:"💳"}],products:[{id:"loan-detail",type:"loan" as const,name:"Кредит наличными",principal:500000,currency:"RUB",annualRate:15,interestFrequency:"monthly" as const,capitalization:"simple" as const,startDate:"2024-08-20",endDate:"2044-08-31",accountId:"card",events:[{id:"loan-payment",type:"loan_payment" as const,amount:210000,principalAmount:184708,interestAmount:25292,date:"2026-08-01",accountId:"card"}]}]};
  await installFinokDeviceState(page,fixture);
  await expect(page.getByRole("heading",{name:"Сегодня",exact:true})).toBeVisible();
  if(testInfo.project.name==="desktop-1440")await page.getByRole("navigation",{name:"Основная навигация"}).getByRole("button",{name:"Деньги",exact:true}).click();else await go(page,"Деньги");
  const creditCard=page.locator("[data-account-id='credit-card']");await expect(creditCard).toContainText("Кредитка Сбер");await expect(creditCard).toContainText("Кредитная карта · RUB");
  await page.locator(".money-tabs").getByRole("button",{name:"Долги",exact:true}).click();await expect(page.getByText("Кредитные счета",{exact:true})).toHaveCount(0);await expect(page.locator("[data-account-id='credit-card']")).toHaveCount(0);await expect(page.locator(".debt-summary")).toBeVisible();await expect(page.getByRole("heading",{name:"Общий график погашения",exact:true})).toBeVisible();
  const row=page.locator(".loan-product-row",{hasText:"Кредит наличными"});await expect(row).toContainText("315 292");await expect(row.getByRole("button")).toHaveCount(0);await expect(page.getByRole("button",{name:"Внести платёж",exact:true})).toHaveCount(0);await row.click();
  await expect(page.getByRole("heading",{name:/Кредит наличными/})).toBeVisible();await expect(page.getByText("Осталось выплатить",{exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"Внести платёж",exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"Погасить досрочно",exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"Начислить проценты",exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"Редактировать",exact:true})).toBeVisible();
  const detail=page.locator(".loan-detail-screen"),chart=detail.locator(".product-chart");await chart.dispatchEvent("pointerdown",{pointerId:7,clientX:12,clientY:300,button:0,pointerType:"touch"});await chart.dispatchEvent("pointermove",{pointerId:7,clientX:160,clientY:300,pointerType:"touch"});await expect(detail).not.toHaveClass(/is-edge-swiping/);await chart.dispatchEvent("pointerup",{pointerId:7,clientX:160,clientY:300,pointerType:"touch"});await expectNoPageOverflow(page);
});

test("вклады используют компактный список и открывают detail-view",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393"].includes(testInfo.project.name),"Целевые размеры вкладов");
  const fixture={...seedState,products:[{id:"deposit-detail",type:"deposit" as const,name:"Сбер Вклад",principal:50000,currency:"RUB",annualRate:12,interestFrequency:"monthly" as const,capitalization:"simple" as const,startDate:"2026-01-01",endDate:"2027-07-27",accountId:"card",events:[{id:"deposit-interest",type:"deposit_interest" as const,amount:2350,principalAmount:0,interestAmount:2350,date:"2026-08-01"}]}]};
  await installFinokDeviceState(page,fixture);await go(page,"Деньги");await page.locator(".money-tabs").getByRole("button",{name:"Вклады",exact:true}).click();
  await expect(page.locator(".product-card")).toHaveCount(0);await expect(page.getByText("Счета-вклады",{exact:true})).toHaveCount(0);await expect(page.getByText("Импортированные как счета",{exact:false})).toHaveCount(0);await expect(page.locator(".deposit-summary")).toBeVisible();await expect(page.locator(".deposit-summary")).toContainText("Вклады");await expect(page.locator(".deposit-summary")).toContainText("Общая сумма");await expect(page.locator(".deposit-summary")).toContainText("Начислено");await expect(page.getByRole("heading",{name:"Общий рост вкладов",exact:true})).toBeVisible();const row=page.locator(".loan-product-row",{hasText:"Сбер Вклад"});await expect(row).toBeVisible();await row.click();await expect(page.getByText("Сумма сейчас",{exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"Пополнить",exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"Начислить проценты",exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"Редактировать",exact:true})).toBeVisible();await expectNoPageOverflow(page);
});

test("большие суммы долгов остаются в summary, а удалённый кредит уходит в архив",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393"].includes(testInfo.project.name),"Целевые iPhone viewport");
  const fixture={...seedState,products:[{id:"loan-huge",type:"loan" as const,name:"Очень большой кредит",principal:99_999_999_999_999,currency:"RUB",annualRate:12,interestFrequency:"monthly" as const,capitalization:"simple" as const,startDate:"2026-01-01",endDate:"2046-01-01",accountId:"card",events:[]}]};
  await installFinokDeviceState(page,fixture);await go(page,"Деньги");await page.locator(".money-tabs").getByRole("button",{name:"Долги",exact:true}).click();
  const summary=page.locator(".debt-summary"),value=summary.locator(".summary-value").first();await expect(value).toHaveAttribute("title",/99[  ]999[  ]999/);await expect(value).toContainText(/трлн/);await expectNoPageOverflow(page);await expect(page.getByRole("heading",{name:"Общий график погашения",exact:true})).toBeVisible();
  const row=page.locator(".loan-product-row",{hasText:"Очень большой кредит"});await row.click();page.once("dialog",dialog=>dialog.accept("Тестовое удаление"));await page.getByText("Дополнительные действия",{exact:true}).click();const deleteButton=page.getByRole("button",{name:/Удалить кредит/});await deleteButton.scrollIntoViewIfNeeded();await expect(deleteButton).toBeVisible();await deleteButton.click();await expect(page.locator(".loan-product-row",{hasText:"Очень большой кредит"})).toHaveCount(0);await page.locator(".money-tabs").getByRole("button",{name:"Архив",exact:true}).click();const archived=page.locator(".archive-row",{hasText:"Очень большой кредит"});await expect(archived).toContainText("Удалён");await archived.getByRole("button",{name:"Восстановить",exact:true}).click();await expect(archived).toContainText("В архиве");await expect(archived).not.toContainText("Удалён");await archived.getByRole("button",{name:"Восстановить",exact:true}).click();await expect(archived).toHaveCount(0);await page.locator(".money-tabs").getByRole("button",{name:"Долги",exact:true}).click();await expect(page.locator(".loan-product-row",{hasText:"Очень большой кредит"})).toBeVisible();await expectNoPageOverflow(page);
});
