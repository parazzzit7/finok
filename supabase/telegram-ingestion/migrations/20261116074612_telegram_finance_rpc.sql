begin;
alter table public.telegram_finance_accounts add column client_mutation_id uuid;
alter table public.telegram_finance_categories add column client_mutation_id uuid;
create unique index telegram_finance_accounts_mutation on public.telegram_finance_accounts(telegram_user_id, client_mutation_id);
create unique index telegram_finance_categories_mutation on public.telegram_finance_categories(telegram_user_id, client_mutation_id);

create function public.telegram_finance_operation_json(p_user bigint, p_id uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
 select jsonb_build_object('id',o.id,'type',o.type,'category_id',o.category_id,'description',o.description,
 'occurred_at',o.occurred_at,'version',o.version::text,'deleted_at',o.deleted_at,
 'category',(select jsonb_build_object('id',c.id,'name',c.name,'kind',c.kind) from public.telegram_finance_categories c where c.telegram_user_id=p_user and c.id=o.category_id),
 'parts',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'account_id',p.account_id,'direction',p.direction,'amount',p.amount::text,'currency',p.currency,'sort_order',p.sort_order,
 'account',jsonb_build_object('id',a.id,'name',a.name,'currency',a.currency)) order by p.sort_order)
 from public.telegram_finance_operation_parts p join public.telegram_finance_accounts a on a.id=p.account_id and a.telegram_user_id=p_user
 where p.operation_id=o.id and p.telegram_user_id=p_user and p.deleted_at is null),'[]'::jsonb))
 from public.telegram_finance_operations o where o.telegram_user_id=p_user and o.id=p_id;
$$;

create function public.telegram_finance_read(p_user bigint,p_resource text,p_filters jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result jsonb; date_from timestamptz; date_to timestamptz;
begin
 if p_user is null or p_user<=0 then raise exception 'Invalid owner' using errcode='22023'; end if;
 if p_resource='accounts' then
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'type',a.type,'status',a.status,'currency',a.currency,'opening_balance',a.opening_balance::text,'version',a.version::text,'deleted_at',a.deleted_at,
    'balance',(a.opening_balance+coalesce((select sum(case when p.direction='in' then p.amount else -p.amount end)
    from public.telegram_finance_operation_parts p join public.telegram_finance_operations o on o.id=p.operation_id and o.telegram_user_id=p_user
    where p.account_id=a.id and p.telegram_user_id=p_user and p.deleted_at is null and o.deleted_at is null),0))::text) order by a.created_at,a.id),'[]'::jsonb)
    into result from public.telegram_finance_accounts a where a.telegram_user_id=p_user and (a.deleted_at is null or p_filters->>'include_deleted'='true');
 elsif p_resource='categories' then
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'kind',kind,'icon',icon,'color',color,'is_system',is_system,'version',version::text,'deleted_at',deleted_at) order by kind,name,id),'[]'::jsonb)
  into result from public.telegram_finance_categories where telegram_user_id=p_user and (deleted_at is null or p_filters->>'include_deleted'='true');
 elsif p_resource='operations' then
  select coalesce(jsonb_agg(public.telegram_finance_operation_json(p_user,selected.id) order by selected.occurred_at desc,selected.id desc),'[]'::jsonb) into result from (
   select o.id,o.occurred_at from public.telegram_finance_operations o where o.telegram_user_id=p_user and (o.deleted_at is null or p_filters ? 'mutation_id')
   and (not p_filters ? 'type' or o.type=p_filters->>'type')
   and (not p_filters ? 'from' or o.occurred_at >= ((p_filters->>'from')||'T00:00:00Z')::timestamptz)
   and (not p_filters ? 'to' or o.occurred_at < (((p_filters->>'to')::date+1)::text||'T00:00:00Z')::timestamptz)
   and (not p_filters ? 'category_id' or o.category_id=(p_filters->>'category_id')::uuid)
   and (not p_filters ? 'mutation_id' or o.client_mutation_id=(p_filters->>'mutation_id')::uuid)
   and (not p_filters ? 'account_id' or exists(select 1 from public.telegram_finance_operation_parts p where p.telegram_user_id=p_user and p.operation_id=o.id and p.account_id=(p_filters->>'account_id')::uuid and p.deleted_at is null))
   and (not p_filters ? 'cursor_id' or (o.occurred_at,o.id)<((p_filters->>'cursor_date')::timestamptz,(p_filters->>'cursor_id')::uuid))
   order by o.occurred_at desc,o.id desc limit least(greatest(coalesce((p_filters->>'limit')::integer,21),1),101)
  ) selected;
 elsif p_resource='analytics' then
  date_from:=coalesce(((p_filters->>'from')||'T00:00:00Z')::timestamptz,date_trunc('month',now() at time zone 'UTC') at time zone 'UTC');
  date_to:=coalesce((((p_filters->>'to')::date+1)::text||'T00:00:00Z')::timestamptz,((date_trunc('month',now() at time zone 'UTC')+interval '1 month') at time zone 'UTC'));
  if date_to<=date_from or date_to-date_from>interval '366 days' then raise exception 'Invalid range' using errcode='22023'; end if;
  select jsonb_build_object('from',date_from,'to',date_to,'operation_count',(select count(*) from public.telegram_finance_operations where telegram_user_id=p_user and deleted_at is null and occurred_at>=date_from and occurred_at<date_to),
   'totals',coalesce((select jsonb_agg(jsonb_build_object('type',type,'currency',currency,'amount',amount::text)) from (
    select o.type,p.currency,sum(p.amount) amount from public.telegram_finance_operations o join public.telegram_finance_operation_parts p on p.operation_id=o.id and p.telegram_user_id=p_user
    where o.telegram_user_id=p_user and o.deleted_at is null and p.deleted_at is null and o.type in ('income','expense') and o.occurred_at>=date_from and o.occurred_at<date_to group by o.type,p.currency) t),'[]'::jsonb),
   'categories',coalesce((select jsonb_agg(jsonb_build_object('type',type,'category_id',category_id,'name',name,'currency',currency,'amount',amount::text)) from (
    select o.type,o.category_id,c.name,p.currency,sum(p.amount) amount from public.telegram_finance_operations o join public.telegram_finance_operation_parts p on p.operation_id=o.id and p.telegram_user_id=p_user
    left join public.telegram_finance_categories c on c.id=o.category_id and c.telegram_user_id=p_user
    where o.telegram_user_id=p_user and o.deleted_at is null and p.deleted_at is null and o.type in ('income','expense') and o.occurred_at>=date_from and o.occurred_at<date_to group by o.type,o.category_id,c.name,p.currency) t),'[]'::jsonb)) into result;
 else raise exception 'Invalid resource' using errcode='22023'; end if;
 return result;
end $$;

create function public.telegram_finance_mutate(p_user bigint,p_resource text,p_action text,p_id uuid,p_version bigint,p_body jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare existing_id uuid; operation_id uuid; operation_type text; category uuid; part jsonb; acc public.telegram_finance_accounts;
 account_row public.telegram_finance_accounts; category_row public.telegram_finance_categories;
 outgoing jsonb; incoming jsonb; positions integer[]:='{}';
begin
 if p_user is null or p_user<=0 or p_resource not in ('accounts','categories','operations') or p_action not in ('create','update','delete') then raise exception 'Invalid request' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(p_user);
 if p_resource='accounts' then
  if p_action='create' then
   if p_body->>'client_mutation_id' is null then raise exception 'Mutation required' using errcode='22023'; end if;
   select id into existing_id from public.telegram_finance_accounts where telegram_user_id=p_user and client_mutation_id=(p_body->>'client_mutation_id')::uuid;
   if existing_id is not null then return (select value from jsonb_array_elements(public.telegram_finance_read(p_user,'accounts','{"include_deleted":true}')) value where value->>'id'=existing_id::text); end if;
   if jsonb_typeof(p_body->'opening_balance')<>'string' or p_body->>'opening_balance' !~ '^-?[0-9]{1,16}(\.[0-9]{1,4})?$' then raise exception 'Invalid money' using errcode='22023'; end if;
   insert into public.telegram_finance_accounts(telegram_user_id,name,type,currency,opening_balance,client_mutation_id)
    values(p_user,p_body->>'name',p_body->>'type',p_body->>'currency',(p_body->>'opening_balance')::numeric,(p_body->>'client_mutation_id')::uuid) returning id into existing_id;
  else
   select * into account_row from public.telegram_finance_accounts where id=p_id and telegram_user_id=p_user for update;
   if not found then raise exception 'Not found' using errcode='P0002'; end if;
   if p_action='delete' and account_row.deleted_at is not null then return jsonb_build_object('id',p_id,'deleted',true); end if;
   if account_row.deleted_at is not null then raise exception 'Not found' using errcode='P0002'; end if;
   if p_version is not null and p_version<>account_row.version then raise exception 'Conflict' using errcode='40001'; end if;
   if p_action='delete' then
    update public.telegram_finance_accounts set deleted_at=now(),updated_at=now(),version=version+1 where id=p_id;
    return jsonb_build_object('id',p_id,'deleted',true);
   end if;
   if p_version is null then raise exception 'Version required' using errcode='22023'; end if;
   if p_body ? 'currency' and p_body->>'currency'<>account_row.currency and exists(select 1 from public.telegram_finance_operation_parts where telegram_user_id=p_user and account_id=p_id) then raise exception 'Currency has history' using errcode='22023'; end if;
   if p_body ? 'opening_balance' and (jsonb_typeof(p_body->'opening_balance')<>'string' or p_body->>'opening_balance' !~ '^-?[0-9]{1,16}(\.[0-9]{1,4})?$') then raise exception 'Invalid money' using errcode='22023'; end if;
   update public.telegram_finance_accounts set name=coalesce(p_body->>'name',name),type=coalesce(p_body->>'type',type),status=coalesce(p_body->>'status',status),currency=coalesce(p_body->>'currency',currency),opening_balance=coalesce((p_body->>'opening_balance')::numeric,opening_balance),updated_at=now(),version=version+1 where id=p_id;
   existing_id:=p_id;
  end if;
  return (select value from jsonb_array_elements(public.telegram_finance_read(p_user,'accounts','{"include_deleted":true}')) value where value->>'id'=existing_id::text);
 elsif p_resource='categories' then
  if p_body ? 'is_system' or p_body ? 'seed_key' then raise exception 'Invalid fields' using errcode='22023'; end if;
  if p_action='create' then
   if p_body->>'client_mutation_id' is null then raise exception 'Mutation required' using errcode='22023'; end if;
   select id into existing_id from public.telegram_finance_categories where telegram_user_id=p_user and client_mutation_id=(p_body->>'client_mutation_id')::uuid;
   if existing_id is not null then return (select value from jsonb_array_elements(public.telegram_finance_read(p_user,'categories','{"include_deleted":true}')) value where value->>'id'=existing_id::text); end if;
   insert into public.telegram_finance_categories(telegram_user_id,name,kind,icon,color,client_mutation_id)
    values(p_user,p_body->>'name',p_body->>'kind',p_body->>'icon',p_body->>'color',(p_body->>'client_mutation_id')::uuid) returning id into existing_id;
  else
   select * into category_row from public.telegram_finance_categories where id=p_id and telegram_user_id=p_user for update;
   if not found then raise exception 'Not found' using errcode='P0002'; end if;
   if p_action='delete' and category_row.deleted_at is not null then return jsonb_build_object('id',p_id,'deleted',true); end if;
   if category_row.deleted_at is not null then raise exception 'Not found' using errcode='P0002'; end if;
   if p_version is not null and p_version<>category_row.version then raise exception 'Conflict' using errcode='40001'; end if;
   if p_action='delete' then
    update public.telegram_finance_categories set deleted_at=now(),updated_at=now(),version=version+1 where id=p_id;
    return jsonb_build_object('id',p_id,'deleted',true);
   end if;
   if p_version is null then raise exception 'Version required' using errcode='22023'; end if;
   if p_body ? 'kind' and p_body->>'kind'<>category_row.kind and exists(select 1 from public.telegram_finance_operations where telegram_user_id=p_user and category_id=p_id) then raise exception 'Category has history' using errcode='22023'; end if;
   update public.telegram_finance_categories set name=coalesce(p_body->>'name',name),kind=coalesce(p_body->>'kind',kind),icon=case when p_body ? 'icon' then p_body->>'icon' else icon end,color=case when p_body ? 'color' then p_body->>'color' else color end,updated_at=now(),version=version+1 where id=p_id;
   existing_id:=p_id;
  end if;
  return (select value from jsonb_array_elements(public.telegram_finance_read(p_user,'categories','{"include_deleted":true}')) value where value->>'id'=existing_id::text);
 else
  if p_action='update' then raise exception 'Unsupported' using errcode='22023'; end if;
  if p_action='delete' then
   select id into operation_id from public.telegram_finance_operations where id=p_id and telegram_user_id=p_user for update;
   if not found then raise exception 'Not found' using errcode='P0002'; end if;
   if exists(select 1 from public.telegram_finance_operations where id=p_id and deleted_at is not null) then return jsonb_build_object('id',p_id,'deleted',true); end if;
   if p_version is not null and not exists(select 1 from public.telegram_finance_operations where id=p_id and version=p_version) then raise exception 'Conflict' using errcode='40001'; end if;
   update public.telegram_finance_operations set deleted_at=now(),updated_at=now(),version=version+1 where id=p_id;
   return jsonb_build_object('id',p_id,'deleted',true);
  end if;
  if p_body->>'client_mutation_id' is null then raise exception 'Mutation required' using errcode='22023'; end if;
  select id into existing_id from public.telegram_finance_operations where telegram_user_id=p_user and client_mutation_id=(p_body->>'client_mutation_id')::uuid;
  if existing_id is not null then return public.telegram_finance_operation_json(p_user,existing_id); end if;
  operation_type:=p_body->>'type';category:=(p_body->>'category_id')::uuid;
  if operation_type is null or operation_type not in ('expense','income','transfer') or jsonb_typeof(p_body->'parts') is distinct from 'array' then raise exception 'Invalid operation' using errcode='22023'; end if;
  if jsonb_array_length(p_body->'parts')<>(case when operation_type='transfer' then 2 else 1 end) then raise exception 'Invalid parts' using errcode='22023'; end if;
  if category is not null and not exists(select 1 from public.telegram_finance_categories where id=category and telegram_user_id=p_user and deleted_at is null and kind=operation_type) then raise exception 'Invalid category' using errcode='22023'; end if;
  if operation_type='transfer' and category is not null then raise exception 'Transfer category' using errcode='22023'; end if;
  for part in select value from jsonb_array_elements(p_body->'parts') loop
   select * into acc from public.telegram_finance_accounts where id=(part->>'account_id')::uuid and telegram_user_id=p_user and deleted_at is null and status='active' for share;
   if not found then raise exception 'Invalid account' using errcode='22023'; end if;
   if part->>'currency' is distinct from acc.currency::text or jsonb_typeof(part->'amount') is distinct from 'string' or part->>'amount' !~ '^[0-9]{1,16}(\.[0-9]{1,4})?$' or (part->>'amount')::numeric<=0 then raise exception 'Invalid money' using errcode='22023'; end if;
   if part->>'direction' is null or part->>'direction' not in ('in','out') or part->>'sort_order' is null or part->>'sort_order' !~ '^[0-9]+$' then raise exception 'Invalid part' using errcode='22023'; end if;
   if (part->>'sort_order')::integer=any(positions) then raise exception 'Duplicate position' using errcode='22023'; end if;
   positions:=array_append(positions,(part->>'sort_order')::integer);
   if part->>'direction'='out' then outgoing:=part; else incoming:=part; end if;
  end loop;
  if (operation_type='expense' and incoming is not null) or (operation_type='income' and outgoing is not null) then raise exception 'Invalid direction' using errcode='22023'; end if;
  if operation_type='transfer' and (outgoing is null or incoming is null or outgoing->>'account_id'=incoming->>'account_id' or (outgoing->>'currency'=incoming->>'currency' and (outgoing->>'amount')::numeric<>(incoming->>'amount')::numeric)) then raise exception 'Invalid transfer' using errcode='22023'; end if;
  insert into public.telegram_finance_operations(telegram_user_id,type,category_id,description,occurred_at,client_mutation_id)
   values(p_user,operation_type,category,p_body->>'description',(p_body->>'occurred_at')::timestamptz,(p_body->>'client_mutation_id')::uuid) returning id into operation_id;
  for part in select value from jsonb_array_elements(p_body->'parts') loop
   insert into public.telegram_finance_operation_parts(operation_id,telegram_user_id,account_id,direction,amount,currency,sort_order)
    values(operation_id,p_user,(part->>'account_id')::uuid,part->>'direction',(part->>'amount')::numeric,part->>'currency',(part->>'sort_order')::integer);
  end loop;
  return public.telegram_finance_operation_json(p_user,operation_id);
 end if;
end $$;
revoke all on function public.telegram_finance_operation_json(bigint,uuid),public.telegram_finance_read(bigint,text,jsonb),public.telegram_finance_mutate(bigint,text,text,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.telegram_finance_operation_json(bigint,uuid),public.telegram_finance_read(bigint,text,jsonb),public.telegram_finance_mutate(bigint,text,text,uuid,bigint,jsonb) to service_role;
commit;
