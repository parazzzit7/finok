import { NextResponse } from "next/server";
import { cloudConfig, cloudHeaders, opaqueToken, syncID, tokenHash } from "@/server/widgetRemote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const config = cloudConfig();
  const syncKey = request.headers.get("x-finok-sync-key")?.trim();
  if (!config || !syncKey || syncKey.length < 8) return NextResponse.json({ error: "Недоступно" }, { status: 401, headers: noStore() });
  let installationId = "";
  try { installationId = String((await request.json() as { installationId?: string }).installationId ?? ""); } catch { /* invalid below */ }
  if (!/^[a-zA-Z0-9-]{16,128}$/.test(installationId)) return NextResponse.json({ error: "Некорректное устройство" }, { status: 400, headers: noStore() });
  const accessToken = opaqueToken();
  const response = await fetch(`${config.url}/rest/v1/finok_widget_devices?on_conflict=sync_id,installation_id`, {
    method: "POST",
    headers: { ...cloudHeaders(config), "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({ sync_id: syncID(syncKey), installation_id: installationId, access_token_hash: tokenHash(accessToken), revoked_at: null, updated_at: Date.now() })
  });
  if (!response.ok) return NextResponse.json({ error: "Не удалось зарегистрировать устройство" }, { status: 503, headers: noStore() });
  return NextResponse.json({ accessToken }, { headers: noStore() });
}

function noStore() { return { "Cache-Control": "no-store" }; }
