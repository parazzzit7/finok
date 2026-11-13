import { NextResponse } from "next/server";
import { normalizeParsedReceipt, RECEIPT_SCHEMA } from "@/lib/receiptDraft";
import { isSupportedReceiptImage } from "@/lib/receiptValidation";

export const runtime = "nodejs";

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;
const ACCEPTED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

type ReceiptContext = {
  tier: "economy" | "premium";
  note: string;
  currentDate: string;
  timeZone: string;
  defaults: { operationDate: string; currency: string };
  categories: Array<{ id: string; name: string }>;
};

const RECEIPT_PROMPT = `Ты распознаёшь финансовый документ для FinOK. Верни только черновик, никогда не создавай операции.
Разбирай каждую позицию чека отдельно: не назначай одну категорию всему чеку по названию магазина. Ресторанные блюда из одного ресторана обычно относятся к одной категории ресторана. Для общей скидки укажи фактически оплаченную сумму позиции; если распределить её невозможно, оставь суммы как на строках — клиент сверит итог.
categoryId можно выбрать только из списка доступных категорий в контексте. Если подходящей категории нет или позиция неразборчива — верни null. Не включай номера карт, QR-коды, ФН, ФД, адрес или другие служебные идентификаторы. Дата должна быть YYYY-MM-DD, currency — ISO 4217. Если это не чек, всё равно верни только уверенно видимые финансовые позиции или пустой массив.`;

function parseContext(raw: string): ReceiptContext {
  const value = JSON.parse(raw) as Record<string, unknown>;
  const tier = value.tier === "premium" ? "premium" : "economy";
  const defaultsInput = value.defaults && typeof value.defaults === "object" ? value.defaults as Record<string, unknown> : {};
  const defaults = {
    operationDate: typeof defaultsInput.operationDate === "string" ? defaultsInput.operationDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
    currency: typeof defaultsInput.currency === "string" ? defaultsInput.currency.slice(0, 3).toUpperCase() : "RUB"
  };
  const categories = Array.isArray(value.categories) ? value.categories.flatMap(item => {
    if (!item || typeof item !== "object") return [];
    const source = item as Record<string, unknown>;
    return source.type === "expense" && typeof source.id === "string" && typeof source.name === "string"
      ? [{ id: source.id.slice(0, 128), name: source.name.slice(0, 120) }]
      : [];
  }).slice(0, 300) : [];
  return { tier, note: typeof value.text === "string" ? value.text.slice(0, 1_000) : "Чек", currentDate: typeof value.currentDate === "string" ? value.currentDate.slice(0, 40) : new Date().toISOString(), timeZone: typeof value.timeZone === "string" ? value.timeZone.slice(0, 80) : "UTC", defaults, categories };
}

export async function POST(request: Request) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return NextResponse.json({ ok: false, error: "Распознавание чеков не настроено" }, { status: 503 });
  try {
    const form = await request.formData();
    const image = form.get("image");
    const contextRaw = form.get("context");
    if (!(image instanceof File) || image.size === 0 || image.size > MAX_RECEIPT_BYTES) return NextResponse.json({ ok: false, error: "Выберите изображение чека размером до 10 МБ" }, { status: 400 });
    if (typeof contextRaw !== "string") return NextResponse.json({ ok: false, error: "Нет контекста для разбора чека" }, { status: 400 });
    const context = parseContext(contextRaw);
    const mime = image.type || "image/jpeg";
    if (!ACCEPTED_MIME_TYPES.has(mime)) return NextResponse.json({ ok: false, error: "Поддерживаются JPEG, PNG, WEBP и GIF. HEIC будет преобразован на устройстве, если это возможно." }, { status: 400 });
    const imageBytes = new Uint8Array(await image.arrayBuffer());
    if (!isSupportedReceiptImage(mime, imageBytes)) return NextResponse.json({ ok: false, error: "Файл не похож на поддерживаемое изображение чека" }, { status: 400 });
    const dataUrl = `data:${mime};base64,${Buffer.from(imageBytes).toString("base64")}`;
    const economyModel = process.env.OPENAI_ECONOMY_MODEL || process.env.OPENAI_CHAT_MODEL || "gpt-5.6-luna";
    const premiumModel = process.env.OPENAI_PREMIUM_MODEL || "gpt-5.6-sol";
    const models = [...new Set([context.tier === "premium" ? premiumModel : economyModel, economyModel, process.env.OPENAI_FALLBACK_MODEL || "gpt-4o-mini"])];
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);
    try {
      let response: Response | undefined;
      let selectedModel = models[0];
      const modelContext = JSON.stringify({ note: context.note, currentDate: context.currentDate, timeZone: context.timeZone, defaults: context.defaults, categories: context.categories });
      for (const model of models) {
        response = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          signal: controller.signal,
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            instructions: RECEIPT_PROMPT,
            input: [{ role: "user", content: [{ type: "input_text", text: modelContext }, { type: "input_image", image_url: dataUrl, detail: "high" }] }],
            max_output_tokens: 3_000,
            text: { format: { type: "json_schema", name: "finok_receipt_draft", strict: true, schema: RECEIPT_SCHEMA } }
          })
        });
        selectedModel = model;
        if (response.ok || ![400, 403, 404].includes(response.status)) break;
      }
      if (!response?.ok) {
        const error = response?.status === 401 ? "Ключ OpenAI отклонён" : response?.status === 429 ? "Лимит или баланс OpenAI исчерпан" : "Не удалось распознать чек";
        return NextResponse.json({ ok: false, error }, { status: 503 });
      }
      const result = await response.json() as { output_text?: string; output?: Array<{ content?: Array<{ type?: string; text?: string }> }> };
      const outputText = result.output_text ?? result.output?.flatMap(item => item.content ?? []).find(item => item.type === "output_text")?.text;
      if (!outputText) throw new Error("Пустой ответ");
      const receipt = normalizeParsedReceipt(JSON.parse(outputText));
      return NextResponse.json({ ok: true, receipt, model: selectedModel });
    } finally { clearTimeout(timeout); }
  } catch {
    return NextResponse.json({ ok: false, error: "Изображение чека не удалось обработать" }, { status: 503 });
  }
}
