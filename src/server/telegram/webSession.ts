import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { ingestionConfig } from './config';
import { verifyInitData } from './initData';

export const SESSION_COOKIE = 'lavi_tg_session';
export const SESSION_SECONDS = 43200;
type Env = Readonly<Record<string, string | undefined>>;
export type TelegramWebSession = { id: string; telegram_user_id: string; expires_at: string; revoked_at: string | null; first_name: string | null; username: string | null; linked: boolean };
export function hashSessionToken(token: string): string { return createHash('sha256').update(token).digest('hex'); }
function cookieToken(request: Request): string | null {
  const values = (request.headers.get('cookie') ?? '').split(';').map(part => part.trim()).filter(part => part.startsWith(`${SESSION_COOKIE}=`));
  if (values.length !== 1) return null;
  const value = values[0].slice(SESSION_COOKIE.length + 1);
  return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}
function cookie(value: string, env: Env, expired = false) {
  return `${SESSION_COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${expired ? 0 : SESSION_SECONDS}${env.NODE_ENV === 'production' ? '; Secure' : ''}`;
}
function reply(body: object, status = 200): Response { return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } }); }
function failure(code: string, status: number) { return reply({ ok: false, error: code }, status); }
export function allowedSessionOrigin(request: Request, env: Env): boolean {
  const origin = request.headers.get('origin');
  if (!origin || origin === 'null') return false;
  const configured = [env.TELEGRAM_MINI_APP_URL, ...[env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL].filter(Boolean).map(host => `https://${host}`)];
  // Local development is explicit and never trusts forwarded host headers.
  if (env.NODE_ENV !== 'production') {
    const url = new URL(request.url);
    if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) configured.push(url.origin);
  }
  return configured.some(value => { try { return Boolean(value && new URL(value).origin === origin); } catch { return false; } });
}
async function rpc(name: string, body: object, env: Env, transport: typeof fetch): Promise<unknown> {
  const config = ingestionConfig(env);
  const response = await transport(`${config.databaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: config.databaseKey, Authorization: `Bearer ${config.databaseKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error('session_storage_unavailable');
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
function activeSession(value: unknown): TelegramWebSession | null {
  if (!value || typeof value !== 'object') return null;
  const session = value as TelegramWebSession;
  if (typeof session.id !== 'string' || typeof session.telegram_user_id !== 'string' || !/^[1-9]\d*$/.test(session.telegram_user_id)) return null;
  if (session.revoked_at !== null || !Number.isFinite(Date.parse(session.expires_at)) || Date.parse(session.expires_at) <= Date.now()) return null;
  return session;
}
export async function requireTelegramSession(request: Request, env: Env = process.env, transport: typeof fetch = fetch): Promise<TelegramWebSession | null> {
  const token = cookieToken(request);
  if (!token) return null;
  return activeSession(await rpc('telegram_web_session_get', { p_hash: hashSessionToken(token) }, env, transport));
}
function authenticated(session: TelegramWebSession): Response {
  return reply({ ok: true, authenticated: true, user: { id: session.telegram_user_id, firstName: session.first_name, username: session.username }, linked: session.linked === true });
}
export async function handleMiniAppSession(request: Request, env: Env = process.env, transport: typeof fetch = fetch): Promise<Response> {
  if (request.method === 'POST' || request.method === 'DELETE') {
    if (!allowedSessionOrigin(request, env)) return failure('invalid_origin', 403);
  }
  try {
    if (request.method === 'GET') {
      const session = await requireTelegramSession(request, env, transport);
      return session ? authenticated(session) : failure('unauthorized', 401);
    }
    if (request.method === 'DELETE') {
      const token = cookieToken(request);
      if (token) await rpc('telegram_web_session_revoke', { p_hash: hashSessionToken(token) }, env, transport);
      const response = reply({ ok: true });
      response.headers.set('Set-Cookie', cookie('', env, true));
      return response;
    }
    if (request.method !== 'POST') return failure('invalid_request', 400);
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return failure('unsupported_media_type', 415);
    const reader = request.body?.getReader();
    if (!reader) return failure('invalid_request', 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16384) { await reader.cancel(); return failure('payload_too_large', 413); }
      chunks.push(value);
    }
    let input: unknown;
    try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return failure('invalid_request', 400); }
    if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => key !== 'initData')) return failure('invalid_request', 400);
    const initData = (input as { initData?: unknown }).initData;
    if (typeof initData !== 'string' || !initData) return failure('invalid_request', 400);
    if (Buffer.byteLength(initData, 'utf8') > 8192) return failure('payload_too_large', 413);
    if (!env.TELEGRAM_BOT_TOKEN) return failure('internal_error', 500);
    const user = verifyInitData(initData, env.TELEGRAM_BOT_TOKEN);
    if (!user) return failure('invalid_init_data', 401);
    const profile = JSON.parse(new URLSearchParams(initData).get('user')!) as Record<string, unknown>;
    const firstName = typeof profile.first_name === 'string' ? Array.from(profile.first_name).slice(0, 128).join('') : null;
    const username = typeof profile.username === 'string' && /^[A-Za-z0-9_]{1,32}$/.test(profile.username) ? profile.username : null;
    const token = randomBytes(32).toString('base64url');
    const previous = cookieToken(request);
    const session = activeSession(await rpc('telegram_web_session_create', {
      p_user_id: String(user.id), p_hash: hashSessionToken(token), p_previous_hash: previous ? hashSessionToken(previous) : null,
      p_agent_hash: request.headers.get('user-agent') ? hashSessionToken(request.headers.get('user-agent')!) : null,
      p_first_name: firstName, p_username: username, p_language: user.languageCode
    }, env, transport));
    if (!session || session.telegram_user_id !== String(user.id)) return failure('internal_error', 500);
    const response = authenticated(session);
    response.headers.set('Set-Cookie', cookie(token, env));
    return response;
  } catch { return failure('internal_error', 500); }
}
