import 'server-only';
import { ingestionConfig } from '../config';
import { AI_CONSENT_VERSION, type AiError } from './contract';
type Env = Readonly<Record<string, string | undefined>>;
export type Preferences = { ai_parser_enabled: boolean; ai_consent_version: string | null; version: string };
export type Reservation = { status: 'allowed'; id: string } | { status: 'consent_required' | 'duplicate' | 'minute_limit' | 'daily_limit' | 'circuit_open' };
export class AiStorageError extends Error { constructor(public conflict = false) { super(conflict ? 'conflict' : 'AI_STORAGE_UNAVAILABLE'); } }
/** Owner comes exclusively from an authenticated server caller. Never pass request data as RPC args. */
export function aiRepository(owner: string, env: Env = process.env, transport: typeof fetch = fetch) {
  if (!/^[1-9]\d{0,18}$/.test(owner)) throw new AiStorageError();
  async function rpc<T>(name: string, args: object = {}): Promise<T> {
    try {
      const config = ingestionConfig(env);
      const r = await transport(`${config.databaseUrl}/rest/v1/rpc/${name}`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(5000),
        headers: { apikey: config.databaseKey, Authorization: `Bearer ${config.databaseKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...args, p_user: owner }) });
      if (!r.ok) { const error = await r.json().catch(() => ({})); throw new AiStorageError(error.code === '40001'); }
      const text = await r.text(); return text ? JSON.parse(text) as T : undefined as T;
    } catch (error) { throw error instanceof AiStorageError ? error : new AiStorageError(); }
  }
  return {
    preferences: () => rpc<Preferences>('telegram_ai_preferences'),
    consent: (enabled: boolean, version: string) => rpc<Preferences>('telegram_ai_preferences', { p_enabled: enabled, p_version: version, p_consent: enabled ? AI_CONSENT_VERSION : null }),
    reserve: (messageKey: string, model: string) => rpc<Reservation>('telegram_ai_reserve', { p_message_key: messageKey, p_model: model }),
    finish: (id: string, outcome: 'success' | AiError, inputTokens: number, outputTokens: number) => rpc<void>('telegram_ai_finish', { p_id: id, p_outcome: outcome, p_input: inputTokens, p_output: outputTokens })
  };
}
export type AiRepository = ReturnType<typeof aiRepository>;
