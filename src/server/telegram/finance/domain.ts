import 'server-only';

export type TelegramFinanceOperationType = 'expense' | 'income' | 'transfer';
export type TelegramFinancePartDirection = 'in' | 'out';
export type TelegramFinanceCategoryKind = 'expense' | 'income';
export type TelegramFinanceAccountType = 'cash' | 'bank' | 'card' | 'other';
// SQL bigint values use strings at the persistence boundary.
type Entity = { id: string; telegram_user_id: string; future_finok_id: string | null; version: string; created_at: string; updated_at: string; deleted_at: string | null };
export type TelegramFinanceAccount = Entity & { name: string; type: TelegramFinanceAccountType; status: 'active' | 'archived'; currency: string; opening_balance: string };
export type TelegramFinanceCategory = Entity & { name: string; kind: TelegramFinanceCategoryKind; icon: string | null; color: string | null; is_system: boolean; seed_key: string | null };
export type TelegramFinanceOperation = Entity & { type: TelegramFinanceOperationType; category_id: string | null; description: string | null; occurred_at: string; origin: 'telegram'; client_mutation_id: string };
export type TelegramFinanceOperationPart = Entity & { operation_id: string; account_id: string; direction: TelegramFinancePartDirection; amount: string; currency: string; sort_order: number };
export type CreateAccountInput = { name: string; type: TelegramFinanceAccountType; currency: string; opening_balance: string };
export type CreateCategoryInput = { name: string; kind: TelegramFinanceCategoryKind; icon?: string | null; color?: string | null };
export type CreateOperationPartInput = { account_id: string; direction: TelegramFinancePartDirection; amount: string; currency: string; sort_order: number };
export type CreateOperationInput = { type: TelegramFinanceOperationType; category_id?: string | null; description?: string | null; occurred_at: string; client_mutation_id: string; parts: CreateOperationPartInput[] };
export type ValidationErrorCode = 'invalid_money' | 'invalid_currency' | 'invalid_account' | 'invalid_category' | 'invalid_operation_type' | 'invalid_parts' | 'invalid_transfer' | 'category_kind_mismatch' | 'invalid_input';
export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: { code: ValidationErrorCode; message: string } };
export type OperationValidationResult = ValidationResult<CreateOperationInput>;
export type ValidationContext = { ownerId: string; accounts: readonly TelegramFinanceAccount[]; categories: readonly TelegramFinanceCategory[] };
const ZERO = BigInt('0');
const SCALE = BigInt('10000');
const MAX_UNITS = BigInt('99999999999999999999');

function fail(code: ValidationErrorCode): never { throw new Error(code); }
export function moneyToUnits(value: unknown): bigint {
  if (typeof value !== 'string' || !/^-?\d{1,16}(?:[.,]\d{1,4})?$/.test(value)) fail('invalid_money');
  const negative = value.startsWith('-');
  const [whole, fraction = ''] = value.replace('-', '').replace(',', '.').split('.');
  const units = BigInt(whole) * SCALE + BigInt(fraction.padEnd(4, '0'));
  return negative ? -units : units;
}
export function unitsToMoney(units: bigint): string {
  if (typeof units !== 'bigint' || units > MAX_UNITS || units < -MAX_UNITS) fail('invalid_money');
  const magnitude = units < ZERO ? -units : units;
  return `${units < ZERO ? '-' : ''}${magnitude / SCALE}.${String(magnitude % SCALE).padStart(4, '0')}`;
}
export function normalizeMoney(value: unknown): string { return unitsToMoney(moneyToUnits(value)); }
export function isDecimalMoney(value: unknown): value is string {
  try { moneyToUnits(value); return true; } catch { return false; }
}
export function positiveMoney(value: unknown): string {
  const units = moneyToUnits(value);
  if (units <= ZERO) fail('invalid_money');
  return unitsToMoney(units);
}
export function sumMoney(values: readonly string[]): string { return unitsToMoney(values.reduce((sum, value) => sum + moneyToUnits(value), ZERO)); }
export function compareMoney(left: string, right: string): -1 | 0 | 1 {
  const a = moneyToUnits(left), b = moneyToUnits(right);
  return a < b ? -1 : a > b ? 1 : 0;
}
export function normalizeCurrency(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z]{3}$/.test(value)) fail('invalid_currency');
  return value.toUpperCase();
}
function record(value: unknown, allowed: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('invalid_input');
  if (Object.keys(value).some(key => !allowed.includes(key))) fail('invalid_input');
  return value as Record<string, unknown>;
}
function name(value: unknown, code: ValidationErrorCode): string {
  if (typeof value !== 'string') fail(code);
  const normalized = value.trim();
  if (!normalized || Array.from(normalized).length > 100) fail(code);
  return normalized;
}
function uuid(value: unknown, code: ValidationErrorCode): string {
  if (typeof value !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value)) fail(code);
  return value.toLowerCase();
}
function optionalText(value: unknown, code: ValidationErrorCode): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') fail(code);
  return value;
}
function result<T>(validate: () => T): ValidationResult<T> {
  try { return { ok: true, value: validate() }; }
  catch (error) {
    const codes: ValidationErrorCode[] = ['invalid_money', 'invalid_currency', 'invalid_account', 'invalid_category', 'invalid_operation_type', 'invalid_parts', 'invalid_transfer', 'category_kind_mismatch', 'invalid_input'];
    const code = error instanceof Error && codes.includes(error.message as ValidationErrorCode) ? error.message as ValidationErrorCode : 'invalid_input';
    return { ok: false, error: { code, message: 'Проверьте данные операции.' } };
  }
}
export function validateCreateAccount(input: unknown): ValidationResult<CreateAccountInput> {
  return result(() => {
    const value = record(input, ['name', 'type', 'currency', 'opening_balance']);
    if (!['cash', 'bank', 'card', 'other'].includes(value.type as string)) fail('invalid_account');
    return { name: name(value.name, 'invalid_account'), type: value.type as TelegramFinanceAccountType, currency: normalizeCurrency(value.currency), opening_balance: normalizeMoney(value.opening_balance) };
  });
}
export function validateCreateCategory(input: unknown): ValidationResult<CreateCategoryInput> {
  return result(() => {
    const value = record(input, ['name', 'kind', 'icon', 'color']);
    if (value.kind !== 'expense' && value.kind !== 'income') fail('invalid_category');
    return { name: name(value.name, 'invalid_category'), kind: value.kind, icon: optionalText(value.icon, 'invalid_category'), color: optionalText(value.color, 'invalid_category') };
  });
}
function parseOperationPart(part: unknown, context: ValidationContext): CreateOperationPartInput {
  const item = record(part, ['account_id', 'direction', 'amount', 'currency', 'sort_order']);
  const accountId = uuid(item.account_id, 'invalid_account');
  const account = context.accounts.find(row => row.id === accountId && row.telegram_user_id === context.ownerId);
  if (!account || account.status !== 'active' || account.deleted_at !== null) fail('invalid_account');
  if (item.direction !== 'in' && item.direction !== 'out') fail('invalid_parts');
  if (!Number.isInteger(item.sort_order) || (item.sort_order as number) < 0 || (item.sort_order as number) > 2147483647) fail('invalid_parts');
  const currency = normalizeCurrency(item.currency);
  if (currency !== account.currency) fail('invalid_currency');
  return { account_id: accountId, direction: item.direction, amount: positiveMoney(item.amount), currency, sort_order: item.sort_order as number };
}
export function validateOperationPart(input: unknown, context: ValidationContext): ValidationResult<CreateOperationPartInput> {
  return result(() => parseOperationPart(input, context));
}
export function validateCreateOperation(input: unknown, context: ValidationContext): OperationValidationResult {
  return result(() => {
    const value = record(input, ['type', 'category_id', 'description', 'occurred_at', 'client_mutation_id', 'parts']);
    if (!['expense', 'income', 'transfer'].includes(value.type as string)) fail('invalid_operation_type');
    const type = value.type as TelegramFinanceOperationType;
    const occurredAt = value.occurred_at;
    // Require an explicit timezone and reject rollover dates rather than guessing locale.
    if (typeof occurredAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(occurredAt)) fail('invalid_input');
    if (occurredAt.startsWith('0000-')) fail('invalid_input');
    const date = new Date(occurredAt);
    if (!Number.isFinite(date.getTime()) || new Date(`${occurredAt.slice(0, 10)}T00:00:00Z`).toISOString().slice(0, 10) !== occurredAt.slice(0, 10)) fail('invalid_input');
    const description = optionalText(value.description, 'invalid_input');
    // SQL text has no length limit; this mutation boundary limits comments to 4000 code points.
    if (description !== null && Array.from(description).length > 4000) fail('invalid_input');
    const mutationId = uuid(value.client_mutation_id, 'invalid_input');
    if (!Array.isArray(value.parts) || value.parts.length !== (type === 'transfer' ? 2 : 1)) fail('invalid_parts');
    const parts = value.parts.map(part => parseOperationPart(part, context));
    if (new Set(parts.map(part => part.sort_order)).size !== parts.length) fail('invalid_parts');
    const categoryId = value.category_id == null ? null : uuid(value.category_id, 'invalid_category');
    if (type === 'transfer') {
      if (categoryId || parts[0].account_id === parts[1].account_id || new Set(parts.map(part => part.direction)).size !== 2) fail('invalid_transfer');
      if (parts[0].currency === parts[1].currency && compareMoney(parts[0].amount, parts[1].amount) !== 0) fail('invalid_transfer');
    } else {
      if (parts[0].direction !== (type === 'expense' ? 'out' : 'in')) fail('invalid_parts');
      if (categoryId) {
        const category = context.categories.find(row => row.id === categoryId && row.telegram_user_id === context.ownerId && row.deleted_at === null);
        if (!category) fail('invalid_category');
        if (category.kind !== type) fail('category_kind_mismatch');
      }
    }
    return { type, category_id: categoryId, description, occurred_at: date.toISOString(), client_mutation_id: mutationId, parts };
  });
}
