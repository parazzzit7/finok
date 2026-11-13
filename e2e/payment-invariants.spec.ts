import { expect, test, type Page } from "@playwright/test";
import { seedState } from "../src/lib/seed";
import type { FinanceState, Transaction } from "../src/lib/types";
import { installFinokDeviceState, readFinokDeviceState } from "./finokDeviceState";
import { expectNoPageOverflow, expectOverlayReleased, expectSheetLayout } from "./mobileAssertions";

const accounts = [
  { id: "a", name: "Первая карта", type: "debit" as const, currency: "RUB", initialBalance: 10000, icon: "💳" },
  { id: "b", name: "Наличные", type: "cash" as const, currency: "RUB", initialBalance: 10000, icon: "💵" },
  { id: "c", name: "Третья карта", type: "debit" as const, currency: "RUB", initialBalance: 10000, icon: "💳" },
  { id: "usd", name: "Валютный счёт", type: "debit" as const, currency: "USD", initialBalance: 100, icon: "$" }
];
async function today(page: Page) { return page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }); }
function expense(date: string): Transaction { return { id: "expense", type: "expense", title: "Проверка split", amount: 800, baseAmount: 800, accountId: "a", categoryId: "food", date, parts: [
  { id: "p1", accountId: "a", currency: "RUB", amount: 500, baseAmount: 500, exchangeRate: 1, direction: "out" },
  { id: "p2", accountId: "b", currency: "RUB", amount: 300, baseAmount: 300, exchangeRate: 1, direction: "out" }
] }; }
function fixture(transactions: Transaction[]): FinanceState { return { ...seedState, dataMode: "user", onboardingCompleted: true, accounts, categories: [{id:"food",name:"Еда",type:"expense",icon:"🍽️"}], transactions, products: [], portfolio: [], forecasts: [], budgets: [], goals: [], events: [], chatMessages: [] }; }
async function nav(page: Page, name: string) { const mobile = page.locator(".mobile-nav"); await (await mobile.isVisible() ? mobile : page.locator(".desktop-nav")).getByRole("button", {name,exact:true}).click(); }
async function openExpense(page: Page) { await nav(page,"Операции"); await page.locator(".transaction").filter({has:page.locator(".transaction-main > strong").filter({hasText:/^Проверка split$/})}).click(); return page.locator(".transaction-editor-sheet"); }

test.beforeEach(async ({}, info) => { test.skip(!["iphone-390","iphone-393","iphone-landscape","desktop-1440"].includes(info.project.name), "Accounting and layout target viewports"); });

test("split editor rejects zero and incomplete payments, then saves the exact new total once", async ({page}) => {
  await installFinokDeviceState(page,fixture([expense(await today(page))]));
  const editor = await openExpense(page);
  for (const value of ["0","200"]) {
    await editor.getByRole("button",{name:/^Оплачено/}).click();
    await editor.getByLabel("Сумма оплаты 2").fill(value);
    await editor.getByRole("button",{name:"← К операции",exact:true}).click();
    await expect(editor.getByRole("button",{name:"Сохранить изменения",exact:true})).toBeDisabled();
    await expect(editor.getByRole("alert")).toBeVisible();
    expect((await readFinokDeviceState(page))!.transactions[0].parts![1].amount).toBe(300);
  }
  await editor.getByRole("button",{name:/^Оплачено/}).click();
  await editor.getByLabel("Сумма оплаты 2").fill("300");
  await editor.getByRole("button",{name:"← К операции",exact:true}).click();
  await editor.getByRole("button",{name:/^Сумма/}).click();
  await editor.getByLabel("Новая сумма").fill("900");
  await editor.getByRole("button",{name:"Готово",exact:true}).click();
  await editor.getByRole("button",{name:"Сохранить изменения",exact:true}).click();
  await expect(editor).toBeHidden();
  await expect.poll(async()=> (await readFinokDeviceState(page))!.transactions[0].amount).toBe(900);
  const saved=(await readFinokDeviceState(page))!.transactions;
  expect(saved).toHaveLength(1);expect(saved[0].id).toBe("expense");
  expect(saved[0].parts!.map(p=>p.amount)).toEqual([562.5,337.5]);
  await expectOverlayReleased(page,0);
});

test("three full account names and exact large amounts remain visible with accessible actions", async ({page},info) => {
  const tx=expense(await today(page)); const longAccounts=accounts.map((a,i)=>i<3?{...a,name:a.name+" — полное название для проверки переноса без скрытия счёта"}:a);
  tx.amount=333333333333.33;tx.baseAmount=tx.amount;tx.parts=longAccounts.slice(0,3).map((a,i)=>({id:`part-${i}`,accountId:a.id,currency:"RUB",amount:111111111111.11,baseAmount:111111111111.11,exchangeRate:1,direction:"out"}));
  await installFinokDeviceState(page,{...fixture([tx]),accounts:longAccounts});
  const editor=await openExpense(page); const paid=editor.getByRole("button",{name:/^Оплачено/});
  for(const a of longAccounts.slice(0,3))await expect(paid).toContainText(a.name);
  const text=paid.locator("b");expect(await text.evaluate(n=>({w:n.scrollWidth,h:n.scrollHeight,cw:n.clientWidth,ch:n.clientHeight}))).toEqual(await text.evaluate(n=>({w:n.clientWidth,h:n.clientHeight,cw:n.clientWidth,ch:n.clientHeight})));
  await expectNoPageOverflow(page);await expectSheetLayout(page,editor);
  const compensate=editor.getByRole("button",{name:"Компенсировать",exact:true}),archive=editor.getByRole("button",{name:"В архив",exact:true}),save=editor.getByRole("button",{name:"Сохранить изменения",exact:true});
  const a=await compensate.boundingBox(),b=await archive.boundingBox(),c=await save.boundingBox();
  expect(a!.height).toBeGreaterThanOrEqual(44);expect(b!.height).toBe(a!.height);expect(Math.abs(a!.width-b!.width)).toBeLessThanOrEqual(1);expect(c!.width).toBeGreaterThan(a!.width+b!.width);
  await page.screenshot({path:info.outputPath("p20-layout.png")});
  await editor.getByRole("button",{name:"Закрыть форму",exact:true}).click();await expectOverlayReleased(page,0);
});

test("FX compensations credit actual USD once and retain gross after subsequent edits", async ({page}) => {
  const tx=expense(await today(page));tx.allocations=[{id:"food-all",categoryId:"food",amount:800,baseAmount:800,currency:"RUB",exchangeRate:1}];
  await installFinokDeviceState(page,fixture([tx]));
  let editor=await openExpense(page);
  for(const amount of ["100","200"]){
    await editor.getByRole("button",{name:"Компенсировать",exact:true}).click();
    const form=page.locator(".expense-compensation-sheet");
    await form.getByLabel("Эквивалент компенсации",{exact:true}).fill(amount);
    await form.getByLabel(/^Счёт зачисления/).selectOption("usd");
    await form.getByLabel("Курс: 1 USD в RUB",{exact:true}).fill("100");
    await form.getByRole("button",{name:"Сохранить компенсацию",exact:true}).click();
    await expect(form).toBeHidden();
    if(!await editor.isVisible())editor=await openExpense(page);
  }
  await expect(editor).toContainText("1 USD = 100 RUB");
  await expect(editor.getByText("Ваш расход",{exact:true}).locator("..")).toContainText("500");
  await editor.getByRole("button",{name:"Закрыть форму",exact:true}).click();
  const row=page.locator(".transaction").filter({has:page.locator(".transaction-main > strong").filter({hasText:/^Проверка split$/})}).first();
  await expect(row.locator(".transaction-gross-amount")).toContainText("800");
  await expect(row.locator(".transaction-gross-amount")).toHaveCSS("text-decoration-line","line-through");
  await expect(row.locator(".transaction-net-amount>span")).toContainText("500");
  const state=(await readFinokDeviceState(page))!; const refunds=state.transactions.filter(t=>t.type==="reimbursement");
  expect(refunds.map(t=>t.amount).sort()).toEqual([1,2]);expect(refunds.map(t=>t.compensation!.expenseEquivalent).sort()).toEqual([100,200]);expect(refunds.every(t=>t.parts![0].direction==="in"&&t.parts![0].currency==="USD")).toBe(true);
  await page.locator(".transaction").filter({hasText:refunds[0].title!}).first().click();
  editor=page.locator(".transaction-editor-sheet");await editor.getByRole("button",{name:/^Комментарий/}).click();await editor.getByPlaceholder("Добавьте комментарий").fill("Проверка повторного редактирования");await editor.getByRole("button",{name:"Готово",exact:true}).click();await editor.getByRole("button",{name:"Сохранить изменения",exact:true}).click();
  await expect(editor).toBeHidden();await expectOverlayReleased(page,0);
  const edited=(await readFinokDeviceState(page))!;expect(edited.transactions).toHaveLength(3);expect(edited.transactions.find(t=>t.id==="expense")!.amount).toBe(800);expect(edited.transactions.filter(t=>t.type==="reimbursement").reduce((s,t)=>s+t.amount,0)).toBe(3);
  await nav(page,"Деньги");const usd=page.locator('[data-account-id="usd"]');await expect(usd).toContainText("103");
});

test("account history uses the real foreign payment while general history keeps one full expense",async({page})=>{
  const tx=expense(await today(page));tx.parts=[{id:"rub",accountId:"a",currency:"RUB",amount:700,baseAmount:700,exchangeRate:1,direction:"out"},{id:"usd-part",accountId:"usd",currency:"USD",amount:1,baseAmount:100,exchangeRate:100,direction:"out"}];
  await installFinokDeviceState(page,fixture([tx]));await nav(page,"Операции");
  const row=page.locator(".transaction").filter({has:page.locator(".transaction-main > strong").filter({hasText:/^Проверка split$/})});await expect(row).toHaveCount(1);await expect(row.locator("b.expense>span")).toContainText("800");
  await nav(page,"Деньги");const usd=page.locator('[data-account-id="usd"]');await expect(usd.locator(".compact-account-balance")).toContainText("99");await usd.click();
  const recent=page.locator(".account-recent-transactions > button").filter({hasText:"Проверка split"});await expect(recent).toHaveCount(1);await expect(recent.locator("b.expense")).toContainText(/−\s?1[,.]00\s?\$/);await expect(recent.locator("b.expense")).not.toContainText("800");
});
