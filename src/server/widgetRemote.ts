import { createHash, randomBytes, sign } from "node:crypto";
import { connect } from "node:http2";
import { buildFinOKWidgetSnapshot, type FinOKWidgetSnapshot } from "@/lib/iosWidgetSnapshot";
import type { FinanceState } from "@/lib/types";

type CloudConfig = { url: string; key: string };
type WidgetDevice = { id: string; sync_id: string };

export function cloudConfig(): CloudConfig | undefined {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : undefined;
}

export function syncID(syncKey: string) { return createHash("sha256").update(syncKey).digest("hex"); }
export function tokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }
export function opaqueToken() { return randomBytes(32).toString("base64url"); }
export function cloudHeaders(config: CloudConfig) { return { apikey: config.key, Authorization: `Bearer ${config.key}` }; }

export function validLocalDate(value: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

export function widgetFingerprint(state: FinanceState, localDate?: string) {
  const snapshot = buildFinOKWidgetSnapshot(state, { localDate, generatedAt: "" });
  return JSON.stringify({ localDate: snapshot.localDate, todayExpenses: snapshot.todayExpenses, accounts: snapshot.accounts });
}

export function widgetSnapshot(state: FinanceState, localDate?: string): FinOKWidgetSnapshot {
  return buildFinOKWidgetSnapshot(state, { localDate });
}

export async function deviceForBearer(request: Request, config: CloudConfig): Promise<WidgetDevice | undefined> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token || token.length < 32) return undefined;
  const response = await fetch(`${config.url}/rest/v1/finok_widget_devices?access_token_hash=eq.${tokenHash(token)}&revoked_at=is.null&select=id,sync_id`, {
    headers: cloudHeaders(config), cache: "no-store"
  });
  if (!response.ok) return undefined;
  return (await response.json() as WidgetDevice[])[0];
}

export async function requestWidgetPushes(config: CloudConfig, syncId: string) {
  const keyID = process.env.APPLE_APNS_KEY_ID;
  const teamID = process.env.APPLE_DEVELOPER_TEAM_ID;
  const privateKey = process.env.APPLE_APNS_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!keyID || !teamID || !privateKey) return;
  const response = await fetch(`${config.url}/rest/v1/finok_widget_push_tokens?sync_id=eq.${syncId}&select=id,token`, { headers: cloudHeaders(config), cache: "no-store" });
  if (!response.ok) return;
  const tokens = await response.json() as Array<{ id: string; token: string }>;
  const outcomes = await Promise.all(tokens.map(async ({ id, token }) => ({ id, status: await sendWidgetPush(token, keyID, teamID, privateKey) })));
  const invalidIDs = outcomes.filter(result => result.status === 400 || result.status === 410).map(result => result.id);
  if (invalidIDs.length) await fetch(`${config.url}/rest/v1/finok_widget_push_tokens?id=in.(${invalidIDs.join(",")})`, { method: "DELETE", headers: cloudHeaders(config) });
}

async function sendWidgetPush(token: string, keyID: string, teamID: string, privateKey: string) {
  const jwt = apnsJWT(keyID, teamID, privateKey);
  return await new Promise<number | undefined>((resolve, reject) => {
    const client = connect("https://api.push.apple.com");
    const request = client.request({
      ":method": "POST",
      ":path": `/3/device/${encodeURIComponent(token)}`,
      authorization: `bearer ${jwt}`,
      "apns-push-type": "widgets",
      "apns-topic": "app.finok.mobile.push-type.widgets",
      "content-type": "application/json"
    });
    const timeout = setTimeout(() => { request.close(); client.close(); reject(new Error("APNs timeout")); }, 8_000);
    request.on("response", headers => {
      clearTimeout(timeout); client.close();
      const status = Number(headers[":status"] ?? 500);
      resolve(status);
    });
    request.on("error", error => { clearTimeout(timeout); client.close(); reject(error); });
    request.end(JSON.stringify({ aps: { "content-changed": true } }));
  });
}

function apnsJWT(keyID: string, teamID: string, privateKey: string) {
  const header = base64URL(JSON.stringify({ alg: "ES256", kid: keyID }));
  const payload = base64URL(JSON.stringify({ iss: teamID, iat: Math.floor(Date.now() / 1000) }));
  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), { key: privateKey, dsaEncoding: "ieee-p1363" });
  return `${header}.${payload}.${signature.toString("base64url")}`;
}

function base64URL(value: string) { return Buffer.from(value).toString("base64url"); }
