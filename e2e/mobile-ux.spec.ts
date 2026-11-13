import { expect, test, type Page } from "@playwright/test";

import {readFinokDeviceState} from "./finokDeviceState";

type PrimarySection="Сегодня"|"Операции"|"План"|"Деньги"|"Настройки";

async function ready(page:Page){
  await page.goto("/");
  const onboarding=page.getByRole("heading",{name:"Начните со своих денег"});
  if(await onboarding.isVisible().catch(()=>false))await page.getByRole("button",{name:/Посмотреть демо/}).click();
  await expect(page.getByRole("heading",{name:"Сегодня",exact:true})).toBeVisible();
  await expect.poll(async()=>(await readFinokDeviceState(page))?.dataMode).toBe("demo");
}

async function section(page:Page,name:PrimarySection){
  await page.locator(".mobile-nav").getByRole("button",{name,exact:true}).click({force:true});
  await expect(page.getByRole("heading",{name,exact:true}).first()).toBeVisible();
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
}

async function openSettings(page:Page){
  await section(page,"Настройки");
  await expect(page.getByRole("button",{name:/^Мои данные/})).toBeVisible();
}

async function quickOperation(page:Page,type:"Добавить расход"|"Добавить доход"|"Перевод"){
  await section(page,"Операции");
  await page.locator(".quick-add-accessory").click();
  await page.locator(".operation-type-segment").getByRole("button",{name:type==="Добавить расход"?"Расход":type==="Добавить доход"?"Доход":"Перевод",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Новая операция"})).toBeVisible();
}

async function createOperation(page:Page,type:"Добавить расход"|"Добавить доход"|"Перевод",amount:string){
  await quickOperation(page,type);
  await page.locator(".operation-amount input").fill(amount);
  if(type!=="Перевод")await page.locator(".quick-categories").getByRole("button",{name:type==="Добавить доход"?/Зарплата/:/Еда/}).click();
  await page.locator(".operation-save").click();
  await expect(page.getByRole("heading",{name:"Новая операция"})).toBeHidden();
}

async function openData(page:Page){
  await openSettings(page);
  await page.getByRole("button",{name:/^Мои данные/}).click();
  await expect(page.getByRole("heading",{name:"Мои данные",exact:true})).toBeVisible();
}

async function openForecast(page:Page){
  await section(page,"План");
  await page.locator(".plan-tabs").getByRole("button",{name:"Прогноз",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Прогноз баланса",exact:true})).toBeVisible();
}

async function createMonthlySubscription(page:Page,name="Тестовая подписка"){
  await section(page,"План");
  await page.locator(".plan-tabs").getByRole("button",{name:"Подписки",exact:true}).click();
  await page.getByRole("button",{name:/Добавить подписку/}).click();
  await page.locator('.forecast-bottom-sheet label:has-text("Повтор") select').selectOption("monthly");
  await page.getByLabel(/Сумма/).fill("799");
  await page.getByRole("button",{name:/Показать дополнительные/}).click();
  await page.getByLabel("Комментарий").fill(name);
  await page.getByRole("button",{name:"Сохранить прогноз"}).click();
  await expect(page.getByRole("button",{name:new RegExp(name)})).toBeVisible();
}

test("первый запуск не маскируется демо-данными",async({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Начните со своих денег"})).toBeVisible();
  await expect(page.getByRole("button",{name:/Импортировать данные/})).toBeVisible();
  await expect(page.getByRole("button",{name:/Добавить вручную/})).toBeVisible();
  await expect(page.getByRole("button",{name:/Посмотреть демо/})).toBeVisible();
});

test.describe("daily mobile flows",()=>{
  test.beforeEach(async({page},testInfo)=>{test.skip(testInfo.project.name.startsWith("desktop-")||testInfo.project.name==="iphone-landscape","Проверяется отдельным layout-набором");await ready(page)});

  test("переключает пять стабильных разделов и сохраняет новую IA",async({page})=>{
    await expect(page.locator(".mobile-nav > button")).toHaveCount(5);
    await expect(page.locator(".mobile-nav > button > span")).toHaveText(["Сегодня","Деньги","План","Операции","Настройки"]);
    for(const [name,heading] of [["Операции","Операции"],["План","План"],["Деньги","Деньги"],["Настройки","Настройки"],["Сегодня","Сегодня"]] as const){
      await section(page,name);await expect(page.getByRole("heading",{name:heading,exact:true}).first()).toBeVisible();
    }
    await expect(page.getByText("Демо-данные",{exact:true})).toBeVisible();
  });

  test("в Плане нет подвкладки Бюджет",async({page})=>{
    await section(page,"План");
    await expect(page.locator(".plan-tabs").getByRole("button",{name:"Бюджет",exact:true})).toHaveCount(0);
    await expect(page.locator(".plan-tabs").getByRole("button",{name:"Прогноз",exact:true})).toBeVisible();
    await expect(page.locator(".plan-tabs").getByRole("button",{name:"Ближайшее",exact:true})).toHaveCount(0);
    await expect(page.locator(".plan-tabs").getByRole("button",{name:"Подписки",exact:true})).toBeVisible();
    await expect(page.locator(".plan-tabs").getByRole("button",{name:"Цели",exact:true})).toBeVisible();
  });

  test("показывает быстрое добавление только в контексте операций",async({page})=>{
    const quickAdd=page.locator(".quick-add-accessory");
    await expect(quickAdd).toHaveCount(0);
    await section(page,"Операции");await expect(quickAdd).toBeVisible();
    await quickAdd.click();
    await expect(page.getByRole("heading",{name:"Новая операция"})).toBeVisible();
    await expect(page.getByRole("button",{name:"Расход",exact:true})).toBeVisible();
    await expect(page.getByRole("button",{name:"Доход",exact:true})).toBeVisible();
    await expect(page.getByRole("button",{name:"Перевод",exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Закрыть форму"}).click();
    await expect(page.getByRole("heading",{name:"Новая операция"})).toBeHidden();
    for(const name of ["План","Деньги","Настройки"] as const){await section(page,name);await expect(quickAdd).toHaveCount(0)}
  });

  test("сохраняет старые URL через compatibility redirect",async({page})=>{
    await page.goto("/accounts");await expect(page).toHaveURL(/#money$/);await expect(page.getByRole("heading",{name:"Деньги",exact:true})).toBeVisible();
    await page.goto("/forecast");await expect(page).toHaveURL(/#forecast$/);await expect(page.getByRole("heading",{name:"Прогноз баланса",exact:true})).toBeVisible();
  });

  test("открывает и закрывает одноручный bottom sheet жестом",async({page})=>{
    await section(page,"Операции");
    await page.locator(".quick-add-accessory").click();
    const sheet=page.locator(".bottom-sheet");await expect(sheet).toBeVisible();
    const handle=page.locator(".bottom-sheet-handle");
    // The handle moves during opening and snap-back. Await its real hit target
    // before reading coordinates; clearing --sheet-drag does not end CSS motion.
    const drag=async(distance:number)=>{await handle.click({trial:true});const box=(await handle.boundingBox())!;const x=box.x+box.width/2,y=box.y+box.height/2;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y+distance,{steps:6});await page.mouse.up()};
    await drag(42);await expect(sheet).toBeVisible();
    await expect.poll(()=>sheet.evaluate(node=>node.style.getPropertyValue("--sheet-drag"))).toBe("");
    await drag(130);
    await expect(sheet).toBeHidden();
  });

  test("возвращается из деталей счёта edge-swipe жестом",async({page})=>{
    await section(page,"Деньги");
    await page.locator(".account-card.compact").first().click();
    const detail=page.locator(".account-detail-screen");await expect(detail).toBeVisible();
    await detail.dispatchEvent("pointerdown",{pointerId:11,button:0,clientX:10,clientY:320});
    await detail.dispatchEvent("pointermove",{pointerId:11,button:0,clientX:135,clientY:325});
    await detail.dispatchEvent("pointerup",{pointerId:11,button:0,clientX:135,clientY:325});
    await expect(detail).toBeHidden();await expect(page.getByRole("heading",{name:"Деньги",exact:true})).toBeVisible();
  });

  test("создаёт расход, доход и перевод из одного действия",async({page})=>{
    await createOperation(page,"Добавить расход","950");
    await createOperation(page,"Добавить доход","2500");
    await createOperation(page,"Перевод","700");
    await section(page,"Операции");
    await expect(page.locator(".transactions")).toContainText("950");
    await expect(page.locator(".transactions")).toContainText("2 500");
  });

  test("не создаёт дубль при двойном нажатии",async({page})=>{
    await quickOperation(page,"Добавить расход");
    await page.locator(".operation-amount input").fill("777");await page.locator(".quick-categories").getByRole("button",{name:/Еда/}).click();
    await page.locator(".operation-save").dblclick();await section(page,"Операции");
    await expect(page.locator(".transaction").filter({hasText:"777"})).toHaveCount(1);
  });

  test("предлагает установку PWA только после первой сохранённой ценности",async({page})=>{
    await expect(page.locator(".iphone-install-banner")).toBeHidden();
    await createOperation(page,"Добавить расход","419");
    await expect(page.locator(".iphone-install-banner")).toBeVisible();
  });

  test("защищает несохранённую форму",async({page})=>{
    await quickOperation(page,"Добавить расход");await page.locator(".operation-amount input").fill("123");
    await page.getByRole("button",{name:"Закрыть форму"}).click();
    await expect(page.getByRole("heading",{name:"Сохранить как черновик?"})).toBeVisible();
    await page.getByRole("button",{name:"Продолжить редактирование"}).click();
    await expect(page.getByRole("heading",{name:"Новая операция"})).toBeVisible();
    await page.getByRole("button",{name:"Закрыть форму"}).click();
    await page.getByRole("button",{name:"Удалить",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Новая операция"})).toBeHidden();
  });

  test("ищет операции и применяет фильтры",async({page})=>{
    await section(page,"Операции");await page.getByLabel("Поиск операций").fill("Аванс");await expect(page.getByText("Аванс")).toBeVisible();
    await page.getByRole("button",{name:/Фильтры/}).click();await page.getByLabel("Тип").selectOption("income");await page.getByRole("button",{name:"Применить"}).click();
    await expect(page.locator(".active-filter-chips")).toContainText("Доход");
  });

  test("настраивает аналитику Сегодня на втором уровне",async({page})=>{
    await page.getByText("Подробная аналитика",{exact:true}).click();
    await page.getByRole("button",{name:"Расширенные фильтры"}).click();await expect(page.getByRole("heading",{name:"Фильтры обзора"})).toBeVisible();
    await page.getByLabel("Счёт").selectOption("card");await page.getByRole("button",{name:"Применить"}).click();await expect(page.locator(".overview-active-chips")).toContainText("Основная карта");
    await page.getByRole("button",{name:"Настроить разделы Обзора"}).click();await expect(page.getByText("Графики",{exact:true}).first()).toBeVisible();
  });

  test("создаёт счёт и открывает подробности",async({page})=>{
    await section(page,"Деньги");await page.locator(".accounts-compact-summary").getByRole("button",{name:/Счёт/}).click();
    await page.getByLabel(/Название/).fill("Счёт для теста");await page.getByLabel(/Начальный баланс/).fill("15000");await page.getByRole("button",{name:"Создать счёт"}).click();
    await page.getByRole("button",{name:/Счёт для теста/}).click();await expect(page.getByText("Текущий баланс")).toBeVisible();
  });

  test("покупает актив и открывает его карточку",async({page})=>{
    await section(page,"Деньги");await page.locator(".money-tabs").getByRole("button",{name:"Инвестиции"}).click();await page.getByRole("button",{name:/Купить/}).first().click();
    await page.getByLabel(/Название/).fill("Тестовый актив");await page.getByLabel(/Сумма покупки/).fill("10000");await page.getByRole("button",{name:"Сохранить покупку"}).click();
    await page.getByRole("button",{name:"Активы",exact:true}).click();await page.locator(".portfolio-card").filter({hasText:"Тестовый актив"}).click();await expect(page.getByText("Ключевые показатели")).toBeVisible();
  });

  test("создаёт прогноз и подтверждает ожидаемое событие",async({page})=>{
    await openForecast(page);await page.getByRole("button",{name:/Создать/}).first().click();await page.getByLabel(/Сумма/).fill("1200");
    await page.getByRole("button",{name:/Показать дополнительные/}).click();await page.getByLabel("Комментарий").fill("E2E подтверждение прогноза");await page.getByRole("button",{name:"Сохранить прогноз"}).click();
    const event=page.locator(".forecast-event").filter({hasText:"E2E подтверждение прогноза"});await event.getByRole("button",{name:/Подтвердить/}).click();
    await expect.poll(async()=>{const state=(await readFinokDeviceState(page))!;const forecast=state.forecasts.find(f=>f.comment==="E2E подтверждение прогноза");const action=forecast?.occurrenceActions?.find(a=>a.action==="completed");return state.transactions.filter(t=>t.id===action?.transactionId&&t.amount===1200).length}).toBe(1);
    await expect(event.getByRole("button",{name:/Подтвердить/})).toHaveCount(0);
  });

  test("показывает и редактирует подписку прямо в Плане",async({page})=>{
    await createMonthlySubscription(page);await page.getByRole("button",{name:/Тестовая подписка/}).click();await page.getByLabel(/Название/).fill("Подписка обновлена");await page.getByRole("button",{name:"Сохранить изменения"}).click();await expect(page.getByRole("button",{name:/Подписка обновлена/})).toBeVisible();
  });

  test("экспортирует CSV из группы Мои данные",async({page})=>{
    await openData(page);const downloadPromise=page.waitForEvent("download");await page.getByRole("button",{name:"Экспортировать CSV"}).click();expect((await downloadPromise).suggestedFilename()).toMatch(/\.csv$/);
  });

  test("проверяет, записывает и откатывает batch импорта",async({page})=>{
    await openData(page);const wizard=page.getByTestId("smart-import-wizard");await wizard.locator('input[type="file"]').setInputFiles({name:"playwright-expenses.csv",mimeType:"text/csv",buffer:Buffer.from("Дата;Сумма;Счёт;Категория;Тип;Валюта\n2026-07-20;-321;Основная карта;Еда;Расход;RUB")});
    await expect(wizard.getByText("Сопоставление колонок")).toBeVisible();await wizard.getByRole("button",{name:"Показать результат"}).click();await expect(wizard.getByText("Запишутся только готовые элементы")).toBeVisible();await wizard.getByRole("button",{name:/Подтвердить импорт/}).click();await expect(wizard.getByRole("heading",{name:"Готово"})).toBeVisible();
    await wizard.getByText(/История импортов/).click();page.once("dialog",dialog=>dialog.accept());await wizard.getByRole("button",{name:"Откатить"}).click();await expect(wizard.getByText(/отменён/).first()).toBeVisible();
  });

  test("группирует одинаковые неоднозначности и не создаёт тупиков",async({page},testInfo)=>{
    test.skip(testInfo.project.name!=="iphone-393","Каноническая проверка умного импорта");await openData(page);const wizard=page.getByTestId("smart-import-wizard");await wizard.locator('input[type="file"]').setInputFiles({name:"grouped.csv",mimeType:"text/csv",buffer:Buffer.from("Дата;Сумма;Счёт;Категория;Тип;Валюта\n14.06.2026;-350;Семейный;Кофе навынос;Расход;RUB\n15.06.2026;-420;Семейный;Кофе навынос;Расход;RUB")});
    await wizard.getByRole("button",{name:"Показать результат"}).click();await expect(wizard.getByRole("heading",{name:"Что получится после импорта"})).toBeVisible();await expect(wizard.getByText(/Автоматически исправлено/)).toBeVisible();await wizard.locator(".import-decisions>details").filter({hasText:"Счета"}).locator("summary").first().click();await expect(wizard.getByText("2 похожих строк").first()).toBeVisible();await page.screenshot({path:"artifacts/mobile-ux/after/smart-import-review-393.png",fullPage:false});
    await wizard.getByRole("button",{name:"Выбрать тип счёта"}).click();await expect(page.getByRole("heading",{name:"Тип счёта"})).toBeVisible();await page.getByRole("button",{name:/Не уверен/}).click();
    await wizard.locator(".import-decisions>details").filter({hasText:"Категории"}).locator("summary").first().click();await wizard.getByRole("button",{name:/Импортировать без категории/}).click();await wizard.getByRole("button",{name:/Применить к 2 строкам/}).click();await expect(wizard.getByText("Нужны решения")).toBeHidden();await expect(wizard.getByRole("button",{name:/Подтвердить импорт/})).toBeEnabled();
  });

  test("не допускает горизонтальный overflow во всех основных разделах",async({page})=>{
    for(const name of ["Сегодня","Операции","План","Деньги","Настройки"] as const){await section(page,name);expect(await page.evaluate(()=>{const content=document.querySelector<HTMLElement>(".content");return Math.max(document.documentElement.scrollWidth-document.documentElement.clientWidth,(content?.scrollWidth??0)-(content?.clientWidth??0))}),`${name} overflow`).toBeLessThanOrEqual(1)}
  });

  test("сохраняет scroll вкладок и освобождает место при клавиатуре",async({page})=>{
    await page.getByText("Подробная аналитика",{exact:true}).click();
    const content=page.locator(".content");await content.evaluate(node=>node.scrollTo(0,Math.min(420,node.scrollHeight-node.clientHeight)));
    const saved=await content.evaluate(node=>node.scrollTop);expect(saved).toBeGreaterThan(20);
    await section(page,"Операции");await section(page,"Сегодня");await expect.poll(()=>content.evaluate(node=>node.scrollTop)).toBeGreaterThan(saved-2);
    await section(page,"Настройки");await page.locator(".settings-section-list").getByRole("button",{name:/^Помощник/}).click();await page.getByRole("textbox",{name:"Опишите операцию…"}).focus();
    await page.evaluate(()=>document.documentElement.classList.add("keyboard-open"));
    await expect(page.locator(".quick-add-accessory")).toHaveCount(0);
    const composer=await page.locator(".chat-input").boundingBox();expect(composer).not.toBeNull();expect((composer?.y??0)+(composer?.height??0)).toBeLessThanOrEqual(page.viewportSize()!.height+1);
  });
});

test("уважает reduced motion",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-393","Каноническая мобильная проверка");await page.emulateMedia({reducedMotion:"reduce"});await ready(page);await section(page,"Операции");await page.locator(".quick-add-accessory").click();
  const duration=await page.locator(".bottom-sheet").evaluate(element=>Number.parseFloat(getComputedStyle(element).transitionDuration));expect(duration).toBeLessThanOrEqual(.001);
});

test("снимает новую IA и ключевые формы",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-393","Один канонический набор");await ready(page);const shot=async(name:string)=>{await page.evaluate(()=>{window.scrollTo(0,0);document.querySelector<HTMLElement>(".content")?.scrollTo(0,0)});await page.screenshot({path:`artifacts/mobile-ux/after/${name}.png`,fullPage:false})};
  await shot("today-393");await section(page,"Операции");await shot("operations-393");await page.locator(".quick-add-accessory").click();await shot("quick-add-393");await expect(page.getByRole("heading",{name:"Новая операция"})).toBeVisible();await shot("transaction-form-393");await page.getByRole("button",{name:"Закрыть форму"}).click();
  await section(page,"План");await shot("plan-393");await page.locator(".plan-tabs").getByRole("button",{name:"Подписки"}).click();await shot("subscriptions-393");await page.locator(".plan-tabs").getByRole("button",{name:"Прогноз"}).click();await shot("forecast-393");
  await section(page,"Деньги");await shot("money-accounts-393");await page.locator(".money-tabs").getByRole("button",{name:"Долги"}).click();await shot("money-debts-393");await page.locator(".money-tabs").getByRole("button",{name:"Инвестиции"}).click();await shot("investments-393");
  await openSettings(page);await shot("more-393");await page.locator(".settings-section-list").getByRole("button",{name:/^Помощник/}).click();await shot("assistant-393");await page.getByRole("button",{name:/Назад/}).first().click();await page.getByRole("button",{name:/^Мои данные/}).click();await shot("data-393");
});

test("проверяет desktop 1440 без регрессии",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="desktop-1440","Desktop-only");await ready(page);await expect(page.locator(".desktop-nav")).toBeVisible();
  for(const name of ["Операции","План","Деньги","Настройки","Сегодня"] as const)await page.locator(".desktop-nav").getByRole("button",{name}).click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);await page.screenshot({path:"artifacts/mobile-ux/after/desktop-1440.png",fullPage:true});
});
