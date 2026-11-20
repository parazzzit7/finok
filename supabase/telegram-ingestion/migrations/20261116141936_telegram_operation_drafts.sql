begin;
-- Existing generic drafts remain compatible. New constraints are scoped to this draft kind.
alter table public.telegram_drafts
  add column source_update_id bigint references public.telegram_updates(update_id) on delete restrict,
  add column source_message_id bigint,
  add column parser_version text,
  add column confirmed_at timestamptz,
  add column cancelled_at timestamptz,
  add column error_code text;
alter table public.telegram_drafts add constraint telegram_operation_draft_state check (
 draft_type <> 'finance_operation' or (
 status in ('awaiting_confirmation','confirmed','cancelled','expired','superseded','failed')
 and source_update_id is not null and source_message_id is not null and source_message_id > 0 and parser_version is not null
 and expires_at > created_at));
create index telegram_drafts_source_update on public.telegram_drafts(source_update_id) where source_update_id is not null;
create unique index telegram_operation_draft_update on public.telegram_drafts(source_update_id) where draft_type='finance_operation';
create unique index telegram_operation_draft_current on public.telegram_drafts(telegram_user_id) where draft_type='finance_operation' and status='awaiting_confirmation';
alter table public.telegram_drafts force row level security;
revoke all on public.telegram_drafts from public,anon,authenticated;

create function public.telegram_operation_draft(p_user bigint,p_action text,p_update bigint default null,p_message bigint default null,p_payload jsonb default null,p_id uuid default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare draft public.telegram_drafts; event_owner bigint; newer boolean;
begin
 if p_user is null or p_user<=0 or p_action not in ('create','get','confirm','cancel','edit','fail') then raise exception 'Invalid request' using errcode='22023';end if;
 perform pg_advisory_xact_lock(p_user);
 update public.telegram_drafts set status='expired',updated_at=now() where telegram_user_id=p_user and draft_type='finance_operation' and status='awaiting_confirmation' and expires_at<=now();
 if p_action='create' then
  select telegram_user_id into event_owner from public.telegram_updates where update_id=p_update;
  if event_owner is distinct from p_user or p_message is null or p_message<=0 then raise exception 'Invalid source' using errcode='22023';end if;
  select * into draft from public.telegram_drafts where source_update_id=p_update and draft_type='finance_operation';
  if found then
   if draft.telegram_user_id<>p_user then raise exception 'Invalid source' using errcode='22023';end if;
   return to_jsonb(draft)||jsonb_build_object('telegram_user_id',draft.telegram_user_id::text,'source_update_id',draft.source_update_id::text,'source_message_id',draft.source_message_id::text);
  end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' or pg_column_size(p_payload)>16384
   or p_payload - array['input','preview','parserVersion']::text[] <> '{}'::jsonb
   or jsonb_typeof(p_payload->'input') is distinct from 'object'
   or jsonb_typeof(p_payload->'preview') is distinct from 'object'
   or p_payload->>'parserVersion' is distinct from 'lavi-text-1'
   or (p_payload->'input') - array['type','category_id','description','occurred_at','client_mutation_id','parts']::text[] <> '{}'::jsonb
   or (p_payload->'preview') - array['type','accounts','amounts','category','date','comment']::text[] <> '{}'::jsonb
   or jsonb_typeof(p_payload->'input'->'parts') is distinct from 'array'
   or (p_payload->'input'->>'client_mutation_id') is null then raise exception 'Invalid draft' using errcode='22023';end if;
  if jsonb_array_length(p_payload->'input'->'parts') not between 1 and 2 or exists(
   select 1 from jsonb_array_elements(p_payload->'input'->'parts') part
   where jsonb_typeof(part)<>'object' or part - array['account_id','direction','amount','currency','sort_order']::text[] <> '{}'::jsonb
  ) then raise exception 'Invalid parts' using errcode='22023';end if;
  perform (p_payload->'input'->>'client_mutation_id')::uuid;
  select exists(select 1 from public.telegram_drafts where telegram_user_id=p_user and draft_type='finance_operation' and source_update_id>p_update) into newer;
  update public.telegram_drafts set status='superseded',updated_at=now() where telegram_user_id=p_user and draft_type='finance_operation' and status='awaiting_confirmation' and not newer;
  insert into public.telegram_drafts(telegram_user_id,draft_type,normalized_payload,status,expires_at,source_update_id,source_message_id,parser_version)
   values(p_user,'finance_operation',p_payload,case when newer then 'superseded' else 'awaiting_confirmation' end,now()+interval '30 minutes',p_update,p_message,p_payload->>'parserVersion') returning * into draft;
 elsif p_action='get' then
  select * into draft from public.telegram_drafts where telegram_user_id=p_user and draft_type='finance_operation' and status='awaiting_confirmation';
 else
  select * into draft from public.telegram_drafts where telegram_user_id=p_user and id=p_id and draft_type='finance_operation' for update;
  if not found then return null;end if;
  if draft.status<>'awaiting_confirmation' then return to_jsonb(draft)||jsonb_build_object('telegram_user_id',draft.telegram_user_id::text,'source_update_id',draft.source_update_id::text,'source_message_id',draft.source_message_id::text);end if;
  update public.telegram_drafts set
   status=case p_action when 'confirm' then 'confirmed' when 'cancel' then 'cancelled' when 'edit' then 'superseded' else 'failed' end,
   confirmed_at=case when p_action='confirm' then now() else confirmed_at end,
   cancelled_at=case when p_action='cancel' then now() else cancelled_at end,
   error_code=case when p_action='fail' then 'CONFIRMATION_FAILED' else null end,
   updated_at=now() where id=draft.id returning * into draft;
 end if;
 if draft.id is null then return null;end if;
 return to_jsonb(draft)||jsonb_build_object('telegram_user_id',draft.telegram_user_id::text,'source_update_id',draft.source_update_id::text,'source_message_id',draft.source_message_id::text);
end $$;
revoke all on function public.telegram_operation_draft(bigint,text,bigint,bigint,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.telegram_operation_draft(bigint,text,bigint,bigint,jsonb,uuid) to service_role;
commit;
