import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_AUTH_AGE_SECONDS = 600;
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
