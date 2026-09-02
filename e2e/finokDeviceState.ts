import type { Page } from "@playwright/test";
import { deviceStorageContract } from "../src/lib/deviceStorage";
import type { FinanceState } from "../src/lib/types";

/**
 * Installs an isolated fixture through FinOK's canonical device-store contract.
 * The icon navigation keeps the page on FinOK's origin without starting React,
 * so the database can be recreated before useFinance opens its connection.
 */
export async function installFinokDeviceState(page: Page, state: FinanceState): Promise<void> {
  await page.goto("/icon.svg");
  await page.evaluate(async ({ contract, next }) => {
    const open = () => new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(contract.database, contract.version);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(contract.store)) request.result.createObjectStore(contract.store); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    localStorage.clear();
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(contract.database);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("FinOK device database is still open"));
    });
    const database = await open();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(contract.store, "readwrite");
      transaction.objectStore(contract.store).put(next, contract.stateKey);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    database.close();
  }, { contract: deviceStorageContract, next: state });
  await page.goto("/");
}

/** Creates only a legacy localStorage fixture so migration can be tested. */
export async function installLegacyFinokState(page: Page, state: FinanceState): Promise<void> {
  await page.goto("/icon.svg");
  await page.evaluate(async ({ contract, next }) => {
    localStorage.clear();
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(contract.database);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("FinOK device database is still open"));
    });
    localStorage.setItem("finok-state-v1", JSON.stringify(next));
  }, { contract: deviceStorageContract, next: state });
  await page.goto("/");
}

export async function readFinokDeviceState(page: Page): Promise<FinanceState | null> {
  return page.evaluate(async contract => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(contract.database, contract.version);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(contract.store)) request.result.createObjectStore(contract.store); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const state = await new Promise<FinanceState | null>((resolve, reject) => {
      const request = database.transaction(contract.store, "readonly").objectStore(contract.store).get(contract.stateKey);
      request.onsuccess = () => resolve((request.result as FinanceState | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return state;
  }, deviceStorageContract);
}

export async function saveFinokDeviceState(page: Page, state: FinanceState): Promise<void> {
  await page.evaluate(async ({ contract, next }) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(contract.database, contract.version);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(contract.store)) request.result.createObjectStore(contract.store); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(contract.store, "readwrite");
      transaction.objectStore(contract.store).put(next, contract.stateKey);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    database.close();
  }, { contract: deviceStorageContract, next: state });
}
