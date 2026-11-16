import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const path = join(process.cwd(), 'supabase/telegram-ingestion/migrations/20261116072255_telegram_finance_schema.sql');
const sql = readFileSync(path, 'utf8');
const tables = ['telegram_finance_accounts', 'telegram_finance_categories', 'telegram_finance_operations', 'telegram_finance_operation_parts'];
function table(name: string) {
  const match = sql.match(new RegExp(`create table public\\.${name} \\(([\\s\\S]*?)\\n\\);`, 'i'));
  assert.ok(match, `missing ${name}`);
  return match[1];
}

test('migration defines exactly four tenant-owned tables and retains identity metadata', () => {
  const found = [...sql.matchAll(/create table public\.(telegram_finance_\w+)/gi)].map(match => match[1]);
  assert.deepEqual(found, tables);
  for (const name of tables) {
    const definition = table(name);
    assert.match(definition, /id uuid primary key/i);
    assert.match(definition, /telegram_user_id bigint not null references public\.telegram_users\(telegram_user_id\) on delete restrict/i);
    assert.match(definition, /future_finok_id uuid/i);
    assert.match(definition, /version bigint not null default 1 check \(version > 0\)/i);
    assert.match(definition, /created_at timestamptz not null/i);
    assert.match(definition, /updated_at timestamptz not null/i);
    assert.match(definition, /deleted_at timestamptz/i);
    assert.match(sql, new RegExp(`create index ${name.replace('operation_parts', 'parts')}_owner_state`, 'i'));
  }
});

test('money is decimal, positive where required and currency is three uppercase letters', () => {
  assert.match(table('telegram_finance_accounts'), /opening_balance numeric\(20,4\).*'NaN'::numeric/i);
  assert.match(table('telegram_finance_operation_parts'), /amount numeric\(20,4\) not null check \(amount > 0 and amount <> 'NaN'::numeric\)/i);
  for (const name of ['telegram_finance_accounts', 'telegram_finance_operation_parts']) {
    assert.match(table(name), /currency char\(3\) not null check \(currency ~ '\^\[A-Z\]\{3\}\$'\)/i);
  }
  assert.doesNotMatch(sql, /\b(?:float|float4|float8|double\s+precision|real)\b/i);
});

test('tenant-scoped references and idempotency prevent cross-user associations', () => {
  const operations = table('telegram_finance_operations');
  const parts = table('telegram_finance_operation_parts');
  assert.match(operations, /unique \(telegram_user_id, client_mutation_id\)/i);
  assert.match(operations, /foreign key \(telegram_user_id, category_id\)\s+references public\.telegram_finance_categories\(telegram_user_id, id\) on delete restrict/i);
  assert.match(parts, /foreign key \(telegram_user_id, operation_id\)\s+references public\.telegram_finance_operations\(telegram_user_id, id\) on delete restrict/i);
  assert.match(parts, /foreign key \(telegram_user_id, account_id\)\s+references public\.telegram_finance_accounts\(telegram_user_id, id\) on delete restrict/i);
  assert.doesNotMatch(sql, /on\s+delete\s+cascade/i);
  for (const name of ['telegram_finance_operations_owner_date', 'telegram_finance_parts_account', 'telegram_finance_parts_operation']) assert.match(sql, new RegExp(`create index ${name}`, 'i'));
});

test('account, category, operation and part types have explicit constraints', () => {
  assert.match(table('telegram_finance_accounts'), /type in \('cash', 'bank', 'card', 'other'\)/i);
  assert.match(table('telegram_finance_accounts'), /status in \('active', 'archived'\)/i);
  assert.match(table('telegram_finance_categories'), /kind in \('expense', 'income'\)/i);
  assert.match(table('telegram_finance_operations'), /type in \('expense', 'income', 'transfer'\)/i);
  assert.match(table('telegram_finance_operation_parts'), /direction in \('in', 'out'\)/i);
});

test('all tables use forced RLS and service-role privileges', () => {
  for (const name of tables) {
    assert.match(sql, new RegExp(`alter table public\\.${name} enable row level security`, 'i'));
    assert.match(sql, new RegExp(`alter table public\\.${name} force row level security`, 'i'));
  }
  assert.match(sql, /revoke all on public\.telegram_finance_accounts,[\s\S]*?telegram_finance_operation_parts from public, anon, authenticated/i);
  assert.match(sql, /grant all on public\.telegram_finance_accounts,[\s\S]*?telegram_finance_operation_parts to service_role/i);
  assert.doesNotMatch(sql, /create\s+policy/i);
});

test('starter categories are tenant-scoped, concurrency-safe and function execution is restricted', () => {
  assert.match(sql, /create unique index telegram_finance_categories_active_name\s+on public\.telegram_finance_categories \(telegram_user_id, kind, lower\(btrim\(name\)\)\) where deleted_at is null/i);
  assert.match(sql, /create unique index telegram_finance_categories_seed_key\s+on public\.telegram_finance_categories \(telegram_user_id, seed_key\) where seed_key is not null/i);
  assert.match(sql, /on conflict do nothing/i);
  assert.match(sql, /telegram_finance_seed_categories\(p_telegram_user_id bigint\)[\s\S]*?security invoker set search_path = pg_catalog, public/i);
  assert.match(sql, /p_telegram_user_id is null or p_telegram_user_id <= 0/i);
  assert.match(sql, /select 1 from public\.telegram_users where telegram_user_id = p_telegram_user_id/i);
  assert.match(sql, /revoke all on function public\.telegram_finance_seed_categories\(bigint\) from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.telegram_finance_seed_categories\(bigint\) to service_role/i);
  assert.doesNotMatch(sql, /security\s+definer/i);
  for (const name of ['Продукты', 'Кафе', 'Транспорт', 'Покупки', 'Дом', 'Здоровье', 'Другое', 'Зарплата', 'Перевод', 'Другой доход']) assert.ok(sql.includes(`'${name}'`));
});
