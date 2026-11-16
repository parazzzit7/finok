-- Additive schema for the dedicated Telegram project only. Do not apply to FinOK storage.
begin;

create table public.telegram_finance_accounts (
  id uuid primary key default gen_random_uuid(),
  telegram_user_id bigint not null references public.telegram_users(telegram_user_id) on delete restrict,
  future_finok_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  type text not null check (type in ('cash', 'bank', 'card', 'other')),
  status text not null default 'active' check (status in ('active', 'archived')),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  opening_balance numeric(20,4) not null default 0 check (opening_balance <> 'NaN'::numeric),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (telegram_user_id, id)
);

create table public.telegram_finance_categories (
  id uuid primary key default gen_random_uuid(),
  telegram_user_id bigint not null references public.telegram_users(telegram_user_id) on delete restrict,
  future_finok_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  kind text not null check (kind in ('expense', 'income')),
  icon text,
  color text,
  is_system boolean not null default false,
  seed_key text,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (telegram_user_id, id)
);

create unique index telegram_finance_categories_active_name
  on public.telegram_finance_categories (telegram_user_id, kind, lower(btrim(name))) where deleted_at is null;
create unique index telegram_finance_categories_seed_key
  on public.telegram_finance_categories (telegram_user_id, seed_key) where seed_key is not null;

create table public.telegram_finance_operations (
  id uuid primary key default gen_random_uuid(),
  telegram_user_id bigint not null references public.telegram_users(telegram_user_id) on delete restrict,
  future_finok_id uuid,
  type text not null check (type in ('expense', 'income', 'transfer')),
  category_id uuid,
  description text,
  occurred_at timestamptz not null,
  origin text not null default 'telegram' check (origin = 'telegram'),
  client_mutation_id uuid not null,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (telegram_user_id, id),
  unique (telegram_user_id, client_mutation_id),
  foreign key (telegram_user_id, category_id)
    references public.telegram_finance_categories(telegram_user_id, id) on delete restrict
);

-- The next stage's atomic RPC enforces the expense/income/transfer part count,
-- direction, account currency and category kind. Multiple parts remain possible.
create table public.telegram_finance_operation_parts (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null,
  telegram_user_id bigint not null references public.telegram_users(telegram_user_id) on delete restrict,
  future_finok_id uuid,
  account_id uuid not null,
  direction text not null check (direction in ('in', 'out')),
  amount numeric(20,4) not null check (amount > 0 and amount <> 'NaN'::numeric),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  sort_order integer not null check (sort_order >= 0),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (telegram_user_id, operation_id, sort_order),
  foreign key (telegram_user_id, operation_id)
    references public.telegram_finance_operations(telegram_user_id, id) on delete restrict,
  foreign key (telegram_user_id, account_id)
    references public.telegram_finance_accounts(telegram_user_id, id) on delete restrict
);

create index telegram_finance_accounts_owner_state on public.telegram_finance_accounts(telegram_user_id, deleted_at);
create index telegram_finance_accounts_future on public.telegram_finance_accounts(future_finok_id) where future_finok_id is not null;
create index telegram_finance_categories_owner_state on public.telegram_finance_categories(telegram_user_id, deleted_at);
create index telegram_finance_categories_future on public.telegram_finance_categories(future_finok_id) where future_finok_id is not null;
create index telegram_finance_operations_owner_date on public.telegram_finance_operations(telegram_user_id, occurred_at desc) where deleted_at is null;
create index telegram_finance_operations_owner_state on public.telegram_finance_operations(telegram_user_id, deleted_at);
create index telegram_finance_operations_category on public.telegram_finance_operations(telegram_user_id, category_id);
create index telegram_finance_operations_future on public.telegram_finance_operations(future_finok_id) where future_finok_id is not null;
create index telegram_finance_parts_owner_state on public.telegram_finance_operation_parts(telegram_user_id, deleted_at);
create index telegram_finance_parts_account on public.telegram_finance_operation_parts(telegram_user_id, account_id);
create index telegram_finance_parts_operation on public.telegram_finance_operation_parts(telegram_user_id, operation_id);
create index telegram_finance_parts_future on public.telegram_finance_operation_parts(future_finok_id) where future_finok_id is not null;

alter table public.telegram_finance_accounts enable row level security;
alter table public.telegram_finance_accounts force row level security;
alter table public.telegram_finance_categories enable row level security;
alter table public.telegram_finance_categories force row level security;
alter table public.telegram_finance_operations enable row level security;
alter table public.telegram_finance_operations force row level security;
alter table public.telegram_finance_operation_parts enable row level security;
alter table public.telegram_finance_operation_parts force row level security;

revoke all on public.telegram_finance_accounts, public.telegram_finance_categories,
  public.telegram_finance_operations, public.telegram_finance_operation_parts from public, anon, authenticated;
grant all on public.telegram_finance_accounts, public.telegram_finance_categories,
  public.telegram_finance_operations, public.telegram_finance_operation_parts to service_role;

create function public.telegram_finance_seed_categories(p_telegram_user_id bigint)
returns void language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or not exists (
    select 1 from public.telegram_users where telegram_user_id = p_telegram_user_id
  ) then
    raise exception 'Invalid Telegram user' using errcode = '22023';
  end if;
  insert into public.telegram_finance_categories (telegram_user_id, kind, name, is_system, seed_key)
  select p_telegram_user_id, item.kind, item.name, true, item.seed_key
  from (values
    ('expense', 'Продукты', 'expense_groceries'), ('expense', 'Кафе', 'expense_cafe'),
    ('expense', 'Транспорт', 'expense_transport'), ('expense', 'Покупки', 'expense_shopping'),
    ('expense', 'Дом', 'expense_home'), ('expense', 'Здоровье', 'expense_health'),
    ('expense', 'Другое', 'expense_other'), ('income', 'Зарплата', 'income_salary'),
    ('income', 'Перевод', 'income_transfer'), ('income', 'Другой доход', 'income_other')
  ) as item(kind, name, seed_key)
  on conflict do nothing;
end;
$$;
revoke all on function public.telegram_finance_seed_categories(bigint) from public, anon, authenticated;
grant execute on function public.telegram_finance_seed_categories(bigint) to service_role;

commit;
