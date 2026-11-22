import 'server-only';
import { allowedSessionOrigin, requireTelegramSession } from '../webSession';
import { aiRepository, AiStorageError } from './repository';
import { AI_CONSENT_VERSION } from './contract';
type Env = Readonly<Record<string, string | undefined>>;
export async function handleAiPreferences(request: Request, env: Env = process.env, transport: typeof fetch = fetch): Promise<Response> {
  const reply = (data: object, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
  const error = (code: string, status: number) => reply({ ok: false, error: code }, status);
  try {
    if (!['GET', 'PATCH'].includes(request.method) || new URL(request.url).search) return error('invalid_request', 400);
    if (request.method === 'PATCH' && !allowedSessionOrigin(request, env)) return error('invalid_origin', 403);
    const session = await requireTelegramSession(request, env, transport);
    if (!session) return error('unauthorized', 401);
    const repository = aiRepository(session.telegram_user_id, env, transport);
    if (request.method === 'GET') return reply({ ok: true, preferences: await repository.preferences() });
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return error('unsupported_media_type', 415);
    const reader = request.body?.getReader(); if (!reader) return error('invalid_request', 400);
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength; if (size > 2048) { await reader.cancel(); return error('payload_too_large', 413); } chunks.push(value); }
    let input; try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return error('invalid_request', 400); }
    if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !['enabled', 'version', 'consent_version'].includes(key))) return error('invalid_request', 400);
    if (typeof input.enabled !== 'boolean' || typeof input.version !== 'string' || !/^(0|[1-9]\d{0,18})$/.test(input.version) || BigInt(input.version) > BigInt('9223372036854775807')
      || input.enabled && input.consent_version !== AI_CONSENT_VERSION || !input.enabled && input.consent_version != null) return error('invalid_request', 400);
    return reply({ ok: true, preferences: await repository.consent(input.enabled, input.version) });
  } catch (e) { return e instanceof AiStorageError && e.conflict ? error('conflict', 409) : error('internal_error', 500); }
}
