create table if not exists public.finok_sync (
  sync_id text primary key,
  payload jsonb not null,
  updated_at bigint not null
);

alter table public.finok_sync enable row level security;
-- Доступ к таблице идёт только через серверный API FinOK с service role.

-- Opaque per-installation credentials. The raw credential is returned once to
-- the native host and never stored by the server; widget extensions use it
-- instead of the user's sync secret.
create table if not exists public.finok_widget_devices (
  id uuid primary key default gen_random_uuid(),
  sync_id text not null,
  installation_id text not null,
  access_token_hash text not null,
  revoked_at timestamptz,
  updated_at bigint not null,
  created_at timestamptz not null default now(),
  unique (sync_id, installation_id)
);

create table if not exists public.finok_widget_push_tokens (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.finok_widget_devices(id) on delete cascade,
  sync_id text not null,
  token text not null,
  widget_kinds jsonb not null default '[]'::jsonb,
  updated_at bigint not null,
  unique (device_id, token)
);

alter table public.finok_widget_devices enable row level security;
alter table public.finok_widget_push_tokens enable row level security;
-- Tables are accessed only by server routes with Supabase service role.
