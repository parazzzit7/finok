-- Apply exclusively to the separate finok-telegram-ingestion project.
begin;
create table if not exists public.telegram_users (
 id uuid primary key default gen_random_uuid(), telegram_user_id bigint unique not null,
 telegram_chat_id bigint, language_code text, status text not null default 'active',
 finok_user_id uuid, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), last_seen_at timestamptz not null default now()
);
create table if not exists public.telegram_updates (
 update_id bigint primary key, telegram_user_id bigint references public.telegram_users(telegram_user_id),
 chat_id bigint, update_type text not null, processing_status text not null default 'received',
 received_at timestamptz not null default now(), processed_at timestamptz,
 error_code text, retry_count integer not null default 0
);
create table if not exists public.telegram_sessions (
 telegram_user_id bigint primary key references public.telegram_users(telegram_user_id),
 state text not null default 'idle', state_payload jsonb not null default '{}',
 expires_at timestamptz, updated_at timestamptz not null default now()
);
create table if not exists public.telegram_drafts (
 id uuid primary key default gen_random_uuid(), telegram_user_id bigint not null references public.telegram_users(telegram_user_id),
 draft_type text not null, normalized_payload jsonb not null default '{}', status text not null default 'pending',
 expires_at timestamptz not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.telegram_outbox (
 id uuid primary key default gen_random_uuid(), telegram_user_id bigint not null references public.telegram_users(telegram_user_id),
 chat_id bigint not null, update_id bigint not null references public.telegram_updates(update_id),
 method text not null check(method='sendMessage'), payload jsonb not null,
 idempotency_key text unique not null, status text not null default 'pending',
 attempts integer not null default 0, available_at timestamptz not null default now(),
 sent_at timestamptz, last_error text, created_at timestamptz not null default now()
);
create index if not exists telegram_updates_status on public.telegram_updates(processing_status, received_at);
create index if not exists telegram_drafts_expiry on public.telegram_drafts(expires_at);
create index if not exists telegram_drafts_user on public.telegram_drafts(telegram_user_id);
create index if not exists telegram_outbox_pending on public.telegram_outbox(status, available_at);
create index if not exists telegram_outbox_user on public.telegram_outbox(telegram_user_id);
create index if not exists telegram_outbox_update on public.telegram_outbox(update_id);
alter table public.telegram_users enable row level security;
alter table public.telegram_updates enable row level security;
alter table public.telegram_sessions enable row level security;
alter table public.telegram_drafts enable row level security;
alter table public.telegram_outbox enable row level security;
revoke all on public.telegram_users, public.telegram_updates, public.telegram_sessions, public.telegram_drafts, public.telegram_outbox from anon, authenticated;
grant all on public.telegram_users, public.telegram_updates, public.telegram_sessions, public.telegram_drafts, public.telegram_outbox to service_role;

-- A transaction-level lock serializes duplicate deliveries before any user/outbox writes.
create or replace function public.telegram_ingest(p_update_id bigint, p_user_id bigint, p_chat_id bigint,
 p_language text, p_type text, p_payload jsonb) returns uuid language plpgsql security invoker set search_path=public as $$
declare result uuid;
begin
 perform pg_advisory_xact_lock(p_update_id);
 if exists(select 1 from telegram_updates where update_id=p_update_id) then return null; end if;
 if p_payload is not null then
  insert into telegram_users(telegram_user_id,telegram_chat_id,language_code) values(p_user_id,p_chat_id,p_language)
  on conflict(telegram_user_id) do update set telegram_chat_id=excluded.telegram_chat_id,
   language_code=excluded.language_code,last_seen_at=now(),updated_at=now();
 end if;
 insert into telegram_updates(update_id,telegram_user_id,chat_id,update_type,processing_status,processed_at)
 values(p_update_id,case when p_payload is not null then p_user_id end,p_chat_id,p_type,
 case when p_payload is null then 'ignored' else 'queued' end,case when p_payload is null then now() end);
 if p_payload is not null then
  insert into telegram_outbox(telegram_user_id,chat_id,update_id,method,payload,idempotency_key)
  values(p_user_id,p_chat_id,p_update_id,'sendMessage',p_payload,'update:'||p_update_id) returning id into result;
 end if;
 return result;
end $$;
create or replace function public.telegram_claim(p_id uuid) returns jsonb language plpgsql security invoker set search_path=public as $$
declare result jsonb;
begin
 update telegram_outbox set status='sending',attempts=attempts+1
 where id=p_id and status='pending' and available_at<=now() returning payload into result;
 return result;
end $$;
create or replace function public.telegram_finish(p_id uuid,p_error text) returns void language plpgsql security invoker set search_path=public as $$
begin
 update telegram_outbox set status=case when p_error is null then 'sent' else 'failed' end,
 sent_at=case when p_error is null then now() end,last_error=p_error where id=p_id and status='sending';
 update telegram_updates set processing_status=case when p_error is null then 'processed' else 'delivery_failed' end,
 processed_at=case when p_error is null then now() end,error_code=p_error
 where update_id=(select update_id from telegram_outbox where id=p_id);
end $$;
revoke all on function public.telegram_ingest(bigint,bigint,bigint,text,text,jsonb),public.telegram_claim(uuid),public.telegram_finish(uuid,text) from public, anon, authenticated;
grant execute on function public.telegram_ingest(bigint,bigint,bigint,text,text,jsonb),public.telegram_claim(uuid),public.telegram_finish(uuid,text) to service_role;
commit;
