import 'server-only';
import { positiveMoney, normalizeCurrency, validateCreateOperation, type CreateOperationInput, type ValidationContext } from '../finance/domain';

export const PARSER_VERSION = 'lavi-text-1';
export const MAX_TEXT_LENGTH = 1000;
type FailureStatus = 'needs_account' | 'needs_category' | 'ambiguous' | 'unsupported' | 'invalid_amount' | 'invalid_currency' | 'invalid_transfer' | 'no_accounts';
export type Preview = { type: string; accounts: string[]; amounts: string[]; category: string | null; date: string; comment: string | null };
export type ParseResult = { status: 'parsed'; input: CreateOperationInput; preview: Preview; parserVersion: string } | { status: FailureStatus; message: string };
export type ParseContext = ValidationContext & { now: Date; utcOffsetMinutes: number; mutationId: string };
const messages: Record<FailureStatus, string> = {
  needs_account: 'Укажите счёт. Управлять счетами можно в Mini App.', needs_category: 'Укажите подходящую категорию в Mini App.',
  ambiguous: 'Есть несколько совпадений. Уточните название.', unsupported: 'Отправьте одну простую операцию, например «Кофе 350 с карты».',
  invalid_amount: 'Укажите положительную сумму, до четырёх знаков после запятой.', invalid_currency: 'Валюта должна совпадать с валютой счёта.',
  invalid_transfer: 'Для перевода нужны разные счета и обе суммы в разных валютах.', no_accounts: 'Сначала создайте счёт в Mini App.'
};
const failure = (status: FailureStatus): ParseResult => ({ status, message: messages[status] });
const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const accountAliases: Record<string, string[]> = { 'долларовая карта': ['долларовой карты'], наличные: ['наличных', 'нал', 'наличка'], тинькофф: ['тиньк', 'тбанк', 'т-банк'], сбер: ['сбербанк'] };
const categoryAliases: Record<string, string> = { кофе: 'кафе', кафе: 'кафе', магазин: 'продукты', продукты: 'продукты', такси: 'транспорт', транспорт: 'транспорт', зарплата: 'зарплата' };
const amountPattern = String.raw`(-?\d[\d \u00a0]*(?:[,.]\d+)?)`;
const currencyPattern = String.raw`(?:\s*(₽|[a-zA-Z]{3}))?`;

export function resolveAccountHint(name: string | undefined, context: ValidationContext) {
  const accounts = context.accounts.filter(a => a.telegram_user_id === context.ownerId && a.status === 'active' && a.deleted_at === null);
  if (!name) return accounts.length === 1 ? accounts : [];
  const normalized = normalize(name);
  const exact = accounts.filter(a => normalize(a.name) === normalized);
  if (exact.length) return exact;
  const canonical = Object.entries(accountAliases).find(([key, aliases]) => key === normalized || aliases.includes(normalized))?.[0];
  return canonical ? accounts.filter(a => normalize(a.name) === canonical || accountAliases[canonical].includes(normalize(a.name))) : [];
}
export function resolveCategoryHint(label: string, type: string, context: ValidationContext) {
  const categories = context.categories.filter(c => c.telegram_user_id === context.ownerId && c.deleted_at === null && c.kind === type);
  const exact = categories.filter(c => normalize(c.name) === normalize(label));
  const alias = categoryAliases[normalize(label)];
  const matched = exact.length ? exact : alias ? categories.filter(c => normalize(c.name) === alias) : [];
  return matched.length ? matched : categories.filter(c => c.is_system && normalize(c.name) === 'другое');
}

export function parseTextOperation(raw: string, context: ParseContext): ParseResult {
  if (typeof raw !== 'string' || raw.length > MAX_TEXT_LENGTH || !raw.trim()) return failure('unsupported');
  // Identifier-like input is never interpreted as an account/owner reference.
  if (/token|secret|password|api[_-]?key|initdata|cookie|telegram_user_id|owner_id|[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}/i.test(raw)) return failure('unsupported');
  if (/[\r\n;]|компенс|возмест|раздели|сплит|split|завтра|послезавтра|\d{1,2}[./]\d{1,2}[./]\d{2,4}/i.test(raw)) return failure('unsupported');
  if (/\d[eE][+-]?\d/.test(raw)) return failure('invalid_amount');
  if (!Number.isInteger(context.utcOffsetMinutes) || Math.abs(context.utcOffsetMinutes) > 840 || !Number.isFinite(context.now.getTime())) return failure('unsupported');
  let text = raw.trim().replace(/\u00a0/g, ' ');
  const dateWord = /^(сегодня|вчера)\s+/i.exec(text);
  const yesterday = dateWord?.[1].toLowerCase() === 'вчера';
  if (dateWord) text = text.slice(dateWord[0].length);
  if (/(?:^|\s)(сегодня|вчера|понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье|неделю|месяц)(?:\s|$)|\d{1,2}:\d{2}/i.test(text)) return failure('unsupported');
  const occurredAt = new Date(context.now.getTime() - (yesterday ? 86400000 : 0)).toISOString();
  const accounts = context.accounts.filter(a => a.telegram_user_id === context.ownerId && a.status === 'active' && a.deleted_at === null);
  if (!accounts.length) return failure('no_accounts');
  const transfer = /^(перев[её]л|перевод)\s+/i.test(text);
  const income = /^(зарплата|получил|доход)(?:\s|$)/i.test(text);
  const type = transfer ? 'transfer' : income ? 'income' : 'expense';
  let label: string, first: string, firstCurrency: string | undefined, accountName: string | undefined;
  let targetName: string | undefined, received: string | undefined, receivedCurrency: string | undefined;
  if (transfer) {
    const match = new RegExp(String.raw`^(?:перев[её]л|перевод)\s+${amountPattern}${currencyPattern}\s+с\s+(.+?)\s+на\s+(.+?)(?:\s+${amountPattern}${currencyPattern})?$`, 'i').exec(text);
    if (!match) return failure('invalid_transfer');
    [, first, firstCurrency, accountName, targetName, received, receivedCurrency] = match;
    label = 'Перевод';
  } else {
    const match = new RegExp(String.raw`^([^\d]+?)\s+${amountPattern}${currencyPattern}(?:\s+(?:с|со|на)\s+(.+))?$`, 'i').exec(text);
    if (!match) return failure('unsupported');
    [, label, first, firstCurrency, accountName] = match;
    label = label.trim();
  }
  const sources = resolveAccountHint(accountName, context);
  if (sources.length > 1) return failure('ambiguous');
  if (!sources.length) return failure('needs_account');
  const source = sources[0];
  const destinations = transfer ? resolveAccountHint(targetName, context) : [];
  if (transfer && destinations.length > 1) return failure('ambiguous');
  if (transfer && destinations.length !== 1) return failure('needs_account');
  const destination = destinations[0];
  if (transfer && source.id === destination.id) return failure('invalid_transfer');
  const parseAmount = (value: string) => {
    if (!/^-?(?:\d{1,3}(?: \d{3})+|\d+)(?:[.,]\d{1,4})?$/.test(value.trim())) throw new Error('invalid_amount');
    return positiveMoney(value.trim().replace(/ /g, ''));
  };
  let amount: string, incoming: string;
  try { amount = parseAmount(first); incoming = received ? parseAmount(received) : amount; }
  catch { return failure('invalid_amount'); }
  try {
    if (firstCurrency && normalizeCurrency(firstCurrency === '₽' ? 'RUB' : firstCurrency) !== source.currency) return failure('invalid_currency');
    if (receivedCurrency && normalizeCurrency(receivedCurrency === '₽' ? 'RUB' : receivedCurrency) !== destination?.currency) return failure('invalid_currency');
  } catch { return failure('invalid_currency'); }
  if (transfer && destination.currency !== source.currency && !received) return failure('invalid_transfer');
  const choices = resolveCategoryHint(label, type, context);
  if (!transfer && choices.length > 1) return failure('ambiguous');
  if (!transfer && !choices.length) return failure('needs_category');
  const category = choices[0];
  const parts: CreateOperationInput['parts'] = [{ account_id: source.id, direction: income ? 'in' : 'out', amount, currency: source.currency, sort_order: 0 }];
  if (transfer) parts.push({ account_id: destination.id, direction: 'in', amount: incoming, currency: destination.currency, sort_order: 1 });
  const validation = validateCreateOperation({ type, category_id: transfer ? null : category.id, description: transfer ? null : label, occurred_at: occurredAt, client_mutation_id: context.mutationId, parts }, context);
  if (validation.ok === false) return failure(validation.error.code === 'invalid_transfer' ? 'invalid_transfer' : 'unsupported');
  const localTime = new Date(Date.parse(occurredAt) + context.utcOffsetMinutes * 60000).toISOString().slice(0,16).replace('T',' ');
  const offset = context.utcOffsetMinutes;
  const zone = `UTC${offset >= 0 ? '+' : '−'}${String(Math.floor(Math.abs(offset)/60)).padStart(2,'0')}:${String(Math.abs(offset)%60).padStart(2,'0')}`;
  return { status: 'parsed', input: validation.value, parserVersion: PARSER_VERSION, preview: { type, accounts: parts.map(p => accounts.find(a => a.id === p.account_id)!.name), amounts: parts.map(p => `${p.amount} ${p.currency}`), category: transfer ? null : category.name, date: `${localTime} (${zone})`, comment: transfer ? null : label } };
}

export const confirmationKeyboard = { keyboard: [[{ text: 'Подтвердить' }], [{ text: 'Изменить' }, { text: 'Отменить' }]], resize_keyboard: true, one_time_keyboard: true };
export function confirmationAction(text: string): 'confirm' | 'cancel' | 'edit' | null {
  return ({ подтвердить: 'confirm', отменить: 'cancel', изменить: 'edit' } as const)[normalize(text) as 'подтвердить'] ?? null;
}
export function formatPreview(preview: Preview): string {
  const type = { expense: 'Расход', income: 'Доход', transfer: 'Перевод' }[preview.type];
  const lines = [`${type} распознан`, ...preview.amounts.map((amount,i) => `${preview.type === 'transfer' ? (i === 0 ? 'Откуда' : 'Куда') : 'Счёт'}: ${preview.accounts[i]} · ${amount}`)];
  if (preview.category) lines.push(`Категория: ${preview.category}`);
  lines.push(`Дата: ${preview.date}`);
  if (preview.comment) lines.push(`Комментарий: ${preview.comment}`);
  lines.push('Подтвердите запись. Для изменения отправьте операцию заново.');
  // Plain Telegram text. No parse_mode is supplied, so HTML/Markdown characters are literal.
  return lines.join('\n');
}
