import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return NextResponse.json({ ok: false, error: "Распознавание речи не настроено" }, { status: 503 });
  try {
    const incoming = await request.formData();
    const audio = incoming.get("audio");
    if (!(audio instanceof File) || audio.size === 0 || audio.size > 15 * 1024 * 1024) return NextResponse.json({ ok: false, error: "Некорректная аудиозапись" }, { status: 400 });
    const form = new FormData();
    form.append("file", audio, audio.name || "voice.webm");
    form.append("model", process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-4o-mini-transcribe");
    form.append("response_format", "text");
    form.append("prompt", "Финансовая операция на русском языке: суммы, валюты, счета, категории, даты, комиссии, акции и криптовалюты.");
    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
    if (!response.ok) return NextResponse.json({ ok: false, error: "Голосовой сервис временно недоступен" }, { status: 503 });
    const text = (await response.text()).trim();
    return NextResponse.json({ ok: true, text });
  } catch { return NextResponse.json({ ok: false, error: "Не удалось обработать запись" }, { status: 503 }); }
}
