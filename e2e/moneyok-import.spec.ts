import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { buildLedgerEntries, accountBalanceFromLedger } from "../src/lib/ledger";
import { canonicalAccountType, isCreditAccount } from "../src/lib/accountTypes";
import { formatMoney } from "../src/lib/money";
import type { FinanceState } from "../src/lib/types";

async function readPersistedState(page:Page){return page.evaluate(async()=>new Promise<FinanceState|null>((resolve,reject)=>{const request=indexedDB.open("finok-device-v1",1);request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result;const transaction=db.transaction("state","readonly");const get=transaction.objectStore("state").get("finance-state");get.onsuccess=()=>resolve((get.result as FinanceState|undefined)??null);get.onerror=()=>reject(get.error)}}))}
function normalizedMoney(value:string){return value.replace(/\s/g," ").trim()}

test("Money OK автоматически использует специальный импорт и повтор не меняет данные",async({page},testInfo)=>{
  test.skip(!["iphone-393","desktop-1440"].includes(testInfo.project.name),"Достаточно одного мобильного и одного desktop viewport");
  await page.goto("/");
  await page.getByRole("button",{name:/Импортировать данные/}).click();
  await page.locator('[data-testid="smart-import-wizard"] input[type="file"]').setInputFiles(path.join(process.cwd(),"tests/fixtures/moneyok-sanitized.tsv"));

  const review=page.locator(".moneyok-import-review");
  await expect(review.getByRole("heading",{name:"Импорт Money OK"})).toBeVisible();
  await expect(review.getByText("Reconciliation: 18/18")).toBeVisible();
  await expect(review.locator(".import-preview-grid span").filter({hasText:"ошибочных"})).toContainText("0");
  await expect(review.getByRole("table",{name:"Предпросмотр категорий Money OK"})).toBeVisible();
  const purchasesIcon=review.getByLabel("Иконка категории Покупки");
  await expect(purchasesIcon).toHaveValue("❓");
  await purchasesIcon.selectOption("🛒");
  await expect(purchasesIcon).toHaveValue("🛒");
  await review.getByRole("button",{name:"Импортировать атомарно"}).click();
  await expect(page.getByRole("button",{name:/Перейти к моим финансам/})).toBeVisible();
  await page.getByRole("button",{name:/Перейти к моим финансам/}).click();

  await page.getByRole("button",{name:"Деньги",exact:true}).click({force:true});
  await expect(page.getByText("Безналичные",{exact:true})).toBeVisible();
  await expect.poll(async()=>(await readPersistedState(page))?.accounts.length).toBe(18);
  const state=(await readPersistedState(page))!;
  const entries=buildLedgerEntries(state);
  const storeBalances=new Map(state.accounts.map(account=>[account.id,accountBalanceFromLedger(account.initialBalance,account.id,entries)]));
  const rendered=new Map<string,{text:string;kind:string|null}>();
  for(const tab of ["Счета","Долги","Вклады"]){await page.getByRole("button",{name:tab,exact:true}).click();const cards=page.locator(".account-card[data-account-id]");for(let index=0;index<await cards.count();index++){const card=cards.nth(index);const id=await card.getAttribute("data-account-id");if(id)rendered.set(id,{text:await card.locator(".compact-account-balance").innerText(),kind:await card.getAttribute("data-balance-kind")})}}
  const visibleAccounts=state.accounts.filter(account=>!account.archived&&(["deposit"].includes(canonicalAccountType(account.type))||isCreditAccount(account)||["cash","debit_card","bank_account","savings_account"].includes(canonicalAccountType(account.type))));
  expect(rendered.size).toBe(visibleAccounts.length);
  for(const account of visibleAccounts){const balance=storeBalances.get(account.id)??0;const expectedAmount=isCreditAccount(account)?Math.abs(balance):balance;expect(normalizedMoney(rendered.get(account.id)?.text??""),`${account.name}: UI должен совпадать с рассчитанным Store`).toBe(normalizedMoney(formatMoney(expectedAmount,account.currency)));if(isCreditAccount(account))expect(rendered.get(account.id)?.kind).toBe(balance<0?"debt":balance>0?"positive":"zero")}
  const ozon=state.accounts.find(account=>account.name==="Озон Рассрочка")!;
  expect(storeBalances.get(ozon.id)).toBe(3623);
  expect(normalizedMoney(rendered.get(ozon.id)?.text??"")).toBe(normalizedMoney(formatMoney(3623,"RUB")));
  await page.getByRole("button",{name:"Вклады",exact:true}).click();
  await expect(page.getByText("Сбер Вклад",{exact:true})).toBeVisible();

  await page.getByRole("button",{name:"Помощник",exact:true}).click({force:true});
  await page.getByRole("button",{name:/Мои данные/}).click();
  const wizard=page.locator('[data-testid="smart-import-wizard"]');
  await wizard.locator('input[type="file"]').setInputFiles(path.join(process.cwd(),"tests/fixtures/moneyok-sanitized.tsv"));
  const repeated=page.locator(".moneyok-import-review");
  await expect(repeated.locator(".import-preview-grid span").filter({hasText:"дубликатов"})).toContainText("11");
  await expect(repeated.getByRole("button",{name:"Импортировать атомарно"})).toBeDisabled();
});
