import 'server-only';
import { createHash } from 'node:crypto';
import { confirmationAction, parseTextOperation, type ParseContext, type ParseResult } from '../text/parser';
import { safeAiText, AI_CONSENT_VERSION } from './contract';
import { aiToDomain } from './normalize';
import type { responsesParser } from './openai';
import type { AiRepository } from './repository';
const unavailable = (): ParseResult => ({ status: 'unsupported', message: 'Переформулируйте сообщение или откройте Mini App. Операция не создана.' });
/** Preparation only. Not imported by webhook/flow. This function has no draft/ledger write capability. */
export async function parseWithAi(text: string, context: ParseContext, messageKey: string,
  repository: AiRepository, provider: ReturnType<typeof responsesParser>): Promise<ParseResult> {
  if (text.trim().startsWith('/') || confirmationAction(text) || !safeAiText(text)) return unavailable();
  const deterministic = parseTextOperation(text, context);
  if (deterministic.status !== 'unsupported') return deterministic;
  if (!context.accounts.some(a => a.telegram_user_id === context.ownerId && a.status === 'active' && a.deleted_at === null)) return deterministic;
  try {
    const consent = await repository.preferences();
    if (!consent.ai_parser_enabled || consent.ai_consent_version !== AI_CONSENT_VERSION) return deterministic;
    // Only a trusted update/message identifier belongs here, never the raw text.
    if (!/^[A-Za-z0-9:_-]{1,128}$/.test(messageKey)) return unavailable();
    const reservation = await repository.reserve(createHash('sha256').update(messageKey).digest('hex'), provider.model);
    if (reservation.status !== 'allowed') return unavailable();
    let result;
    try { result = await provider.extract(text, context.now); }
    catch { await repository.finish(reservation.id, 'network_error', 0, 0); return unavailable(); }
    await repository.finish(reservation.id, result.ok === false ? result.error : 'success', result.inputTokens, result.outputTokens);
    if (result.ok === false) return unavailable();
    return aiToDomain(result.extraction, context);
  } catch { return unavailable(); }
}
