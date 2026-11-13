import { NextResponse } from "next/server";
import { cloudConfig, cloudHeaders, deviceForBearer } from "@/server/widgetRemote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  const config = cloudConfig();
  if (!config) return NextResponse.json({ error: "Недоступно" }, { status: 503, headers: noStore() });
  const device = await deviceForBearer(request, config);
  if (!device) return NextResponse.json({ error: "Недоступно" }, { status: 401, headers: noStore() });
  let token = "", widgetKinds: string[] = [];
  try { ({ token = "", widgetKinds = [] } = await request.json() as { token?: string; widgetKinds?: string[] }); } catch { /* invalid below */ }
  const allowedKinds = new Set(["app.finok.mobile.today", "app.finok.mobile.accounts"]);
  if (!/^[a-f0-9]{64,512}$/.test(token) || !Array.isArray(widgetKinds) || !widgetKinds.length || widgetKinds.length > 2 || widgetKinds.some(kind => !allowedKinds.has(kind))) return NextResponse.json({ error: "Некорректный token" }, { status: 400, headers: noStore() });
  // A WidgetKit push token rotates. Keep only the current token for this
  // installation so invalidated tokens are not retained or retried.
  await fetch(`${config.url}/rest/v1/finok_widget_push_tokens?device_id=eq.${device.id}&token=neq.${token}`, {
    method: "DELETE", headers: cloudHeaders(config)
  });
  const response = await fetch(`${config.url}/rest/v1/finok_widget_push_tokens?on_conflict=device_id,token`, {
    method: "POST",
    headers: { ...cloudHeaders(config), "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ device_id: device.id, sync_id: device.sync_id, token, widget_kinds: widgetKinds, updated_at: Date.now() })
  });
  if (!response.ok) return NextResponse.json({ error: "Не удалось сохранить token" }, { status: 503, headers: noStore() });
  return NextResponse.json({ ok: true }, { headers: noStore() });
}

function noStore() { return { "Cache-Control": "no-store" }; }
