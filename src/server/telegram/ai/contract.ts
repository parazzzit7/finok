import 'server-only';
import { normalizeCurrency, positiveMoney } from '../finance/domain';

export const DEFAULT_AI_MODEL = 'gpt-6-luna';
export const AI_CONSENT_VERSION = 'lavi-ai-1';
export const AI_MAX_TEXT = 1000;
export const AI_MAX_OUTPUT = 800;
export const AI_TIMEOUT_MS = 8000;
export type AiExtraction = {
  status: 'parsed' | 'needs_clarification' | 'unsupported';
  operation_type: 'expense' | 'income' | 'transfer' | null;
  amount: string | null; currency: string | null;
  destination_amount: string | null; destination_currency: string | null;
  account_hint: string | null; destination_account_hint: string | null;
  category_hint: string | null;
  date_hint: 'current' | 'today' | 'yesterday' | 'unsupported';
  description: string | null; clarification_reason: string | null;
};
const nullableString = { type: ['string', 'null'] };
export const EXTRACTION_SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    status: { type: 'string', enum: ['parsed', 'needs_clarification', 'unsupported'] },
    operation_type: { type: ['string', 'null'], enum: ['expense', 'income', 'transfer', null] },
    amount: nullableString, currency: nullableString,
    destination_amount: nullableString, destination_currency: nullableString,
    account_hint: nullableString, destination_account_hint: nullableString, category_hint: nullableString,
    date_hint: { type: 'string', enum: ['current', 'today', 'yesterday', 'unsupported'] },
    description: nullableString, clarification_reason: nullableString
  },
  required: ['status', 'operation_type', 'amount', 'currency', 'destination_amount', 'destination_currency',
    'account_hint', 'destination_account_hint', 'category_hint', 'date_hint', 'description', 'clarification_reason']
} as const;
const identifier = /telegram[_\s-]*user[_\s-]*id|owner[_\s-]*id|[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}|(?:token|secret|password|api[_-]?key|initdata|cookie)\s*[=:]/i;
const hidden = /[\p{Cc}\p{Cf}]/u;
/** Fail closed before either parser or provider; never echo the rejected text. */
export function safeAiText(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > AI_MAX_TEXT || hidden.test(value)) return false;
  const normalized = value.normalize('NFKC');
  if (identifier.test(normalized)) return false;
  if (/[<>`{}\[\]]|игнорир|инструкци|системн\S*\s+промп?т|верни\s+sql|покажи\s+.*промп?т|ignore\s+.*(?:rules|instructions)/iu.test(normalized)) return false;
  // Questions, negation, hypothetical/future, multiple operations and unsupported media are not facts.
  if (/[?;\n]|(?:^|\s)(?:не|нет|если|завтра|послезавтра|сколько|как|можно|хочу|планирую|вероятно|возможно)(?:\s|$)|компенсац|возмещ|раздели|сплит|split|ocr|голос|фото/iu.test(normalized)) return false;
  return !normalized.split(/\s+/).some(word => /[а-яё]/iu.test(word) && /[a-z]/i.test(word));
}
function boundedText(value: unknown, limit: number): value is string | null {
  return value === null || (typeof value === 'string' && value.trim().length > 0 && value.length <= limit && !hidden.test(value) && !identifier.test(value));
}
export function validateExtraction(value: unknown): AiExtraction | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const x = { ...value } as Record<string, unknown>;
  if (Object.keys(x).length !== EXTRACTION_SCHEMA.required.length || Object.keys(x).some(k => !EXTRACTION_SCHEMA.required.includes(k as never))) return null;
  if (!['parsed', 'needs_clarification', 'unsupported'].includes(x.status as string)
    || ![null, 'expense', 'income', 'transfer'].includes(x.operation_type as null | string)
    || !['current', 'today', 'yesterday', 'unsupported'].includes(x.date_hint as string)) return null;
  for (const key of ['account_hint', 'destination_account_hint', 'category_hint']) if (!boundedText(x[key], 100)) return null;
  if (!boundedText(x.description, 300) || !boundedText(x.clarification_reason, 200)) return null;
  try {
    for (const key of ['amount', 'destination_amount']) if (x[key] !== null) x[key] = positiveMoney(x[key]);
    for (const key of ['currency', 'destination_currency']) if (x[key] !== null) x[key] = normalizeCurrency(x[key]);
  } catch { return null; }
  if (x.status === 'parsed') {
    if (!x.operation_type || !x.amount || x.date_hint === 'unsupported' || x.clarification_reason !== null) return null;
    if (x.operation_type === 'transfer') { if (!x.account_hint || !x.destination_account_hint || x.category_hint !== null) return null; }
    else if (x.destination_amount !== null || x.destination_currency !== null || x.destination_account_hint !== null) return null;
  } else if (x.operation_type !== null || x.amount !== null || x.currency !== null || x.destination_amount !== null || x.destination_currency !== null) return null;
  return x as AiExtraction;
}
export type AiError = 'refusal' | 'invalid_output' | 'timeout' | 'provider_auth' | 'provider_rate' | 'provider_error' | 'network_error';
export type AiResult = { ok: true; extraction: AiExtraction; inputTokens: number; outputTokens: number }
  | { ok: false; error: AiError; inputTokens: number; outputTokens: number };
