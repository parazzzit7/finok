import { NextResponse } from "next/server";
import { cloudConfig, cloudHeaders, deviceForBearer, validLocalDate, widgetSnapshot } from "@/server/widgetRemote";
import type { FinanceState } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const config = cloudConfig();
  if (!config) return NextResponse.json({ error: "Недоступно" }, { status: 503, headers: noStore() });
  const device = await deviceForBearer(request, config);
  if (!device) return NextResponse.json({ error: "Недоступно" }, { status: 401, headers: noStore() });
  const response = await fetch(`${config.url}/rest/v1/finok_sync?sync_id=eq.${device.sync_id}&select=payload`, { headers: cloudHeaders(config), cache: "no-store" });
  if (!response.ok) return NextResponse.json({ error: "Недоступно" }, { status: 503, headers: noStore() });
  const row = (await response.json() as Array<{ payload: FinanceState }>)[0];
  if (!row) return NextResponse.json({ error: "Нет данных" }, { status: 404, headers: noStore() });
  return NextResponse.json(widgetSnapshot(row.payload, validLocalDate(request.headers.get("x-finok-widget-local-date"))), { headers: noStore() });
}

function noStore() { return { "Cache-Control": "no-store" }; }
