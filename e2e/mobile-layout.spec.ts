import { expect, test, type Page } from "@playwright/test";
import {expectClickable,expectFieldVisible,expectNoPageOverflow,expectOverlayReleased,expectSheetLayout} from "./mobileAssertions";

const mobileProjects=new Set(["iphone-375","iphone-390","iphone-393","iphone-430","iphone-landscape"]);

async function ready(page:Page){
  await page.goto("/");
  const onboarding=page.getByRole("heading",{name:"Начните со своих денег"});
  if(await onboarding.isVisible().catch(()=>false))await page.getByRole("button",{name:/Посмотреть демо/}).click();
  await expect(page.getByRole("heading",{name:"Сегодня",exact:true})).toBeVisible();
}

async function go(page:Page,name:"Сегодня"|"Операции"|"План"|"Деньги"|"Ещё"){
  await page.locator(".mobile-nav").getByRole("button",{name,exact:true}).click();
  await expect(page.getByRole("heading",{name,exact:true}).first()).toBeVisible();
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
    for(const name of ["Операции","План","Деньги","Ещё","Сегодня"] as const){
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
  page.once("dialog",dialog=>dialog.accept());await page.getByRole("button",{name:"Закрыть форму"}).click();
  await expectOverlayReleased(page,initialScrollY);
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

test("чат занимает visual viewport и composer прилегает к нижнему краю",async({page},testInfo)=>{
  test.skip(!mobileProjects.has(testInfo.project.name),"Мобильный чат");
  await go(page,"Ещё");await page.getByRole("button",{name:/^Помощник/}).click();await expect(page.getByRole("heading",{name:"Помощник",exact:true})).toBeVisible();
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
