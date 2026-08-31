import { buildAiParseRequest, normalizeAiOperations } from "../lib/aiOperation";
import { ChatContext, ChatParseResult } from "../types/operations";
import { CategoryMatcher } from "./categoryMatcher";
import { finokApiUrl } from "../lib/apiUrl";

async function prepareReceiptImage(file: File): Promise<File> {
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
    return blob ? new File([blob], "receipt.jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
  finally { URL.revokeObjectURL(url); }
}

export async function parseReceipt(file: File, context: ChatContext, tier: "economy" | "premium"): Promise<{ operation: ChatParseResult; model?: string }> {
  const image = await prepareReceiptImage(file);
  const form = new FormData();
  form.append("image", image);
  form.append("context", JSON.stringify(buildAiParseRequest("Чек", context, tier)));
  const response = await fetch(finokApiUrl("/api/ai/receipt"), { method: "POST", body: form });
  const data = await response.json() as { ok?: boolean; operations?: unknown[]; model?: string; error?: string };
  if (!response.ok || !data.ok) throw new Error(data.error || "Не удалось распознать чек");
  const operation = normalizeAiOperations({ operations: data.operations })[0];
  if (!operation) throw new Error("В чеке не найдена операция");
  const categoryName=operation.extractedFields.categoryName;
  if(!categoryName)return { operation, model: data.model };
  const type=["income","refund","dividend","coupon"].includes(String(operation.intent))?"income":"expense";
  const match=new CategoryMatcher(context.categories,{learning:context.categoryLearning}).match({name:String(categoryName),type});
  const resolved=match.match&&match.matchConfidence>=.68?{...operation,correctedFields:{...operation.correctedFields,categoryId:match.match.id},confidence:{...operation.confidence,categoryName:match.matchConfidence}}:operation;
  return { operation:resolved, model: data.model };
}
