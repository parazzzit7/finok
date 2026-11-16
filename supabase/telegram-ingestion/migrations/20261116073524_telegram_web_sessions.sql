begin;
create table public.telegram_web_sessions (
  id uuid primary key default gen_random_uuid(),
  telegram_user_id bigint not null references public.telegram_users(telegram_user_id) on delete restrict,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null check (expires_at > created_at),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  user_agent_hash text check (user_agent_hash ~ '^[a-f0-9]{64}$'),
  first_name text check (char_length(first_name) <= 128),
  username text check (char_length(username) <= 32),
  version bigint not null default 1 check (version > 0)
);
create index telegram_web_sessions_active_user on public.telegram_web_sessions(telegram_user_id, created_at, id) where revoked_at is null;
create index telegram_web_sessions_expiry on public.telegram_web_sessions(expires_at);
alter table public.telegram_web_sessions enable row level security;
alter table public.telegram_web_sessions force row level security;
revoke all on public.telegram_web_sessions from public, anon, authenticated;
grant all on public.telegram_web_sessions to service_role;

create function public.telegram_web_session_create(p_user_id bigint, p_hash text, p_previous_hash text,
  p_agent_hash text, p_first_name text, p_username text, p_language text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare oldest uuid; created public.telegram_web_sessions; linked boolean;
begin
  if p_user_id is null or p_user_id <= 0 or p_hash is null or p_hash !~ '^[a-f0-9]{64}$'
    or (p_previous_hash is not null and p_previous_hash !~ '^[a-f0-9]{64}$')
    or (p_agent_hash is not null and p_agent_hash !~ '^[a-f0-9]{64}$')
    or char_length(p_first_name) > 128 or char_length(p_username) > 32 or char_length(p_language) > 16 then
    raise exception 'Invalid session request' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(p_user_id);
  insert into public.telegram_users(telegram_user_id, language_code)
    values(p_user_id, p_language) on conflict(telegram_user_id) do update
    set last_seen_at=now(), updated_at=now(), language_code=coalesce(excluded.language_code, telegram_users.language_code);
  perform public.telegram_finance_seed_categories(p_user_id);
  update public.telegram_web_sessions set revoked_at=now(), version=version+1
    where telegram_user_id=p_user_id and token_hash=p_previous_hash and revoked_at is null;
  while (select count(*) from public.telegram_web_sessions
    where telegram_user_id=p_user_id and revoked_at is null and expires_at>now()) >= 5 loop
    select id into oldest from public.telegram_web_sessions
      where telegram_user_id=p_user_id and revoked_at is null and expires_at>now()
      order by created_at, id limit 1;
    update public.telegram_web_sessions set revoked_at=now(), version=version+1 where id=oldest;
  end loop;
  insert into public.telegram_web_sessions(telegram_user_id, token_hash, expires_at, user_agent_hash, first_name, username)
    values(p_user_id, p_hash, now()+interval '12 hours', p_agent_hash, p_first_name, p_username) returning * into created;
  select finok_user_id is not null into linked from public.telegram_users where telegram_user_id=p_user_id;
  return jsonb_build_object('id', created.id, 'telegram_user_id', created.telegram_user_id::text,
    'expires_at', created.expires_at, 'revoked_at', created.revoked_at,
    'first_name', created.first_name, 'username', created.username, 'linked', linked);
end $$;

create function public.telegram_web_session_get(p_hash text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare session_row public.telegram_web_sessions; linked boolean;
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return null; end if;
  update public.telegram_web_sessions set last_seen_at=now()
    where token_hash=p_hash and revoked_at is null and expires_at>now() returning * into session_row;
  if not found then return null; end if;
  select finok_user_id is not null into linked from public.telegram_users where telegram_user_id=session_row.telegram_user_id;
  return jsonb_build_object('id', session_row.id, 'telegram_user_id', session_row.telegram_user_id::text,
    'expires_at', session_row.expires_at, 'revoked_at', session_row.revoked_at,
    'first_name', session_row.first_name, 'username', session_row.username, 'linked', linked);
end $$;

create function public.telegram_web_session_revoke(p_hash text) returns void
language sql security definer set search_path = pg_catalog, public as $$
  update public.telegram_web_sessions set revoked_at=now(), version=version+1
  where token_hash=p_hash and revoked_at is null;
$$;
revoke all on function public.telegram_web_session_create(bigint,text,text,text,text,text,text),
  public.telegram_web_session_get(text), public.telegram_web_session_revoke(text) from public, anon, authenticated;
grant execute on function public.telegram_web_session_create(bigint,text,text,text,text,text,text),
  public.telegram_web_session_get(text), public.telegram_web_session_revoke(text) to service_role;
commit;
