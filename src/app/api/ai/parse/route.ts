import { NextResponse } from "next/server";
import { AI_OPERATION_SCHEMA, AiParseRequest, normalizeAiOperations } from "@/lib/aiOperation";

export const runtime = "nodejs";

const SYSTEM_PROMPT = `Ты — финансовый парсер FinOK. Раздели сообщение на отдельные реальные финансовые операции и извлеки поля.
Используй только названия счетов, категорий и активов из переданного контекста; не выдумывай их. Относительные даты вычисляй от currentDate в timeZone.
Для покупки актива totalAmount — полная стоимость покупки, feeAmount — комиссия отдельно. Для обычной операции используй amount.
Если поле не указано или неоднозначно, верни null. Всегда сохраняй исходную часть фразы в comment. Не создавай операции и не давай советов.`;

export async function POST(request: Request) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return NextResponse.json({ ok: false, fallback: true, error: "AI не настроен" }, { status: 503 });
  let body: AiParseRequest;
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false, fallback: true, error: "Некорректный запрос" }, { status: 400 }); }
  if (!body.text?.trim() || body.text.length > 4000) return NextResponse.json({ ok: false, fallback: true, error: "Некорректный текст" }, { status: 400 });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18_000);
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      signal: controller.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_CHAT_MODEL || "gpt-5.6-luna",
        instructions: SYSTEM_PROMPT,
        input: JSON.stringify(body),
        max_output_tokens: 1800,
        text: { format: { type: "json_schema", name: "finok_operations", strict: true, schema: AI_OPERATION_SCHEMA } }
      })
    });
    if (!response.ok) return NextResponse.json({ ok: false, fallback: true, error: "AI временно недоступен" }, { status: 503 });
    const result = await response.json() as { output_text?: string; output?: Array<{ content?: Array<{ type?: string; text?: string }> }> };
    const outputText = result.output_text ?? result.output?.flatMap(item => item.content ?? []).find(item => item.type === "output_text")?.text;
    if (!outputText) throw new Error("Пустой ответ модели");
    const parsed = JSON.parse(outputText);
    normalizeAiOperations(parsed);
    return NextResponse.json({ ok: true, operations: parsed.operations, model: process.env.OPENAI_CHAT_MODEL || "gpt-5.6-luna" });
  } catch {
    return NextResponse.json({ ok: false, fallback: true, error: "Использован локальный режим" }, { status: 503 });
  } finally { clearTimeout(timeout); }
}
