import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const artifactDir = path.join(root, "artifacts/moneyok-independent-audit-2026-08-02");
const state = JSON.parse(await fs.readFile(path.join(artifactDir, "finok-state-after-import.json"), "utf8"));
const baseURL = "http://127.0.0.1:3000";
const progressPath = path.join(artifactDir, "collect-ui-progress.log");
async function progress(message) { await fs.appendFile(progressPath, `${new Date().toISOString()} ${message}\n`); }

async function seed(page) {
  await page.goto(baseURL, { waitUntil: "domcontentloaded" });
  await page.evaluate(async importedState => {
    await new Promise((resolve, reject) => {
      const request = indexedDB.open("finok-device-v1", 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("state")) request.result.createObjectStore("state");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const transaction = request.result.transaction("state", "readwrite");
        transaction.objectStore("state").put({ ...importedState, dataMode: "user", onboardingCompleted: true }, "finance-state");
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      };
    });
    localStorage.removeItem("finok-state-v1");
    localStorage.removeItem("finok-sync-key-v1");
  }, state);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Деньги", exact: true }).first().waitFor();
  await page.getByRole("button", { name: "Деньги", exact: true }).first().click({ force: true });
  await page.getByRole("heading", { name: "Деньги", exact: true }).waitFor();
}

async function selectMoneyTab(page, name) {
  await page.locator(".money-tabs").getByRole("button", { name, exact: true }).click();
  await page.waitForTimeout(150);
}

async function cards(page) {
  return await page.locator(".account-card.compact").evaluateAll(nodes => nodes.map(node => ({
    name: node.querySelector("strong")?.textContent?.trim() ?? "",
    detail: node.querySelector("small")?.textContent?.trim() ?? "",
    displayedBalance: node.querySelector(".compact-account-balance")?.textContent?.trim() ?? "",
  })));
}

const browser = await chromium.launch({ headless: true });
try {
  await progress("browser launched");
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1100 }, locale: "ru-RU" });
  const desktopPage = await desktop.newPage();
  await seed(desktopPage);
  await progress("desktop seeded");
  const desktopSections = {};
  for (const tab of ["Счета", "Долги", "Вклады", "Архив"]) {
    await selectMoneyTab(desktopPage, tab);
    desktopSections[tab] = await cards(desktopPage);
  }
  await desktop.close();
  await progress("desktop complete");

  const mobile = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: "ru-RU", isMobile: true, hasTouch: true });
  const page = await mobile.newPage();
  await seed(page);
  await progress("mobile seeded");
  const mobileSections = {};
  for (const [tab, fileName] of [["Счета", "accounts"], ["Долги", "debts"], ["Вклады", "deposits"], ["Архив", "archive"]]) {
    await selectMoneyTab(page, tab);
    mobileSections[tab] = {
      cards: await cards(page),
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth),
      documentWidth: await page.evaluate(() => document.documentElement.scrollWidth),
      viewportWidth: await page.evaluate(() => document.documentElement.clientWidth),
    };
    await page.screenshot({ path: path.join(artifactDir, "ui", `${fileName}-mobile.png`), fullPage: true });
  }

  await page.getByRole("button", { name: "Ещё", exact: true }).first().click({ force: true });
  await progress("mobile money sections complete");
  await page.getByRole("button", { name: /Справочники/ }).click();
  await page.getByRole("heading", { name: "Справочники", exact: true }).waitFor();
  const categoryRows = page.locator(".category-tree .category-row");
  const categoryAudit = {
    count: await categoryRows.count(),
    iconsNonEmpty: await categoryRows.evaluateAll(nodes => nodes.filter(node => (node.querySelector(".category-preview.compact")?.textContent?.trim() ?? "").length > 0).length),
    horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth),
    documentWidth: await page.evaluate(() => document.documentElement.scrollWidth),
    viewportWidth: await page.evaluate(() => document.documentElement.clientWidth),
  };
  await page.screenshot({ path: path.join(artifactDir, "ui", "categories-mobile.png"), fullPage: true });
  await mobile.close();
  await progress("mobile categories complete");

  const result = { desktopSections, mobileSections, mobileCategories: categoryAudit };
  await fs.writeFile(path.join(artifactDir, "ui-account-balances.json"), `${JSON.stringify(result, null, 2)}\n`);
  await progress("result written");
} catch (error) {
  await progress(`ERROR ${error?.stack ?? error}`);
  throw error;
} finally {
  await browser.close();
}
