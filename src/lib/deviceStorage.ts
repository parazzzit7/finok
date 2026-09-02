import type { FinanceState } from "@/lib/types";

export const deviceStorageContract = {
  database: "finok-device-v1",
  version: 1,
  store: "state",
  stateKey: "finance-state"
} as const;

export async function loadDeviceState(): Promise<FinanceState | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const request = db.transaction(deviceStorageContract.store, "readonly").objectStore(deviceStorageContract.store).get(deviceStorageContract.stateKey);
      request.onsuccess = () => resolve((request.result as FinanceState | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  }
}

export async function saveDeviceState(state: FinanceState): Promise<boolean> {
  if (typeof indexedDB === "undefined") return false;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(deviceStorageContract.store, "readwrite");
      transaction.objectStore(deviceStorageContract.store).put(state, deviceStorageContract.stateKey);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    return true;
  } catch {
    return false;
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
  const request = indexedDB.open(deviceStorageContract.database, deviceStorageContract.version);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(deviceStorageContract.store)) db.createObjectStore(deviceStorageContract.store);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
