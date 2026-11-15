import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ingestionConfig } from './config';

const MAX_BODY_BYTES = 8192;
const MAX_AUTH_AGE_SECONDS = 86400;
type VerifiedUser = { id: number; languageCode: string | null };

export function verifyInitData(raw: string, token: string, now = Date.now()): VerifiedUser | null {
    const params = new URLSearchParams(raw);
    const keys = [...params.keys()];
    if (new Set(keys).size !== keys.length) return null;
    const hash = params.get('hash');
    if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) return null;
    params.delete('hash');
    const dataCheck = [...params.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, value]) => `${key}=${value}`).join('\n');
    const secretKey = createHmac('sha256', 'WebAppData').update(token).digest();
    const expected = createHmac('sha256', secretKey).update(dataCheck).digest();
    const actual = Buffer.from(hash, 'hex');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const date = params.get('auth_date');
    if (!date || !/^\d+$/.test(date)) return null;
    const authDate = Number(date);
    const age = Math.floor(now / 1000) - authDate;
    if (!Number.isSafeInteger(authDate) || age < 0 || age > MAX_AUTH_AGE_SECONDS) return null;
    try {
        const user: unknown = JSON.parse(params.get('user') ?? 'null');
        if (!user || typeof user !== 'object') return null;
        const fields = user as Record<string, unknown>;
        if (!Number.isSafeInteger(fields.id) || (fields.id as number) <= 0) return null;
        const languageCode = typeof fields.language_code === 'string' && /^[a-zA-Z-]{1,16}$/.test(fields.language_code) ? fields.language_code : null;
        return { id: fields.id as number, languageCode };
    } catch { return null; }
}

export async function handleMiniAppSession(request: Request, env: Readonly<Record<string, string | undefined>> = process.env, transport: typeof fetch = fetch): Promise<Response> {
    const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'text/plain') return reply({ ok: false }, 415);
    if (!env.TELEGRAM_BOT_TOKEN) return reply({ ok: false }, 503);
    const reader = request.body?.getReader();
    if (!reader) return reply({ ok: false }, 400);
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            length += value.byteLength;
            if (length > MAX_BODY_BYTES) { await reader.cancel(); return reply({ ok: false }, 413); }
            chunks.push(value);
        }
        const user = verifyInitData(Buffer.concat(chunks).toString('utf8'), env.TELEGRAM_BOT_TOKEN);
        if (!user) return reply({ ok: false }, 401);
        const database = ingestionConfig(env);
        const url = new URL(`${database.databaseUrl}/rest/v1/telegram_users`);
        url.searchParams.set('select', 'finok_user_id');
        url.searchParams.set('telegram_user_id', `eq.${user.id}`);
        url.searchParams.set('limit', '1');
        const response = await transport(url, { headers: { apikey: database.databaseKey, Authorization: `Bearer ${database.databaseKey}` }, cache: 'no-store', signal: AbortSignal.timeout(2500) });
        if (!response.ok) return reply({ ok: false }, 503);
        const rows: unknown = await response.json();
        if (!Array.isArray(rows) || rows.length > 1) return reply({ ok: false }, 503);
        const linked = rows.length === 1 && typeof rows[0]?.finok_user_id === 'string' && rows[0].finok_user_id.length > 0;
        return reply({ ok: true, telegramUserId: user.id, languageCode: user.languageCode, linked });
    } catch { return reply({ ok: false }, 503); }
}
