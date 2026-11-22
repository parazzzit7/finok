import 'server-only';
import { validateCreateOperation } from '../finance/domain';
import { resolveAccountHint, resolveCategoryHint, PARSER_VERSION, type ParseContext, type ParseResult } from '../text/parser';
import type { AiExtraction } from './contract';
const fail = (status: Exclude<ParseResult['status'], 'parsed'>): ParseResult => ({ status, message: 'Уточните операцию или откройте Mini App. Запись требует подтверждения.' });
/** Hints never carry identifiers. Domain validation is the final authority, before any draft. */
export function aiToDomain(x: AiExtraction, context: ParseContext): ParseResult {
  if (x.status !== 'parsed' || !x.operation_type || !x.amount || x.date_hint === 'unsupported') return fail('unsupported');
  const accounts = context.accounts.filter(a => a.telegram_user_id === context.ownerId && a.status === 'active' && a.deleted_at === null);
  if (!accounts.length) return fail('no_accounts');
  const sources = resolveAccountHint(x.account_hint ?? undefined, context);
  if (sources.length > 1) return fail('ambiguous');
  if (sources.length !== 1) return fail('needs_account');
  const source = sources[0], transfer = x.operation_type === 'transfer';
  const destinations = transfer ? resolveAccountHint(x.destination_account_hint ?? undefined, context) : [];
  if (transfer && (!x.destination_account_hint || destinations.length !== 1)) return fail('invalid_transfer');
  const destination = destinations[0];
  if (x.currency && x.currency !== source.currency || x.destination_currency && x.destination_currency !== destination?.currency) return fail('invalid_currency');
  if (transfer && (destination.id === source.id || source.currency !== destination.currency && !x.destination_amount)) return fail('invalid_transfer');
  const owned = context.categories.filter(c => c.telegram_user_id === context.ownerId && c.deleted_at === null);
  const normalize = (s: string) => s.normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').trim();
  if (!transfer && x.category_hint && owned.some(c => normalize(c.name) === normalize(x.category_hint!) && c.kind !== x.operation_type)
    && !owned.some(c => normalize(c.name) === normalize(x.category_hint!) && c.kind === x.operation_type)) return fail('needs_category');
  const categories = transfer ? [] : resolveCategoryHint(x.category_hint ?? '', x.operation_type, context);
  if (!transfer && categories.length !== 1) return fail(categories.length ? 'ambiguous' : 'needs_category');
  const occurred = new Date(context.now.getTime() - (x.date_hint === 'yesterday' ? 86400000 : 0));
  if (!Number.isFinite(occurred.getTime()) || context.utcOffsetMinutes !== 180) return fail('unsupported');
  const parts = [{ account_id: source.id, direction: x.operation_type === 'income' ? 'in' : 'out', amount: x.amount, currency: source.currency, sort_order: 0 }];
  if (transfer) parts.push({ account_id: destination.id, direction: 'in', amount: x.destination_amount ?? x.amount, currency: destination.currency, sort_order: 1 });
  const validation = validateCreateOperation({ type: x.operation_type, category_id: transfer ? null : categories[0].id,
    description: x.description, occurred_at: occurred.toISOString(), client_mutation_id: context.mutationId, parts }, context);
  if (validation.ok === false) return fail(validation.error.code === 'invalid_transfer' ? 'invalid_transfer' : 'unsupported');
  return { status: 'parsed', input: validation.value, parserVersion: PARSER_VERSION, preview: {
    type: x.operation_type, accounts: parts.map(p => accounts.find(a => a.id === p.account_id)!.name), amounts: parts.map(p => `${p.amount} ${p.currency}`),
    category: transfer ? null : categories[0].name, date: new Date(occurred.getTime() + 180 * 60000).toISOString().slice(0, 16).replace('T', ' ') + ' (UTC+03:00)', comment: x.description
  } };
}
