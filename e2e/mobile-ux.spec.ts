import { expect, test, type Page } from "@playwright/test";

async function ready(page:Page){
  await page.goto("/");
  await page.addStyleTag({content:"nextjs-portal{display:none !important}"});
  await expect(page.getByRole("heading",{name:"Обзор"})).toBeVisible();
}

async function mobileSection(page:Page,name:"Обзор"|"Счета"|"Операции"|"Чат"|"Настройки"){
  await page.locator(".mobile-nav").getByRole("button",{name,exact:true}).click({force:true});
}

async function openOperation(page:Page){
  await mobileSection(page,"Операции");
  await page.locator(".app-header").getByRole("button",{name:"Операция"}).click();
  await expect(page.getByRole("heading",{name:"Новая операция"})).toBeVisible();
}

async function createOperation(page:Page,type:"Расход"|"Доход"|"Перевод",amount:string){
  await openOperation(page);
  await page.locator(".segmented").getByRole("button",{name:type,exact:true}).click();
  if(type==="Перевод"){
    await page.getByLabel(/Сумма списания/).fill(amount);
  }else{
    await page.getByLabel("Категория").selectOption(type==="Доход"?"salary":"food");
    await page.getByLabel("Сумма операции").fill(amount);
  }
  await page.getByRole("button",{name:"Сохранить операцию"}).click();
  await expect(page.getByRole("heading",{name:"Новая операция"})).toBeHidden();
}

async function openForecast(page:Page){
  await mobileSection(page,"Операции");
  await page.locator(".operation-hub-tabs").getByRole("button",{name:"Прогноз"}).click();
  await expect(page.getByRole("heading",{name:"Прогноз",exact:true})).toBeVisible();
}

async function createMonthlySubscription(page:Page,name="Тестовая подписка"){
  await openForecast(page);
  await page.getByRole("button",{name:/Создать/}).click();
  await page.getByLabel(/Повтор/).selectOption("monthly");
  await page.getByLabel(/Сумма/).fill("799");
  await page.getByRole("button",{name:/Показать дополнительные/}).click();
  await page.getByLabel("Комментарий").fill(name);
  await page.getByRole("button",{name:"Сохранить прогноз"}).click();
  await page.getByRole("button",{name:"Подписки",exact:true}).click();
  await expect(page.getByRole("button",{name:new RegExp(name)})).toBeVisible();
}

test.describe("mobile navigation and core flows",()=>{
  test.beforeEach(async({page},testInfo)=>{test.skip(testInfo.project.name==="desktop-1440","Mobile interaction suite");await ready(page)});

  test("switches all main sections through five-item navigation",async({page})=>{
    await expect(page.locator(".mobile-nav > button")).toHaveCount(5);
    await mobileSection(page,"Счета");
    await expect(page.getByRole("heading",{name:"Счета",exact:true})).toBeVisible();
    await mobileSection(page,"Операции");
    await expect(page.getByRole("heading",{name:"Операции",exact:true})).toBeVisible();
    await mobileSection(page,"Чат");
    await expect(page.getByRole("heading",{name:"Чат",exact:true})).toBeVisible();
    await openForecast(page);
    await mobileSection(page,"Настройки");
    await expect(page.getByRole("heading",{name:"Настройки"})).toBeVisible();
  });

  test("exports CSV from data and security settings",async({page})=>{
    await mobileSection(page,"Настройки");
    await page.getByRole("button",{name:/Данные и безопасность/}).click();
    await expect(page.getByRole("heading",{name:"Данные и безопасность"})).toBeVisible();
    const downloadPromise=page.waitForEvent("download");
    await page.getByRole("button",{name:"Экспортировать CSV"}).click();
    const download=await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.csv$/);
  });

  test("previews, commits and rolls back a smart import batch",async({page})=>{
    await mobileSection(page,"Настройки");await page.getByRole("button",{name:/Данные и безопасность/}).click();const wizard=page.getByTestId("smart-import-wizard");
    await wizard.locator('input[type="file"]').setInputFiles({name:"playwright-expenses.csv",mimeType:"text/csv",buffer:Buffer.from("Дата;Сумма;Счёт;Категория;Тип;Валюта\n2026-07-20;-321;Основная карта;Еда;Расход;RUB")});
    await expect(wizard.getByText("Сопоставьте колонки")).toBeVisible();await wizard.getByRole("button",{name:"Продолжить"}).click();await expect(wizard.getByText("Будут записаны только проверенные элементы")).toBeVisible();await wizard.getByRole("button",{name:"Подтвердить импорт"}).click();await expect(wizard.getByRole("heading",{name:"Готово"})).toBeVisible();
    await wizard.getByText(/История импортов/).click();page.once("dialog",dialog=>dialog.accept());await wizard.getByRole("button",{name:"Откатить"}).click();await expect(wizard.getByText(/отменён/).first()).toBeVisible();
  });

  test("opens and applies overview filters",async({page})=>{
    await page.getByRole("button",{name:"Расширенные фильтры"}).click();
    await expect(page.getByRole("heading",{name:"Фильтры обзора"})).toBeVisible();
    await page.getByLabel("Счёт").selectOption("card");
    await page.getByLabel("Категория").selectOption("food");
    await page.getByRole("button",{name:"Применить"}).click();
    await expect(page.locator(".overview-active-chips").getByRole("button",{name:/Основная карта/})).toBeVisible();
    await expect(page.locator(".overview-active-chips").getByRole("button",{name:/Еда/})).toBeVisible();
  });

  test("changes overview block visibility",async({page})=>{
    await page.getByRole("button",{name:"Настроить разделы Обзора"}).click();
    await page.getByText("Графики",{exact:true}).first().click();
    const checkbox=page.locator(".overview-bottom-sheet .setting-row input").first();
    const before=await checkbox.isChecked();
    await checkbox.setChecked(!before,{force:true});
    await expect(checkbox).toBeChecked({checked:!before});
  });

  test("creates an account and opens its details",async({page})=>{
    await mobileSection(page,"Счета");
    await page.locator(".accounts-compact-summary").getByRole("button",{name:/Счёт/}).click();
    await page.getByLabel(/Название/).fill("Счёт для теста");
    await page.getByLabel(/Начальный баланс/).fill("15000");
    await page.getByRole("button",{name:"Создать счёт"}).click();
    await page.getByRole("button",{name:/Счёт для теста/}).click();
    await expect(page.getByText("Текущий баланс")).toBeVisible();
    await expect(page.getByRole("button",{name:/Расход/})).toBeVisible();
  });

  test("creates expense",async({page})=>{await createOperation(page,"Расход","950")});
  test("creates income",async({page})=>{await createOperation(page,"Доход","2500")});
  test("creates transfer",async({page})=>{await createOperation(page,"Перевод","700")});

  test("keeps dirty operation form until close is confirmed",async({page})=>{
    await openOperation(page);
    await page.getByText("Дополнительные параметры",{exact:false}).click();
    await page.getByLabel(/Название/).fill("Несохранённый черновик");
    page.once("dialog",dialog=>dialog.dismiss());
    await page.getByRole("button",{name:"Закрыть форму"}).click();
    await expect(page.getByRole("heading",{name:"Новая операция"})).toBeVisible();
    page.once("dialog",dialog=>dialog.accept());
    await page.getByRole("button",{name:"Закрыть форму"}).click();
    await expect(page.getByRole("heading",{name:"Новая операция"})).toBeHidden();
  });

  test("opens asset details after a purchase",async({page})=>{
    await mobileSection(page,"Счета");
    await page.getByRole("button",{name:"Портфель",exact:true}).click();
    await page.getByRole("button",{name:"Активы",exact:true}).click();
    await page.getByRole("button",{name:/Купить актив/}).click();
    await page.getByLabel(/Название/).fill("Тестовый актив");
    await page.getByLabel(/Сумма покупки/).fill("10000");
    await page.getByRole("button",{name:"Сохранить покупку"}).click();
    await page.getByRole("button",{name:/Тестовый актив/}).click();
    await expect(page.getByText("Ключевые показатели")).toBeVisible();
    await expect(page.getByRole("button",{name:"Указать цену"}).first()).toBeVisible();
  });

  test("creates forecast and confirms pending event",async({page})=>{
    await openForecast(page);
    await page.getByRole("button",{name:/Создать/}).click();
    await page.getByLabel(/Сумма/).fill("1200");
    await page.getByRole("button",{name:"Сохранить прогноз"}).click();
    const confirm=page.getByRole("button",{name:/Подтвердить/}).first();
    await expect(confirm).toBeVisible();
    await confirm.click();
    await expect(page.getByText("Операция создана").first()).toBeVisible();
  });

  test("views and edits subscription",async({page})=>{
    await createMonthlySubscription(page);
    await page.getByRole("button",{name:/Тестовая подписка/}).click();
    await expect(page.getByText("Стоимость подписки")).toBeVisible();
    await page.getByLabel(/Название/).fill("Подписка обновлена");
    await page.getByRole("button",{name:"Сохранить изменения"}).click();
    await expect(page.getByRole("button",{name:/Подписка обновлена/})).toBeVisible();
  });

  test("uses operations search and filter sheet",async({page})=>{
    await mobileSection(page,"Операции");
    await page.getByLabel("Поиск операций").fill("Аванс");
    await expect(page.getByText("Аванс")).toBeVisible();
    await page.getByRole("button",{name:/Фильтры/}).click();
    await page.getByLabel("Тип").selectOption("income");
    await page.getByRole("button",{name:"Применить"}).click();
    await expect(page.locator(".active-filter-chips")).toContainText("Доход");
  });

  test("has no horizontal page overflow",async({page})=>{
    for(const section of ["Обзор","Счета","Операции","Чат","Настройки"] as const){
      await mobileSection(page,section);
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      expect(overflow,`${section} overflow`).toBeLessThanOrEqual(1);
    }
    await openForecast(page);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });
});

test("captures redesigned screens and primary forms",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="iphone-393","One canonical screenshot set is enough");
  await ready(page);
  const shot=async(name:string)=>page.screenshot({path:`artifacts/mobile-ux/after/${name}.png`,fullPage:true});
  await shot("overview-393");
  await mobileSection(page,"Счета"); await shot("accounts-393");
  await page.locator(".accounts-compact-summary").getByRole("button",{name:/Счёт/}).click(); await shot("account-form-393");
  await page.getByRole("button",{name:"Закрыть форму"}).click();
  await page.getByRole("button",{name:"Портфель",exact:true}).click(); await shot("portfolio-393");
  await page.getByRole("button",{name:"Активы",exact:true}).click(); await shot("assets-393");
  await page.getByRole("button",{name:/Купить актив/}).click(); await shot("asset-purchase-form-393");
  await page.getByRole("button",{name:"Закрыть форму"}).click();
  await page.getByRole("button",{name:"Продукты",exact:true}).click(); await shot("products-393");
  await page.getByRole("button",{name:/Создать/}).click(); await shot("product-form-393");
  await page.getByRole("button",{name:"Закрыть форму"}).click();
  await mobileSection(page,"Операции"); await shot("operations-393");
  await page.locator(".app-header").getByRole("button",{name:"Операция"}).click(); await shot("transaction-form-393");
  await page.getByRole("button",{name:"Закрыть форму"}).click();
  await mobileSection(page,"Чат"); await shot("chat-393");
  await openForecast(page); await shot("forecasts-393");
  await page.getByRole("button",{name:/Создать/}).click(); await shot("forecast-form-393");
  await page.getByRole("button",{name:"Закрыть форму"}).click();
  await page.getByRole("button",{name:"Подписки",exact:true}).click(); await shot("subscriptions-393");
  await mobileSection(page,"Настройки"); await shot("settings-393");
  await page.getByRole("button",{name:/Данные и безопасность/}).click(); await shot("data-security-393");
});

test("desktop 1440 navigation and overflow regression",async({page},testInfo)=>{
  test.skip(testInfo.project.name!=="desktop-1440","Desktop-only regression");
  await ready(page);
  await expect(page.locator(".desktop-nav")).toBeVisible();
  await page.locator(".desktop-nav").getByRole("button",{name:"Счета"}).click();
  await expect(page.getByRole("heading",{name:"Счета",exact:true})).toBeVisible();
  await page.locator(".desktop-nav").getByRole("button",{name:"Операции"}).click();
  await expect(page.getByLabel("Поиск операций")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:"artifacts/mobile-ux/after/desktop-1440.png",fullPage:true});
});
