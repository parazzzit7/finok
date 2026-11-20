begin;
alter table public.telegram_drafts add column operation_id uuid;
alter table public.telegram_drafts add constraint telegram_draft_operation_owner
 foreign key (telegram_user_id,operation_id) references public.telegram_finance_operations(telegram_user_id,id) on delete restrict;
alter table public.telegram_drafts add constraint telegram_draft_confirmed_operation check (
 draft_type<>'finance_operation' or ((status='confirmed')=(operation_id is not null) and (status<>'confirmed' or confirmed_at is not null)));
create unique index telegram_draft_operation on public.telegram_drafts(operation_id) where operation_id is not null;
create index telegram_text_rate_window on public.telegram_updates(telegram_user_id,received_at) where update_type like 'text%';

create function public.telegram_confirm_draft(p_user bigint,p_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare draft public.telegram_drafts; input jsonb; operation jsonb;
begin
 if p_user is null or p_user<=0 then raise exception 'Invalid owner' using errcode='22023';end if;
 perform pg_advisory_xact_lock(p_user);
 select * into draft from public.telegram_drafts where id=p_id and telegram_user_id=p_user and draft_type='finance_operation' for update;
 if not found then return jsonb_build_object('status','not_found');end if;
 if draft.status='confirmed' then
  return jsonb_build_object('status','already_confirmed','operation',public.telegram_finance_operation_json(p_user,draft.operation_id));
 end if;
 if draft.status<>'awaiting_confirmation' then return jsonb_build_object('status',draft.status);end if;
 if draft.expires_at<=now() then
  update public.telegram_drafts set status='expired',updated_at=now() where id=draft.id;
  return jsonb_build_object('status','expired');
 end if;
 input:=draft.normalized_payload->'input';
 if jsonb_typeof(input) is distinct from 'object'
  or input - array['type','category_id','description','occurred_at','client_mutation_id','parts']::text[] <> '{}'::jsonb
  or jsonb_typeof(input->'parts') is distinct from 'array'
  or input->>'client_mutation_id' is null then raise exception 'Invalid payload' using errcode='22023';end if;
 if exists(select 1 from jsonb_array_elements(input->'parts') part where jsonb_typeof(part)<>'object'
  or part - array['account_id','direction','amount','currency','sort_order']::text[] <> '{}'::jsonb) then
  raise exception 'Invalid part' using errcode='22023';end if;
 if exists(select 1 from public.telegram_finance_operations where telegram_user_id=p_user and client_mutation_id=(input->>'client_mutation_id')::uuid) then
  raise exception 'Mutation already used outside draft' using errcode='22023';end if;
 -- Existing RPC repeats ownership, category kind, account state/currency and part validation.
 operation:=public.telegram_finance_mutate(p_user,'operations','create',null,null,input);
 if operation->>'id' is null then raise exception 'Operation unavailable';end if;
 update public.telegram_drafts set operation_id=(operation->>'id')::uuid,status='confirmed',confirmed_at=now(),updated_at=now() where id=draft.id;
 return jsonb_build_object('status','confirmed','operation',operation);
end $$;

create function public.telegram_text_gate(p_user bigint,p_update bigint) returns text
language sql stable security definer set search_path=pg_catalog,public as $$
 select case when exists(select 1 from public.telegram_updates where update_id=p_update) then 'duplicate'
 when (select count(*) from public.telegram_updates where telegram_user_id=p_user and update_type like 'text%' and received_at>now()-interval '1 minute')>=20 then 'limited'
 else 'allowed' end;
$$;

create function public.telegram_text_replies(p_user bigint,p_update bigint) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce(jsonb_agg(id order by idempotency_key),'[]'::jsonb) from public.telegram_outbox
 where telegram_user_id=p_user and update_id=p_update and status='pending'
 and not exists(select 1 from public.telegram_outbox where update_id=p_update and status in ('sending','failed'));
$$;

create function public.telegram_text_process(p_user bigint,p_chat bigint,p_update bigint,p_message bigint,p_action text,p_payload jsonb,p_reply jsonb,p_url text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare draft jsonb; draft_id uuid; result jsonb; operation jsonb; reply jsonb; ids jsonb:='[]'; outbox_id uuid; summary text; part jsonb;
begin
 if p_user is null or p_user<=0 or p_chat is distinct from p_user or p_update is null or p_update<0 or p_message is null or p_message<=0
  or p_action is null or p_action not in ('create','confirm','cancel','edit','reply')
  or p_url is null or p_url !~ '^https://' or length(p_url)>2048 then raise exception 'Invalid context' using errcode='22023';end if;
 perform pg_advisory_xact_lock(p_user);
 perform pg_advisory_xact_lock(p_update);
 if exists(select 1 from public.telegram_updates where update_id=p_update) then return ids;end if;
 insert into public.telegram_users(telegram_user_id,telegram_chat_id) values(p_user,p_chat)
 on conflict(telegram_user_id) do update set last_seen_at=now(),updated_at=now();
 insert into public.telegram_updates(update_id,telegram_user_id,chat_id,update_type,processing_status)
 values(p_update,p_user,p_chat,'text','queued');
 if (select count(*) from public.telegram_updates where telegram_user_id=p_user and update_type like 'text%' and received_at>now()-interval '1 minute')>20 then
  reply:=jsonb_build_object('text','Слишком много сообщений. Попробуйте через минуту.');
 elsif p_action='create' then
  draft:=public.telegram_operation_draft(p_user,'create',p_update,p_message,p_payload);
  if draft->>'status'<>'awaiting_confirmation' then
   reply:=jsonb_build_object('text','Это сообщение устарело. Отправьте операцию заново.');
  else reply:=p_reply;end if;
 elsif p_action in ('confirm','cancel','edit') then
  select id into draft_id from public.telegram_drafts where telegram_user_id=p_user and draft_type='finance_operation' order by source_update_id desc limit 1 for update;
  if draft_id is null then
   reply:=jsonb_build_object('text','Нет операции для подтверждения. Отправьте новую операцию.','reply_markup',jsonb_build_object('remove_keyboard',true));
  elsif p_action='confirm' then
   begin
    result:=public.telegram_confirm_draft(p_user,draft_id);
    if result->>'status' in ('confirmed','already_confirmed') then
     operation:=result->'operation';
     summary:=case when result->>'status'='already_confirmed' then 'Операция уже сохранена' else 'Операция сохранена' end;
     for part in select value from jsonb_array_elements(operation->'parts') loop
      summary:=summary||E'\n'||(case when part->>'direction'='out' then '−' else '+' end)|| (part->>'amount')||' '||(part->>'currency')||' · '||(part->'account'->>'name');
     end loop;
     if operation->'category'->>'name' is not null then summary:=summary||E'\nКатегория: '||(operation->'category'->>'name');end if;
     reply:=jsonb_build_object('text',summary,'reply_markup',jsonb_build_object('remove_keyboard',true));
    else reply:=jsonb_build_object('text','Этот черновик недоступен. Отправьте операцию заново.','reply_markup',jsonb_build_object('remove_keyboard',true));end if;
   exception when sqlstate '22023' or sqlstate '22P02' or sqlstate '23514' or sqlstate '23503' or sqlstate '23502' or sqlstate '22003' then
    -- Subtransaction rolls back both the finance operation and confirmed transition.
    reply:=jsonb_build_object('text','Не удалось сохранить. Проверьте счета и категории в Lavi и отправьте операцию заново.','reply_markup',jsonb_build_object('remove_keyboard',true));
   end;
  else
   draft:=public.telegram_operation_draft(p_user,p_action,p_update,p_message,null,draft_id);
   reply:=jsonb_build_object('text',case when draft->>'status'='cancelled' then 'Операция отменена' when draft->>'status'='superseded' then 'Отправьте исправленную операцию новым сообщением.' else 'Этот черновик недоступен. Отправьте новую операцию.' end,'reply_markup',jsonb_build_object('remove_keyboard',true));
  end if;
 else reply:=p_reply;
 end if;
 if jsonb_typeof(reply) is distinct from 'object' or reply - array['text','reply_markup']::text[] <> '{}'::jsonb
  or jsonb_typeof(reply->'text') is distinct from 'string' or length(reply->>'text')>4000 then raise exception 'Invalid reply' using errcode='22023';end if;
 insert into public.telegram_outbox(telegram_user_id,chat_id,update_id,method,payload,idempotency_key)
 values(p_user,p_chat,p_update,'sendMessage',reply||jsonb_build_object('chat_id',p_chat),'text:'||p_update||':0') returning id into outbox_id;
 ids:=ids||jsonb_build_array(outbox_id);
 -- Telegram does not combine ReplyKeyboardRemove and inline web_app in one markup.
 if p_action in ('confirm','cancel','edit') then
  insert into public.telegram_outbox(telegram_user_id,chat_id,update_id,method,payload,idempotency_key)
  values(p_user,p_chat,p_update,'sendMessage',jsonb_build_object('chat_id',p_chat,'text','Счета и история доступны в Lavi.','reply_markup',jsonb_build_object('inline_keyboard',jsonb_build_array(jsonb_build_array(jsonb_build_object('text','Открыть Lavi','web_app',jsonb_build_object('url',p_url)))))), 'text:'||p_update||':1') returning id into outbox_id;
  ids:=ids||jsonb_build_array(outbox_id);
 end if;
 return ids;
end $$;

create or replace function public.telegram_finish(p_id uuid,p_error text) returns void
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare source_update bigint;
begin
 update public.telegram_outbox set status=case when p_error is null then 'sent' else 'failed' end,
 sent_at=case when p_error is null then now() end,last_error=p_error where id=p_id and status='sending' returning update_id into source_update;
 if source_update is null then return;end if;
 update public.telegram_updates set processing_status=case
 when exists(select 1 from public.telegram_outbox where update_id=source_update and status='failed') then 'delivery_failed'
 when exists(select 1 from public.telegram_outbox where update_id=source_update and status in ('pending','sending')) then 'queued' else 'processed' end,
 processed_at=now(),error_code=p_error where update_id=source_update;
end $$;
revoke all on function public.telegram_confirm_draft(bigint,uuid),public.telegram_text_gate(bigint,bigint),public.telegram_text_replies(bigint,bigint),public.telegram_text_process(bigint,bigint,bigint,bigint,text,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.telegram_confirm_draft(bigint,uuid),public.telegram_text_gate(bigint,bigint),public.telegram_text_replies(bigint,bigint),public.telegram_text_process(bigint,bigint,bigint,bigint,text,jsonb,jsonb,text) to service_role;
commit;
