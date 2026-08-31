import { buildAiParseRequest } from "../lib/aiOperation";
import { createReceiptDraft, normalizeParsedReceipt, type ReceiptDraft } from "../lib/receiptDraft";
import { ChatContext, ChatParseResult } from "../types/operations";
import { finokApiUrl } from "../lib/apiUrl";

const MAX_SOURCE_SIZE = 25 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"]);

export async function prepareReceiptImage(file: File): Promise<File> {
  if (!IMAGE_TYPES.has(file.type) || file.size === 0) throw new Error("Выберите изображение в формате JPEG, PNG или HEIC.");
  if (file.size > MAX_SOURCE_SIZE) throw new Error("Изображение слишком большое. Выберите файл до 25 МБ.");
  if (typeof document === "undefined") return file;
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = reject;
      element.src = url;
    });
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", .86));
    if (!blob) throw new Error("Не удалось подготовить изображение");
    return new File([blob], "receipt.jpg", { type: "image/jpeg" });
  } catch {
    if (file.type === "image/heic" || file.type === "image/heif") throw new Error("Не удалось прочитать HEIC на этом устройстве. Выберите JPEG или PNG.");
    return file;
  } finally { URL.revokeObjectURL(url); }
}

export async function parseReceiptDraft(file: File, context: ChatContext, tier: "economy" | "premium", note?: string): Promise<{ draft: ReceiptDraft; model?: string }> {
  const image = await prepareReceiptImage(file);
  const form = new FormData();
  form.append("image", image);
  const requestContext = buildAiParseRequest(note?.trim() || "Чек", context, tier);
  form.append("context", JSON.stringify(requestContext));
  const response = await fetch(finokApiUrl("/api/ai/receipt"), { method: "POST", body: form });
  const data = await response.json() as { ok?: boolean; receipt?: unknown; model?: string; error?: string };
  if (!response.ok || !data.ok) throw new Error(data.error || "Не удалось распознать чек");
  const draft = createReceiptDraft(normalizeParsedReceipt(data.receipt), context.categories, {
    operationDate: requestContext.defaults?.operationDate ?? new Date().toISOString().slice(0, 10),
    currency: requestContext.defaults?.currency ?? context.defaultCurrency ?? "RUB"
  });
  if (!draft.groups.length) throw new Error("На изображении не найдены позиции с суммами. Попробуйте сфотографировать чек целиком при хорошем освещении.");
  return { draft, model: data.model };
}

/** Compatibility for the single-operation form. Multi-category receipts stay in the assistant review flow. */
export async function parseReceipt(file: File, context: ChatContext, tier: "economy" | "premium"): Promise<{ operation: ChatParseResult; model?: string }> {
  const { draft, model } = await parseReceiptDraft(file, context, tier);
  if (!draft.isReconciled) throw new Error("Не удалось точно сверить сумму чека. Откройте помощник, чтобы проверить позиции вручную.");
  if (draft.groups.length !== 1 || !draft.groups[0].categoryId) throw new Error("В чеке несколько категорий. Откройте помощник, чтобы проверить и добавить отдельные операции.");
  const group = draft.groups[0];
  return {
    model,
    operation: {
      action: "create_pending_operation",
      intent: "expense",
      extractedFields: { amount: group.amount, currency: draft.currency, operationDate: draft.operationDate, categoryName: group.categoryName, comment: [draft.merchant, ...group.items.map(item => item.name)].filter(Boolean).join(": ") },
      correctedFields: { categoryId: group.categoryId },
      explicitlyMentionedFields: ["amount", "currency", "operationDate", "categoryName"],
      confidence: { amount: 1, currency: 1, operationDate: 1, categoryName: group.confidence }
    }
  };
}
