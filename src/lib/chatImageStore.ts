"use client";

const DB_NAME = "finok-chat-images";
const STORE_NAME = "thumbnails";

function openStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
  });
}

export async function saveChatImagePreview(id: string, file: File) {
  if (typeof indexedDB === "undefined") return;
  const preview = await createPreview(file);
  const store = await openStore("readwrite");
  await new Promise<void>((resolve, reject) => { const request = store.put(preview, id); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error); });
}

export async function loadChatImagePreview(id: string): Promise<string | undefined> {
  if (typeof indexedDB === "undefined") return undefined;
  const store = await openStore("readonly");
  const value = await new Promise<Blob | undefined>((resolve, reject) => { const request = store.get(id); request.onsuccess = () => resolve(request.result as Blob | undefined); request.onerror = () => reject(request.error); });
  return value ? URL.createObjectURL(value) : undefined;
}

export async function removeChatImagePreview(id: string) {
  if (typeof indexedDB === "undefined") return;
  const store = await openStore("readwrite");
  await new Promise<void>((resolve, reject) => { const request = store.delete(id); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error); });
}

async function createPreview(file: File): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => { const element = new Image(); element.onload = () => resolve(element); element.onerror = reject; element.src = objectUrl; });
    const scale = Math.min(1, 720 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", .82));
    return blob ?? file;
  } finally { URL.revokeObjectURL(objectUrl); }
}
