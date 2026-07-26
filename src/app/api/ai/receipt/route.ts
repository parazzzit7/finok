import { NextResponse } from "next/server";
import { AI_OPERATION_SCHEMA, normalizeAiOperations } from "@/lib/aiOperation";

export const runtime = "nodejs";

const RECEIPT_PROMPT = `Ты распознаёшь кассовый чек для FinOK. Создай ровно одну операцию expense.
amount — итоговая сумма к оплате из чека, а не сумма одной позиции. operationDate, currency, accountName и categoryName бери из чека или defaults.
accountName и categoryName выбирай только из переданного контекста. Если подходящей категории нет — верни null.
В comment укажи продавца и краткий список покупок, не включай номера карт, QR-коды, ФН, ФД и другие служебные идентификаторы.
Не создавай операцию фактически: верни только структурированные поля для подтверждения пользователем.`;

export async function POST(request: Request) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return NextResponse.json({ ok: false, error: "Распознавание чеков не настроено" }, { status: 503 });
  try {
    const form = await request.formData();
    const image = form.get("image");
    const contextRaw = form.get("context");
    if (!(image instanceof File) || image.size === 0 || image.size > 10 * 1024 * 1024) {
      return NextResponse.json({ ok: false, error: "Выберите изображение чека размером до 10 МБ" }, { status: 400 });
    }
    if (typeof contextRaw !== "string") return NextResponse.json({ ok: false, error: "Нет контекста" }, { status: 400 });
    const context = JSON.parse(contextRaw) as { tier?: "economy" | "premium" };
    const mime = image.type || "image/jpeg";
    if (!/^image\/(jpeg|png|webp|gif)$/.test(mime)) return NextResponse.json({ ok: false, error: "Формат изображения не поддерживается" }, { status: 400 });
    const dataUrl = `data:${mime};base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`;
    const economyModel = process.env.OPENAI_ECONOMY_MODEL || process.env.OPENAI_CHAT_MODEL || "gpt-5.6-luna";
    const premiumModel = process.env.OPENAI_PREMIUM_MODEL || "gpt-5.6-sol";
    const models = [...new Set([context.tier === "premium" ? premiumModel : economyModel, economyModel, process.env.OPENAI_FALLBACK_MODEL || "gpt-4o-mini"] )];
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);
    try {
      let response: Response | undefined;
      let selectedModel = models[0];
      for (const model of models) {
        response = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          signal: controller.signal,
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            instructions: RECEIPT_PROMPT,
            input: [{ role: "user", content: [{ type: "input_text", text: contextRaw }, { type: "input_image", image_url: dataUrl, detail: "high" }] }],
            max_output_tokens: 900,
            text: { format: { type: "json_schema", name: "finok_receipt", strict: true, schema: AI_OPERATION_SCHEMA } }
          })
        });
        selectedModel = model;
        if (response.ok) break;
        if (![400, 403, 404].includes(response.status)) break;
      }
      if (!response?.ok) {
        const error = response?.status === 401 ? "Ключ OpenAI отклонён" : response?.status === 429 ? "Лимит или баланс OpenAI исчерпан" : "Не удалось распознать чек";
        return NextResponse.json({ ok: false, error }, { status: 503 });
      }
      const result = await response.json() as { output_text?: string; output?: Array<{ content?: Array<{ type?: string; text?: string }> }> };
      const outputText = result.output_text ?? result.output?.flatMap(item => item.content ?? []).find(item => item.type === "output_text")?.text;
      if (!outputText) throw new Error("Пустой ответ");
      const parsed = JSON.parse(outputText);
      normalizeAiOperations(parsed);
      return NextResponse.json({ ok: true, operations: parsed.operations, model: selectedModel });
    } finally { clearTimeout(timeout); }
  } catch {
    return NextResponse.json({ ok: false, error: "Изображение чека не удалось обработать" }, { status: 503 });
  }
}
