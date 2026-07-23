create table if not exists public.finok_sync (
  sync_id text primary key,
  payload jsonb not null,
  updated_at bigint not null
);

alter table public.finok_sync enable row level security;
-- Доступ к таблице идёт только через серверный API FinOK с service role.
