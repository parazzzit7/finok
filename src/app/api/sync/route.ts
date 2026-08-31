import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type { FinanceState } from "@/lib/types";
import { requestWidgetPushes, validLocalDate, widgetFingerprint } from "@/server/widgetRemote";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
type SyncDocument = { state: FinanceState; updatedAt: number };

export async function GET(request: Request) {
  const config = configuration(request);
  if ("error" in config) return config.error;
  const response = await fetch(`${config.url}/rest/v1/finok_sync?sync_id=eq.${config.syncId}&select=payload,updated_at`, {
    headers: config.headers,
    cache: "no-store"
  });
  if (!response.ok) return cloudError(response);
  const rows = await response.json() as Array<{ payload: FinanceState; updated_at: number }>;
  return NextResponse.json(rows[0] ? { state: rows[0].payload, updatedAt: rows[0].updated_at } : null, noStore());
}

export async function PUT(request: Request) {
  const config = configuration(request);
  if ("error" in config) return config.error;
  try {
    const document = await request.json() as SyncDocument;
    if (!document?.state || !Number.isFinite(document.updatedAt)) return NextResponse.json({ error: "Некорректные данные" }, { status: 400 });
    const localDate = validLocalDate(request.headers.get("x-finok-widget-local-date"));
    const existing = await fetch(`${config.url}/rest/v1/finok_sync?sync_id=eq.${config.syncId}&select=payload`, { headers: config.headers, cache: "no-store" });
    const previous = existing.ok ? (await existing.json() as Array<{ payload: FinanceState }>)[0]?.payload : undefined;
    const response = await fetch(`${config.url}/rest/v1/finok_sync?on_conflict=sync_id`, {
      method: "POST",
      headers: { ...config.headers, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({ sync_id: config.syncId, payload: document.state, updated_at: document.updatedAt })
    });
    if (!response.ok) return cloudError(response);
    if (!previous || widgetFingerprint(previous, localDate) !== widgetFingerprint(document.state, localDate)) {
      await requestWidgetPushes(config, config.syncId).catch(() => undefined);
    }
    return NextResponse.json({ ok: true, updatedAt: document.updatedAt }, noStore());
  } catch {
    return NextResponse.json({ error: "Не удалось сохранить данные" }, { status: 500 });
  }
}

function configuration(request: Request) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const syncKey = request.headers.get("x-finok-sync-key")?.trim();
  if (!syncKey || syncKey.length < 8) return { error: NextResponse.json({ error: "Укажите код синхронизации" }, { status: 401 }) };
  if (!url || !key) return { error: NextResponse.json({ error: "Облачная синхронизация ещё не настроена" }, { status: 503 }) };
  return {
    url: url.replace(/\/$/, ""),
    key,
    syncId: createHash("sha256").update(syncKey).digest("hex"),
    headers: { apikey: key, Authorization: `Bearer ${key}` }
  };
}

async function cloudError(response: Response) {
  const detail = await response.text();
  return NextResponse.json({ error: "Ошибка облачного хранилища", detail }, { status: 502 });
}

function noStore() { return { headers: { "Cache-Control": "no-store" } }; }
