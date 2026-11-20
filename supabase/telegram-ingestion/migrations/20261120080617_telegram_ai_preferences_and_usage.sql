-- Preparation only: dedicated Telegram database. Do not apply as part of T-06.1.
begin;
create table public.telegram_user_preferences (
 telegram_user_id bigint primary key references public.telegram_users(telegram_user_id) on delete restrict,
 ai_parser_enabled boolean not null default false,
 ai_consent_version text,
 ai_consented_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 version bigint not null default 1 check(version>0),
 check(not ai_parser_enabled or (ai_consent_version='lavi-ai-1' and ai_consented_at is not null))
);
create table public.telegram_ai_usage (
 id uuid primary key default gen_random_uuid(),
 telegram_user_id bigint not null references public.telegram_users(telegram_user_id) on delete restrict,
 message_key text not null check(message_key ~ '^[a-f0-9]{64}$'),
 model text not null check(model ~ '^gpt-[a-z0-9.-]{1,64}$'),
 usage_day date not null default ((now() at time zone 'UTC')+interval '3 hours')::date,
 request_count integer not null default 1 check(request_count=1),
 input_tokens bigint not null default 0 check(input_tokens>=0),
 output_tokens bigint not null default 0 check(output_tokens>=0),
 outcome text not null default 'pending' check(outcome in ('pending','success','refusal','invalid_output','timeout','provider_auth','provider_rate','provider_error','network_error')),
 created_at timestamptz not null default now(), finished_at timestamptz,
 unique(telegram_user_id,message_key)
);
create index telegram_ai_usage_owner_time on public.telegram_ai_usage(telegram_user_id,created_at);
create index telegram_ai_usage_owner_day on public.telegram_ai_usage(telegram_user_id,usage_day);
create table public.telegram_ai_provider_state (
 model text primary key, consecutive_failures integer not null default 0 check(consecutive_failures>=0),
 open_until timestamptz, updated_at timestamptz not null default now()
);
alter table public.telegram_user_preferences enable row level security;
alter table public.telegram_user_preferences force row level security;
alter table public.telegram_ai_usage enable row level security;
alter table public.telegram_ai_usage force row level security;
alter table public.telegram_ai_provider_state enable row level security;
alter table public.telegram_ai_provider_state force row level security;
revoke all on public.telegram_user_preferences,public.telegram_ai_usage,public.telegram_ai_provider_state from public,anon,authenticated;
grant select,insert,update on public.telegram_user_preferences,public.telegram_ai_usage,public.telegram_ai_provider_state to service_role;

create function public.telegram_ai_preferences(p_user bigint,p_enabled boolean default null,p_version bigint default null,p_consent text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare pref public.telegram_user_preferences;
begin
 if p_user is null or p_user<=0 then raise exception 'Invalid owner' using errcode='22023';end if;
 if p_enabled is not null then
  perform pg_advisory_xact_lock(p_user);
  if p_version is null or p_version<0 or (p_enabled and p_consent is distinct from 'lavi-ai-1') then raise exception 'Invalid consent' using errcode='22023';end if;
  select * into pref from public.telegram_user_preferences where telegram_user_id=p_user for update;
  if coalesce(pref.version,0)<>p_version then raise exception 'Conflict' using errcode='40001';end if;
  insert into public.telegram_user_preferences(telegram_user_id,ai_parser_enabled,ai_consent_version,ai_consented_at)
   values(p_user,p_enabled,case when p_enabled then p_consent end,case when p_enabled then now() end)
   on conflict(telegram_user_id) do update set ai_parser_enabled=excluded.ai_parser_enabled,
    ai_consent_version=excluded.ai_consent_version,ai_consented_at=excluded.ai_consented_at,version=telegram_user_preferences.version+1,updated_at=now();
 end if;
 select * into pref from public.telegram_user_preferences where telegram_user_id=p_user;
 return jsonb_build_object('ai_parser_enabled',coalesce(pref.ai_parser_enabled,false),'ai_consent_version',pref.ai_consent_version,'version',coalesce(pref.version,0)::text);
end $$;

create function public.telegram_ai_reserve(p_user bigint,p_message_key text,p_model text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare reservation uuid;
begin
 if p_user is null or p_user<=0 or p_message_key is null or p_message_key !~ '^[a-f0-9]{64}$' or p_model is null or p_model !~ '^gpt-[a-z0-9.-]{1,64}$' then raise exception 'Invalid request' using errcode='22023';end if;
 perform pg_advisory_xact_lock(p_user);
 if not exists(select 1 from public.telegram_user_preferences where telegram_user_id=p_user and ai_parser_enabled and ai_consent_version='lavi-ai-1') then return jsonb_build_object('status','consent_required');end if;
 if exists(select 1 from public.telegram_ai_usage where telegram_user_id=p_user and message_key=p_message_key) then return jsonb_build_object('status','duplicate');end if;
 if (select count(*) from public.telegram_ai_usage where telegram_user_id=p_user and created_at>now()-interval '60 seconds')>=5 then return jsonb_build_object('status','minute_limit');end if;
 if (select count(*) from public.telegram_ai_usage where telegram_user_id=p_user and usage_day=((now() at time zone 'UTC')+interval '3 hours')::date)>=30 then return jsonb_build_object('status','daily_limit');end if;
 perform pg_advisory_xact_lock(6001,hashtext(p_model));
 if exists(select 1 from public.telegram_ai_provider_state where model=p_model and open_until>now()) then return jsonb_build_object('status','circuit_open');end if;
 insert into public.telegram_ai_usage(telegram_user_id,message_key,model) values(p_user,p_message_key,p_model) returning id into reservation;
 return jsonb_build_object('status','allowed','id',reservation);
end $$;

create function public.telegram_ai_finish(p_user bigint,p_id uuid,p_outcome text,p_input bigint,p_output bigint)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare attempt public.telegram_ai_usage; provider_failed boolean;
begin
 if p_user is null or p_user<=0 or p_outcome is null or p_outcome not in ('success','refusal','invalid_output','timeout','provider_auth','provider_rate','provider_error','network_error') or p_input is null or p_output is null or p_input<0 or p_output<0 then raise exception 'Invalid usage' using errcode='22023';end if;
 perform pg_advisory_xact_lock(p_user);
 select * into attempt from public.telegram_ai_usage where id=p_id and telegram_user_id=p_user for update;
 if not found or attempt.outcome<>'pending' then return;end if;
 update public.telegram_ai_usage set outcome=p_outcome,input_tokens=p_input,output_tokens=p_output,finished_at=now() where id=p_id;
 provider_failed:=p_outcome in ('timeout','provider_auth','provider_rate','provider_error','network_error');
 perform pg_advisory_xact_lock(6001,hashtext(attempt.model));
 insert into public.telegram_ai_provider_state(model,consecutive_failures) values(attempt.model,case when provider_failed then 1 else 0 end)
 on conflict(model) do update set consecutive_failures=case when provider_failed then telegram_ai_provider_state.consecutive_failures+1 else 0 end,
  open_until=case when provider_failed and telegram_ai_provider_state.consecutive_failures+1>=3 then now()+interval '60 seconds' else null end,updated_at=now();
end $$;
revoke all on function public.telegram_ai_preferences(bigint,boolean,bigint,text),public.telegram_ai_reserve(bigint,text,text),public.telegram_ai_finish(bigint,uuid,text,bigint,bigint) from public,anon,authenticated;
grant execute on function public.telegram_ai_preferences(bigint,boolean,bigint,text),public.telegram_ai_reserve(bigint,text,text),public.telegram_ai_finish(bigint,uuid,text,bigint,bigint) to service_role;
commit;
