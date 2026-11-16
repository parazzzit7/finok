import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMoney, moneyToUnits, unitsToMoney, positiveMoney, sumMoney, compareMoney, normalizeCurrency, validateCreateAccount, validateCreateCategory, validateCreateOperation, validateOperationPart, type TelegramFinanceAccount, type TelegramFinanceCategory } from '../src/server/telegram/finance/domain';
const id = (digit: string) => `${digit.repeat(8)}-${digit.repeat(4)}-${digit.repeat(4)}-${digit.repeat(4)}-${digit.repeat(12)}`;
const metadata = { telegram_user_id: '42', future_finok_id: null, version: '1', created_at: '2026-11-16T00:00:00Z', updated_at: '2026-11-16T00:00:00Z', deleted_at: null };
const accounts: TelegramFinanceAccount[] = [
  { ...metadata, id: id('1'), name: 'Cash', type: 'cash', status: 'active', currency: 'RUB', opening_balance: '0.0000' },
  { ...metadata, id: id('2'), name: 'Bank', type: 'bank', status: 'active', currency: 'RUB', opening_balance: '0.0000' },
  { ...metadata, id: id('3'), name: 'Dollar', type: 'bank', status: 'active', currency: 'USD', opening_balance: '0.0000' }
];
const categories: TelegramFinanceCategory[] = [
  { ...metadata, id: id('4'), name: 'Food', kind: 'expense', icon: null, color: null, is_system: false, seed_key: null },
  { ...metadata, id: id('5'), name: 'Salary', kind: 'income', icon: null, color: null, is_system: false, seed_key: null }
];
const context = { ownerId: '42', accounts, categories };
const part = { account_id: id('1'), direction: 'out', amount: '10', currency: 'RUB', sort_order: 0 };
const expense = { type: 'expense', category_id: id('4'), occurred_at: '2026-11-16T12:30:00Z', client_mutation_id: id('6'), parts: [part] };
const transfer = { ...expense, type: 'transfer', category_id: null, parts: [part, { ...part, account_id: id('2'), direction: 'in', sort_order: 1 }] };

for (const [input, expected] of [['10', '10.0000'], ['10.5', '10.5000'], ['10.5000', '10.5000'], ['0.0001', '0.0001'], ['-10.5', '-10.5000'], ['10,5', '10.5000'], ['00010.50', '10.5000'], ['-0', '0.0000'], ['9999999999999999.9999', '9999999999999999.9999']]) {
  test(`normalizes decimal money ${input}`, () => assert.equal(normalizeMoney(input), expected));
}
for (const invalid of ['0.00001', '10000000000000000', '1e3', 'NaN', 'Infinity', '1 0', ' 10', '10 ', '1,2.3', '.5', '10.']) {
  test(`rejects invalid money ${invalid}`, () => assert.throws(() => normalizeMoney(invalid), /invalid_money/));
}
test('rejects numeric API money, zero/negative parts and summation overflow', () => {
  assert.throws(() => normalizeMoney(0.1), /invalid_money/);
  for (const value of ['0', '-1', '-0.0000']) assert.throws(() => positiveMoney(value), /invalid_money/);
  assert.equal(sumMoney(['0.1', '0.2']), '0.3000');
  assert.equal(compareMoney('0001,5', '1.5000'), 0);
  assert.equal(unitsToMoney(moneyToUnits('-0.0001')), '-0.0001');
  assert.throws(() => sumMoney(['9999999999999999.9999', '0.0001']), /invalid_money/);
});
test('currency normalization validates format only', () => {
  for (const value of ['RUB', 'rub', 'USD', 'xyz']) assert.equal(normalizeCurrency(value), value.toUpperCase());
  for (const value of ['RU', 'RUBB', 'R1B', ' RUB', 'R B', 'РУБ']) assert.throws(() => normalizeCurrency(value), /invalid_currency/);
});
test('accounts and categories normalize SQL-aligned inputs and reject owner injection', () => {
  const account = { name: '  Cash  ', type: 'cash', currency: 'rub', opening_balance: '-1,5' };
  assert.deepEqual(validateCreateAccount(account), { ok: true, value: { name: 'Cash', type: 'cash', currency: 'RUB', opening_balance: '-1.5000' } });
  assert.equal(validateCreateAccount({ ...account, telegram_user_id: '99' }).ok, false);
  assert.equal(validateCreateAccount({ ...account, name: 'a'.repeat(101) }).ok, false);
  assert.equal(validateCreateAccount({ ...account, type: 'unknown' }).ok, false);
  assert.equal(validateCreateCategory({ name: ' Food ', kind: 'expense', icon: null, color: 'custom SQL text' }).ok, true);
  assert.equal(validateCreateCategory({ name: '', kind: 'expense' }).ok, false);
  assert.equal(validateCreateCategory({ name: 'Food', kind: 'unknown' }).ok, false);
});
test('valid expense, income, equal-currency and explicit FX transfers', () => {
  assert.equal(validateCreateOperation(expense, context).ok, true);
  assert.equal(validateCreateOperation({ ...expense, type: 'income', category_id: id('5'), parts: [{ ...part, direction: 'in' }] }, context).ok, true);
  assert.equal(validateCreateOperation(transfer, context).ok, true);
  assert.equal(validateCreateOperation({ ...transfer, parts: [part, { ...transfer.parts[1], account_id: id('3'), currency: 'USD', amount: '0.1' }] }, context).ok, true);
});
const invalidOperations: Array<[string, unknown]> = [
  ['expense incoming', { ...expense, parts: [{ ...part, direction: 'in' }] }],
  ['income outgoing', { ...expense, type: 'income', category_id: null }],
  ['one-part transfer', { ...transfer, parts: [part] }],
  ['two outgoing', { ...transfer, parts: [part, { ...transfer.parts[1], direction: 'out' }] }],
  ['same account', { ...transfer, parts: [part, { ...transfer.parts[1], account_id: part.account_id }] }],
  ['unequal same-currency amounts', { ...transfer, parts: [part, { ...transfer.parts[1], amount: '9' }] }],
  ['category mismatch', { ...expense, category_id: id('5') }],
  ['transfer category', { ...transfer, category_id: id('4') }],
  ['client owner', { ...expense, telegram_user_id: '99' }],
  ['duplicate order', { ...transfer, parts: [part, { ...transfer.parts[1], sort_order: 0 }] }],
  ['unknown type', { ...expense, type: 'unknown' }],
  ['unknown direction', { ...expense, parts: [{ ...part, direction: 'unknown' }] }],
  ['zero amount', { ...expense, parts: [{ ...part, amount: '0' }] }],
  ['missing UUID', { ...expense, client_mutation_id: 'invalid' }],
  ['invalid date', { ...expense, occurred_at: '2026-02-30T00:00:00Z' }],
  ['missing timezone', { ...expense, occurred_at: '2026-11-16T00:00:00' }],
  ['long description', { ...expense, description: 'a'.repeat(4001) }]
];
for (const [label, input] of invalidOperations) test(`rejects ${label}`, () => assert.equal(validateCreateOperation(input, context).ok, false));
test('tenant, archive, deleted category and currency checks precede acceptance', () => {
  assert.equal(validateCreateOperation(expense, { ...context, ownerId: '99' }).ok, false);
  assert.equal(validateCreateOperation(expense, { ...context, accounts: accounts.map(a => ({ ...a, status: 'archived' })) }).ok, false);
  assert.equal(validateCreateOperation(expense, { ...context, categories: categories.map(c => ({ ...c, telegram_user_id: '99' })) }).ok, false);
  assert.equal(validateCreateOperation(expense, { ...context, categories: categories.map(c => ({ ...c, deleted_at: '2026-11-16T00:00:00Z' })) }).ok, false);
  assert.equal(validateCreateOperation({ ...expense, parts: [{ ...part, currency: 'USD' }] }, context).ok, false);
});

test('part validator enforces tenant, position and money independently', () => {
  assert.equal(validateOperationPart(part, context).ok, true);
  assert.equal(validateOperationPart({ ...part, sort_order: -1 }, context).ok, false);
  assert.equal(validateOperationPart({ ...part, sort_order: 0.5 }, context).ok, false);
  assert.equal(validateOperationPart({ ...part, telegram_user_id: '99' }, context).ok, false);
});
test('timezone offsets are explicit and calendar rollovers are rejected', () => {
  const result = validateCreateOperation({ ...expense, occurred_at: '2026-11-16T15:30:00+03:00' }, context);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.value.occurred_at, '2026-11-16T12:30:00.000Z');
  assert.equal(validateCreateOperation({ ...expense, occurred_at: '0000-01-01T00:00:00Z' }, context).ok, false);
});
