import { expect, test, type Page } from "@playwright/test";
import {expectClickable,expectFieldVisible,expectNoPageOverflow,expectOverlayReleased,expectSheetLayout} from "./mobileAssertions";
import {seedState} from "../src/lib/seed";

const mobileProjects=new Set(["iphone-375","iphone-390","iphone-393","iphone-430","iphone-landscape"]);

async function ready(page:Page){
  await page.goto("/");
  const onboarding=page.getByRole("heading",{name:"Начните со своих денег"});
  if(await onboarding.isVisible().catch(()=>false))await page.getByRole("button",{name:/Посмотреть демо/}).click();
  await expect(page.getByRole("heading",{name:"Сегодня",exact:true})).toBeVisible();
}

async function go(page:Page,name:"Сегодня"|"Операции"|"План"|"Деньги"|"Помощник"){
  await page.locator(".mobile-nav").getByRole("button",{name,exact:true}).click();
  await expect(page.getByRole("heading",{name:name==="Помощник"?"Ещё":name,exact:true}).first()).toBeVisible();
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
  await page.evaluate(async state=>{
    localStorage.clear();
    await new Promise<void>(resolve=>{const request=indexedDB.deleteDatabase("finok-device-v1");request.onsuccess=()=>resolve();request.onerror=()=>resolve();request.onblocked=()=>resolve()});
    localStorage.setItem("finok-state-v1",JSON.stringify(state));
  },fixture);
  await page.reload();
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
    for(const name of ["Операции","План","Деньги","Помощник","Сегодня"] as const){
      const button=page.locator(".mobile-nav").getByRole("button",{name,exact:true});
      const box=await button.boundingBox();expect(box).not.toBeNull();
      const hit=await page.evaluate(({x,y,label})=>{const target=document.elementFromPoint(x,y);return {label:(target?.closest("button")?.textContent??"").trim(),tag:target?.tagName??""}}, {x:(box?.x??0)+(box?.width??0)/2,y:(box?.y??0)+(box?.height??0)/2,label:name});
      expect(hit.label,`${name}: elementFromPoint=${hit.tag}`).toBe(name);
      await button.click();
      await expect(page.getByRole("heading",{name:name==="Помощник"?"Ещё":name,exact:true}).first()).toBeVisible();
      await content.evaluate((node,next)=>node.scrollTo(0,next==="down"?node.scrollHeight:0),direction);
    }
  }
  const geometry=await page.evaluate(()=>{const content=document.querySelector<HTMLElement>(".content")!;const nav=document.querySelector<HTMLElement>(".sidebar")!;return {paddingBottom:Number.parseFloat(getComputedStyle(content).paddingBottom),navHeight:nav.getBoundingClientRect().height,position:getComputedStyle(nav).position,z:Number(getComputedStyle(nav).zIndex),parentTransform:getComputedStyle(nav.parentElement!).transform}});
  expect(geometry.position).toBe("fixed");expect(geometry.z).toBeGreaterThan(20);expect(geometry.parentTransform).toBe("none");expect(geometry.paddingBottom).toBeGreaterThanOrEqual(geometry.navHeight);
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/mobile-ux/audit/after-nav-scroll-393.png",fullPage:false});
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

test("длинные разделы Ещё имеют один scroll-body и не теряют нижний контент",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильные полноэкранные разделы");
  await go(page,"Помощник");
  for(const section of ["Мои данные","Справочники","Внешний вид"] as const){
    await page.locator(".settings-section-list").getByRole("button",{name:new RegExp(`^${section}`)}).click();
    const screen=page.locator(".settings-section-screen").filter({has:page.getByRole("heading",{name:section,exact:true})});
    const body=screen.locator(":scope > .settings-section-content");
    await expect(body).toBeVisible();
    const scrollOwners=await screen.evaluate(node=>[...node.querySelectorAll<HTMLElement>(".settings-section-content,.chat-messages")].filter(item=>getComputedStyle(item).overflowY==="auto"||getComputedStyle(item).overflowY==="scroll").length);
    expect(scrollOwners).toBe(1);
    for(const top of [0,1,0,1,0,1])await body.evaluate((node,to)=>node.scrollTo(0,to?node.scrollHeight:0),top);
    const geometry=await body.evaluate(node=>({top:node.scrollTop,max:node.scrollHeight-node.clientHeight,lastBottom:node.lastElementChild?.getBoundingClientRect().bottom??0,bodyBottom:node.getBoundingClientRect().bottom}));
    expect(geometry.max).toBeGreaterThanOrEqual(0);expect(geometry.lastBottom).toBeLessThanOrEqual(geometry.bodyBottom+1);
    if(section==="Мои данные"){
      await body.locator(".legacy-import > summary").click();
      await body.evaluate(node=>node.scrollTo(0,node.scrollHeight));
      await expect(body.locator(".legacy-import")).toBeVisible();
      const importGeometry=await body.evaluate(node=>{const details=node.querySelector<HTMLElement>(".legacy-import")!,body=node.getBoundingClientRect();return {detailsBottom:details.getBoundingClientRect().bottom,bodyBottom:body.bottom}});
      expect(importGeometry.detailsBottom).toBeLessThanOrEqual(importGeometry.bodyBottom+1);
    }
    await screen.getByRole("button",{name:"Назад"}).click();
    await expect(screen).toBeHidden();
  }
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

test("форма операции сохраняет ширину, scroll и доступный footer во всех mobile viewport",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильная форма операции");
  const initialScrollY=await page.evaluate(()=>window.scrollY);
  await page.locator(".quick-add-accessory").click();await page.getByRole("button",{name:"Добавить расход",exact:true}).click();
  const sheet=page.locator(".mobile-sheet").filter({has:page.getByRole("heading",{name:"Новая операция"})});
  const body=sheet.locator(".sheet-body"),footer=sheet.locator(".sheet-footer"),save=footer.getByRole("button",{name:"Сохранить операцию"});
  await expectSheetLayout(page,sheet);await expectNoPageOverflow(page);await expectClickable(save,page);
  const chipRows=sheet.locator(".scrollable-chip-row");
  for(let index=0;index<await chipRows.count();index++)expect(await chipRows.nth(index).evaluate(node=>node.scrollWidth>=node.clientWidth)).toBe(true);
  const bodyScroll=await body.evaluate(node=>node.scrollTop);
  if(["iphone-390","iphone-393"].includes(testInfo.project.name))await page.screenshot({path:`artifacts/mobile-regression-2026-08-10/transaction-${testInfo.project.name}-chips-footer.png`,fullPage:false});
  await sheet.locator(".transaction-advanced summary").click();
  await expect.poll(()=>body.evaluate((node,before)=>node.scrollTop>=before,bodyScroll)).toBe(true);
  const comment=page.getByLabel("Комментарий");await comment.fill("Очень длинный комментарий для проверки переноса и стабильной ширины мобильной формы операции без горизонтального переполнения");await comment.focus();
  await page.evaluate(()=>{const viewport=window.visualViewport!;Object.defineProperty(viewport,"height",{configurable:true,value:Math.max(180,window.innerHeight-160)});viewport.dispatchEvent(new Event("resize"))});
  await expectFieldVisible(comment,body);await expectSheetLayout(page,sheet);await expectClickable(save,page);
  if(["iphone-390","iphone-393","iphone-landscape"].includes(testInfo.project.name))await page.screenshot({path:`artifacts/mobile-regression-2026-08-10/transaction-${testInfo.project.name}-keyboard-accordion.png`,fullPage:false});
  await page.evaluate(()=>{const viewport=window.visualViewport!;Object.defineProperty(viewport,"height",{configurable:true,value:window.innerHeight});viewport.dispatchEvent(new Event("resize"))});
  await page.getByRole("button",{name:"Закрыть форму"}).click();
  await expect(page.getByRole("heading",{name:"Сохранить как черновик?"})).toBeVisible();
  await page.getByRole("button",{name:"Удалить",exact:true}).click();
  await expectOverlayReleased(page,initialScrollY);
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
  await expect.poll(()=>page.evaluate(async()=>{const request=indexedDB.open("finok-device-v1",1);const db=await new Promise<IDBDatabase>((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});const state=await new Promise<any>((resolve,reject)=>{const read=db.transaction("state","readonly").objectStore("state").get("finance-state");read.onsuccess=()=>resolve(read.result);read.onerror=()=>reject(read.error)});return state?.accounts?.some((account:{name:string})=>account.name==="Мобильный счёт")??false})).toBe(true);
  await expect(opener).toBeFocused();
});

test("типы счетов, custom type и смена типа сохраняют account ID",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393","desktop-1440"].includes(testInfo.project.name),"Каноническая проверка типизации счетов");
  if(testInfo.project.name==="desktop-1440"){await page.getByRole("navigation",{name:"Основная навигация"}).getByRole("button",{name:"Деньги",exact:true}).click();await expect(page.getByRole("heading",{name:"Деньги",exact:true})).toBeVisible()}else await go(page,"Деньги");
  const opener=page.locator(".accounts-compact-summary").getByRole("button",{name:/Счёт/});
  await opener.click();let sheet=page.locator(".account-form-sheet");await sheet.getByRole("radio",{name:"Другой тип",exact:true}).click();await expect(sheet.getByTestId("custom-type-picker")).toBeVisible();await sheet.getByRole("button",{name:"Создать новый тип"}).click();await sheet.getByLabel("Название типа").fill("Семейный тип");await sheet.getByLabel("Финансовая природа").selectOption("asset");await sheet.getByRole("button",{name:"Добавить тип"}).click();await expect(sheet.getByRole("radio",{name:"Семейный тип",exact:true})).toHaveAttribute("aria-checked","true");await sheet.getByLabel(/Название/).fill("E2E custom");await sheet.getByLabel("Начальный баланс").fill("10");await sheet.locator(".sheet-footer").getByRole("button",{name:"Создать счёт"}).click();await expect(page.getByText("E2E custom",{exact:true})).toBeVisible();
  const card=page.locator("[data-account-id]",{hasText:"E2E custom"});const accountId=await card.getAttribute("data-account-id");expect(accountId).toBeTruthy();await card.click();await page.locator(".account-management > summary").click();await page.getByRole("button",{name:/Редактировать данные/}).click();sheet=page.locator(".account-form-sheet");await sheet.getByRole("radio",{name:"Кредитная карта",exact:true}).click();await expect(sheet.getByText("Что изменится",{exact:true})).toBeVisible();await expect(sheet.getByText("идентификатор счёта",{exact:true})).toBeVisible();if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/account-types-stage1-2026-08-10/iphone-393-type-change.png",fullPage:false});await sheet.locator(".sheet-footer").getByRole("button",{name:"Сохранить изменения"}).click();await page.getByRole("button",{name:"Назад"}).click();await page.locator(".money-tabs").getByRole("button",{name:"Долги",exact:true}).click();const moved=page.locator(`[data-account-id="${accountId}"]`);await expect(moved).toContainText("E2E custom");expect(await moved.getAttribute("data-account-id")).toBe(accountId);await expectNoPageOverflow(page);
});

test("история условий счёта применяет прошлую дату и отменяет будущее изменение",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393","desktop-1440"].includes(testInfo.project.name),"Условия счёта на целевых размерах");
  if(testInfo.project.name==="desktop-1440"){await page.getByRole("navigation",{name:"Основная навигация"}).getByRole("button",{name:"Деньги",exact:true}).click()}else await go(page,"Деньги");
  const opener=page.locator(".accounts-compact-summary").getByRole("button",{name:/Счёт/});await opener.click();let sheet=page.locator(".account-form-sheet");await sheet.getByRole("radio",{name:"Накопительный счёт",exact:true}).click();await sheet.getByLabel(/Название/).fill("E2E условия");await sheet.getByLabel("Начальный баланс").fill("1000");await sheet.locator(".sheet-footer").getByRole("button",{name:"Создать счёт"}).click();
  await page.getByText("E2E условия",{exact:true}).click();await page.locator(".account-management > summary").click();await page.getByRole("button",{name:/Редактировать условия/}).click();sheet=page.locator(".account-terms-sheet");const body=sheet.locator(".sheet-body");await expectSheetLayout(page,sheet);await expectNoPageOverflow(page);const rate=sheet.getByRole("textbox",{name:"Ставка, %"});await rate.focus();await expect(rate).toBeFocused();await expectFieldVisible(rate,body);await rate.fill("14");const past=await page.evaluate(()=>{const d=new Date();d.setDate(d.getDate()-2);return d.toISOString().slice(0,10)});const effectiveDate=sheet.getByLabel("Дата применения");await effectiveDate.fill(past);await expect(sheet.getByText(/Реальные операции изменены не будут/)).toBeVisible();await expect(sheet.getByText(/ставка: не задано → 14%/)).toBeVisible();await expectFieldVisible(effectiveDate,body);await expectClickable(sheet.locator(".sheet-footer").getByRole("button",{name:"Сохранить изменения"}),page);await sheet.locator(".sheet-footer").getByRole("button",{name:"Сохранить изменения"}).click();
  await expect(page.locator(".account-current-terms")).toContainText("14%");await page.getByText(/История условий/).click();await expect(page.getByText("Действует",{exact:true})).toBeVisible();await page.getByRole("button",{name:/Редактировать условия/}).click();sheet=page.locator(".account-terms-sheet");await sheet.getByRole("textbox",{name:"Ставка, %"}).fill("16");const future=await page.evaluate(()=>{const d=new Date();d.setDate(d.getDate()+30);return d.toISOString().slice(0,10)});await sheet.getByLabel("Дата применения").fill(future);await sheet.locator(".sheet-footer").getByRole("button",{name:"Сохранить изменения"}).click();await expect(page.locator(".account-current-terms")).toContainText("14%");const history=page.locator(".reconciliation-history").filter({hasText:"История условий"});await expect(history.getByText("Запланировано",{exact:true})).toBeVisible();await history.getByRole("button",{name:"Изменить"}).click();sheet=page.locator(".account-terms-sheet");await expect(sheet.getByRole("heading",{name:"Изменить запланированные условия"})).toBeVisible();await expect(sheet.getByRole("textbox",{name:"Ставка, %"})).toHaveValue("16");await sheet.getByRole("textbox",{name:"Ставка, %"}).fill("17");await sheet.locator(".sheet-footer").getByRole("button",{name:"Сохранить изменение"}).click();await expect(history).toContainText("14% → 17%");if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/account-terms-stage2-2026-08-11/iphone-393-history.png",fullPage:false});await history.getByRole("button",{name:"Отменить"}).click();await expect(history.getByText("Отменено",{exact:true})).toBeVisible();await expectNoPageOverflow(page);
});

test("детали и редактирование операции используют один sheet без двойного scroll",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-393","Каноническая проверка деталей и редактирования");
  const initialScrollY=await page.evaluate(()=>window.scrollY);
  await go(page,"Операции");await page.locator(".transaction").first().click();
  let sheet=page.locator(".mobile-sheet").filter({has:page.getByRole("heading",{name:"Детали операции"})});await expect(sheet).toBeVisible();await expectSheetLayout(page,sheet);await expectNoPageOverflow(page);
  await sheet.getByRole("button",{name:"Редактировать"}).click();
  sheet=page.locator(".mobile-sheet").filter({has:page.getByRole("heading",{name:"Редактировать операцию"})});await expect(sheet).toBeVisible();await expectSheetLayout(page,sheet);
  await page.screenshot({path:"artifacts/mobile-regression-2026-08-10/transaction-edit-iphone-393.png",fullPage:false});
  await sheet.getByRole("button",{name:"Закрыть форму"}).click();await expect(page.getByRole("heading",{name:"Редактировать операцию"})).toBeHidden();await expectOverlayReleased(page,initialScrollY);
});

test("вклад получает версию условий без переполнения на iPhone",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393"].includes(testInfo.project.name),"Проверка patch-формы вклада");
  await openProduct(page);
  await page.getByLabel("Название").fill("Тестовый вклад");
  await page.getByLabel("Сумма").fill("100000");
  await page.getByLabel("Ставка, %").fill("10");
  await page.getByRole("button",{name:"Создать",exact:true}).click();
  await expect(page.locator(".product-card").getByText("Тестовый вклад",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Редактировать данные",exact:true}).click();
  const sheet=page.locator(".product-sheet").filter({has:page.getByRole("heading",{name:"Редактировать вклад",exact:true})});
  await expect(sheet).toBeVisible(); await expectNoPageOverflow(page);
  await page.getByLabel("Ставка, %").fill("14");
  await page.getByLabel("Дата применения изменений").fill("2099-09-01");
  await page.getByRole("button",{name:"Сохранить изменения",exact:true}).click();
  await expect(page.getByText(/Запланировано с/)).toBeVisible();
  const widths=await page.evaluate(()=>{const sheet=document.querySelector<HTMLElement>(".product-sheet");return {document:[document.documentElement.scrollWidth,document.documentElement.clientWidth],sheet:sheet?[sheet.scrollWidth,sheet.clientWidth]:[0,0]}});
  expect(widths.document[0]).toBeLessThanOrEqual(widths.document[1]); expect(widths.sheet[0]).toBeLessThanOrEqual(widths.sheet[1]);
});

test("компактные детали дохода, расхода и переводов не переполняют iPhone",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393"].includes(testInfo.project.name),"Целевые размеры деталей операции");
  await installTransactionDetailsFixture(page);await go(page,"Операции");
  for(const title of ["Зарплата","Большая семейная покупка","Перевод на наличные","Покупка евро"]){
    await page.locator(".transaction").filter({has:page.getByText(title,{exact:true})}).click();
    const sheet=page.locator(".detail-modal");await expect(sheet).toBeVisible();await expectSheetLayout(page,sheet);await expectNoPageOverflow(page);
    const widths=await sheet.evaluate(node=>({scroll:node.scrollWidth,client:node.clientWidth}));expect(widths.scroll).toBe(widths.client);
    await expect(sheet.locator(".detail-more")).not.toHaveAttribute("open","");
    await expectClickable(sheet.getByRole("button",{name:"Редактировать"}),page);
    await sheet.getByLabel("Дополнительные действия").click();await expect(sheet.getByRole("button",{name:"Удалить"})).toBeVisible();await expectSheetLayout(page,sheet);await sheet.getByLabel("Дополнительные действия").click();
    if(title==="Зарплата"){
      await expect(sheet.getByText("Категория",{exact:true})).toHaveCount(0);
      await expect(sheet.getByText(/авг.*2026/)).toHaveCount(1);
      if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/transaction-details-2026-08-10/income-iphone-393.png",fullPage:false});
    }
    if(title==="Большая семейная покупка")await expect(sheet.getByText(/Очень длинный комментарий/)).toBeVisible();
    if(title==="Покупка евро")await expect(sheet.getByText("Курс перевода",{exact:true})).toBeVisible();
    await sheet.getByRole("button",{name:"Закрыть форму"}).click();await expect(sheet).toBeHidden();
  }
});

test("accordion изолирует импортные и технические поля, а основные состояния остаются компактными",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-393","Расширенная проверка состояний деталей");
  await installTransactionDetailsFixture(page);await go(page,"Операции");
  for(const title of ["Составная покупка","Комиссия банка","Импорт без категории","Возмещение"]){
    await page.locator(".transaction").filter({has:page.getByText(title,{exact:true})}).click();const sheet=page.locator(".detail-modal");await expectSheetLayout(page,sheet);
    if(title==="Составная покупка")await expect(sheet.getByRole("heading",{name:"Состав операции"})).toBeVisible();
    if(title==="Комиссия банка")await expect(sheet.getByText("Комиссия за перевод",{exact:true})).toBeVisible();
    if(title==="Импорт без категории"){
      await expect(sheet.getByText("Без категории",{exact:true})).toBeVisible();
      await sheet.locator(".detail-more > summary").click();await expect(sheet.getByText("money-ok-export.csv",{exact:true})).toBeVisible();await expect(sheet.getByText("moneyok:record:42",{exact:true})).toBeVisible();await expectSheetLayout(page,sheet);
    }
    if(title==="Возмещение")await expect(sheet.getByText("Связанный расход",{exact:true})).toBeVisible();
    await sheet.getByRole("button",{name:"Закрыть форму"}).click();
  }
});

test("чат занимает visual viewport и composer прилегает к нижнему краю",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильный чат");
  await go(page,"Помощник");await page.locator(".settings-section-list").getByRole("button",{name:/^Помощник/}).click();await expect(page.getByRole("heading",{name:"Помощник",exact:true})).toBeVisible();
  const viewport=page.viewportSize()!;const screen=await page.locator(".assistant-screen").boundingBox();const panel=await page.locator(".assistant-screen .chat-panel").boundingBox();const composer=await page.locator(".chat-input").boundingBox();
  expect(screen?.x).toBe(0);expect(screen?.width).toBe(viewport.width);expect(screen?.height).toBe(viewport.height);expect(panel?.x).toBe(0);expect(panel?.width).toBe(viewport.width);expect((composer?.y??0)+(composer?.height??0)).toBeGreaterThanOrEqual(viewport.height-1);
  await expect(page.locator(".sidebar")).toHaveCSS("visibility","hidden");
  const widths=await page.evaluate(()=>({document:[document.documentElement.scrollWidth,document.documentElement.clientWidth],chat:[document.querySelector<HTMLElement>(".assistant-screen")!.scrollWidth,document.querySelector<HTMLElement>(".assistant-screen")!.clientWidth]}));expect(widths.document[0]).toBe(widths.document[1]);expect(widths.chat[0]).toBe(widths.chat[1]);
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/mobile-ux/audit/after-chat-393.png",fullPage:false});
  await page.getByRole("textbox",{name:"Опишите операцию…"}).focus();await page.evaluate(()=>{document.documentElement.style.setProperty("--visual-viewport-height","520px");document.documentElement.classList.add("keyboard-open")});
  await expect.poll(async()=>{const box=await page.locator(".chat-input").boundingBox();return Math.round((box?.y??0)+(box?.height??0))}).toBe(520);
  if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/mobile-ux/audit/after-chat-keyboard-393.png",fullPage:false});
});

test("desktop 1280 и 1440 сохраняют layout без переполнения",async({page},testInfo)=>{
  test.skip(!testInfo.project.name.startsWith("desktop-"),"Desktop regression");
  await expect(page.locator(".desktop-nav")).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBe(0);
  await page.locator(".desktop-nav").getByRole("button",{name:"Деньги",exact:true}).click();await page.locator(".money-tabs").getByRole("button",{name:"Вклады",exact:true}).click();
  const opener=page.locator(".panel").filter({has:page.getByRole("heading",{name:"Вклады",exact:true})}).last().getByRole("button",{name:"Создать",exact:true});
  await opener.click();
  await expect(page.locator(".product-sheet")).toBeVisible();expect((await page.locator(".product-sheet").boundingBox())?.width).toBeLessThanOrEqual(620);expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBe(0);
  await page.keyboard.press("Escape");await expect(page.locator(".product-sheet")).toBeHidden();await expect(opener).toBeFocused();
});

test("кредитная карта получает versioned условия без mobile overflow",async({page},testInfo)=>{
  test.skip(!["iphone-390","iphone-393","desktop-1440"].includes(testInfo.project.name),"Кредитные условия на целевых размерах");
  if(testInfo.project.name==="desktop-1440")await page.getByRole("navigation",{name:"Основная навигация"}).getByRole("button",{name:"Деньги",exact:true}).click();else await go(page,"Деньги");
  await page.locator(".accounts-compact-summary").getByRole("button",{name:/Счёт/}).click();let sheet=page.locator(".account-form-sheet");await sheet.getByRole("radio",{name:"Кредитная карта",exact:true}).click();await sheet.getByLabel(/Название/).fill("E2E кредитная карта");await sheet.getByLabel("Начальный баланс").fill("-1000");await sheet.getByLabel("Кредитный лимит").fill("50000");await expectSheetLayout(page,sheet);await expectNoPageOverflow(page);await sheet.locator(".sheet-footer").getByRole("button",{name:"Создать счёт"}).click();
  await page.locator(".money-tabs").getByRole("button",{name:"Долги",exact:true}).click();await page.getByText("E2E кредитная карта",{exact:true}).click();await page.locator(".account-management > summary").click();await page.getByRole("button",{name:/Редактировать условия/}).click();sheet=page.locator(".account-terms-sheet");await sheet.getByText("Условия кредитной карты",{exact:false}).first().click();await sheet.getByLabel("Кредитный лимит").last().fill("60000");await sheet.locator(".sheet-footer").getByRole("button",{name:"Сохранить изменения"}).click();await expect(page.getByText("Доступный лимит",{exact:true})).toBeVisible();await expectNoPageOverflow(page);if(testInfo.project.name==="iphone-393")await page.screenshot({path:"artifacts/credit-products-stage3-2026-08-11/iphone-393-credit-card.png",fullPage:false});
});
