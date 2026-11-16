// Local in-memory integration only. Requires external PGlite via NODE_PATH.
const {PGlite}=require('@electric-sql/pglite');
const {handleFinance}=require('../.test-build/src/server/telegram/finance/api');
const fs=require('node:fs'),assert=require('node:assert/strict'),{randomUUID,createHash}=require('node:crypto');
(async()=>{
 const db=new PGlite();await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
 const dir='supabase/telegram-ingestion/migrations/';for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())await db.exec(fs.readFileSync(dir+file,'utf8'));
 const tokens={42:'a'.repeat(43),99:'b'.repeat(43)};
 for(const owner of [42,99])await db.query('select public.telegram_web_session_create($1,$2,null,null,null,null,null)',[owner,createHash('sha256').update(tokens[owner]).digest('hex')]);
 const env={NODE_ENV:'production',TELEGRAM_MINI_APP_URL:'https://app.test',TELEGRAM_INGEST_SUPABASE_URL:'https://ingest.test',TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY:'secret'};
 const transport=async(url,init)=>{
  assert.equal(new URL(String(url)).origin,'https://ingest.test');const name=new URL(String(url)).pathname.split('/').pop();assert.match(name,/^telegram_(?:web_session_get|finance_read|finance_mutate)$/);
  const input=JSON.parse(init.body);const keys=Object.keys(input);const values=Object.values(input).map(v=>v!==null&&typeof v==='object'?JSON.stringify(v):v);
  try{const data=(await db.query(`select public.${name}(${keys.map((k,i)=>`${k} => $${i+1}`).join(',')}) as value`,values)).rows[0].value;return Response.json(data);}catch(error){return Response.json({code:error.code,message:'SQL INTERNAL secret'},{status:400});}
 };
 async function call(resource,method='GET',body,owner=42,id,query=''){
  const request=new Request('https://app.test/api/telegram/mini-app/'+resource+query,{method,headers:{cookie:'lavi_tg_session='+tokens[owner],origin:'https://app.test','content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(body??{})})});
  const response=await handleFinance(request,resource,id,env,transport);const data=await response.json();assert.equal(response.headers.get('cache-control'),'no-store');return {status:response.status,...data};
 }
 function success(r){assert.equal(r.status,200,JSON.stringify(r));return r.item;}
 const createAccount=(name,currency='RUB',owner=42)=>call('accounts','POST',{name,type:'cash',currency,opening_balance:'100',client_mutation_id:randomUUID()},owner).then(success);
 const a=await createAccount('A'),b=await createAccount('B'),usd=await createAccount('Dollar','USD'),foreign=await createAccount('Foreign','RUB',99);
 assert.equal((await call('accounts')).items.length,3);assert.equal((await call('accounts','PATCH',{version:'1',name:'hack'},42,foreign.id)).status,404);assert.equal((await call('accounts','DELETE',{},42,foreign.id)).status,404);
 const mutation=randomUUID();const payload={name:'Idempotent',type:'cash',currency:'RUB',opening_balance:'0.1',client_mutation_id:mutation};
 const once=success(await call('accounts','POST',payload));assert.equal(success(await call('accounts','POST',payload)).id,once.id);
 const updated=success(await call('accounts','PATCH',{version:'1',name:'Renamed'},42,once.id));assert.equal(updated.version,'2');assert.equal((await call('accounts','PATCH',{version:'1',name:'Stale'},42,once.id)).status,409);
 const category=success(await call('categories','POST',{name:'Food',kind:'expense',client_mutation_id:randomUUID()}));
 const income=success(await call('categories','POST',{name:'Pay',kind:'income',client_mutation_id:randomUUID()}));
 const catMutation=randomUUID(),catInput={name:'Custom',kind:'expense',client_mutation_id:catMutation};
 const custom=success(await call('categories','POST',catInput));assert.equal(success(await call('categories','POST',catInput)).id,custom.id);
 assert.equal(success(await call('categories','PATCH',{version:'1',name:'Changed'},42,custom.id)).version,'2');
 assert.equal((await call('categories','PATCH',{version:'1',name:'Stale'},42,custom.id)).status,409);
 assert.equal((await call('categories','POST',{...catInput,client_mutation_id:randomUUID(),is_system:true})).status,400);
 const foreignCategory=success(await call('categories','POST',{name:'Foreign',kind:'expense',client_mutation_id:randomUUID()},99));
 const base={type:'expense',category_id:category.id,occurred_at:new Date().toISOString(),client_mutation_id:randomUUID(),parts:[{account_id:a.id,direction:'out',amount:'0.1',currency:'RUB',sort_order:0}]};
 const expense=success(await call('operations','POST',base));assert.equal(success(await call('operations','POST',base)).id,expense.id);
 assert.equal((await call('operations','POST',{...base,client_mutation_id:randomUUID(),category_id:foreignCategory.id})).status,422);
 assert.equal((await call('operations','POST',{...base,client_mutation_id:randomUUID(),parts:[{...base.parts[0],account_id:foreign.id}]})).status,422);
 assert.equal((await call('operations','POST',{...base,client_mutation_id:randomUUID(),category_id:income.id})).status,422);
 success(await call('operations','POST',{...base,type:'income',category_id:income.id,client_mutation_id:randomUUID(),parts:[{...base.parts[0],direction:'in',amount:'0.2'}]}));
 const transfer={...base,type:'transfer',category_id:null,client_mutation_id:randomUUID(),parts:[{...base.parts[0],amount:'1'}, {account_id:b.id,direction:'in',amount:'1',currency:'RUB',sort_order:1}]};
 success(await call('operations','POST',transfer));
 success(await call('operations','POST',{...transfer,client_mutation_id:randomUUID(),parts:[transfer.parts[0],{...transfer.parts[1],account_id:usd.id,currency:'USD',amount:'0.01'}]}));
 for(const parts of [[transfer.parts[0]],[transfer.parts[0],{...transfer.parts[1],direction:'out'}],[transfer.parts[0],{...transfer.parts[1],account_id:a.id}]])assert.equal((await call('operations','POST',{...transfer,client_mutation_id:randomUUID(),parts})).status,422);
 assert.equal((await call('operations','DELETE',{},99,expense.id)).status,404);
 assert.equal((await call('operations','DELETE',{version:'2'},42,expense.id)).status,409);
 assert.equal((await call('operations','POST',{...base,parts:[{...base.parts[0],telegram_user_id:'99'}]})).status,400);
 // Direct RPC checks bypass the TypeScript validator and still reject invalid tenants/rules.
 const direct=payload=>db.query("select telegram_finance_mutate(42,'operations','create',null,null,$1::jsonb)",[JSON.stringify({...payload,client_mutation_id:randomUUID()})]);
 for(const invalid of [{...base,category_id:foreignCategory.id},{...base,parts:[{...base.parts[0],account_id:foreign.id}]},{...transfer,parts:[transfer.parts[0]]},{...transfer,parts:[transfer.parts[0],{...transfer.parts[1],amount:'2'}]},{...base,parts:[{...base.parts[0],amount:'0'}]},{...base,parts:[{...base.parts[0],currency:'USD'}]}])await assert.rejects(direct(invalid));
 const analytics=await call('analytics');assert.deepEqual(analytics.totals.map(x=>[x.type,x.amount]).sort(),[['expense','0.1000'],['income','0.2000']]);
 assert.equal((await call('operations','GET',undefined,99)).items.length,0);
 const page=await call('operations','GET',undefined,42,undefined,'?page_size=1');assert.equal(page.items.length,1);assert.ok(page.next_cursor);
 const next=await call('operations','GET',undefined,42,undefined,'?page_size=1&cursor='+page.next_cursor);assert.notEqual(next.items[0].id,page.items[0].id);
 assert.equal((await call('operations','GET',undefined,42,undefined,'?account_id='+usd.id)).items.length,1);
 assert.equal((await call('operations','GET',undefined,42,undefined,'?page_size=101')).status,400);
 assert.equal((await call('analytics','GET',undefined,42,undefined,'?from=2020-01-01&to=2026-11-16')).status,400);
 success(await call('operations','POST',{...base,type:'income',category_id:income.id,client_mutation_id:randomUUID(),parts:[{account_id:usd.id,direction:'in',currency:'USD',amount:'0.3',sort_order:0}]}));
 const oldDate=new Date();oldDate.setUTCDate(1);oldDate.setUTCMonth(oldDate.getUTCMonth()-1);
 success(await call('operations','POST',{...base,occurred_at:oldDate.toISOString(),client_mutation_id:randomUUID(),parts:[{account_id:usd.id,direction:'out',currency:'USD',amount:'5',sort_order:0}]}));
 const monthly=await call('analytics');assert.equal(monthly.operation_count,5);assert.equal(monthly.totals.find(x=>x.type==='income'&&x.currency==='RUB').amount,'0.2000');assert.equal(monthly.totals.find(x=>x.type==='income'&&x.currency==='USD').amount,'0.3000');
 success(await call('operations','DELETE',{version:'1'},42,expense.id));success(await call('operations','DELETE',{},42,expense.id));
 assert.equal((await call('analytics')).totals.filter(x=>x.type==='expense').length,0);
 assert.equal((await db.query('select count(*)::int as n from telegram_finance_operation_parts where operation_id=$1',[expense.id])).rows[0].n,1);
 assert.equal((await call('accounts')).items.find(x=>x.id===a.id).balance,'98.2000');
 success(await call('accounts','PATCH',{version:'1',status:'archived'},42,b.id));assert.equal((await call('operations','POST',{...base,category_id:null,client_mutation_id:randomUUID(),parts:[{...base.parts[0],account_id:b.id}]})).status,422);
 const before=(await db.query('select count(*)::int as n from telegram_finance_operations')).rows[0].n;
 await db.exec(`create function public.fail_test_part() returns trigger language plpgsql as $$ begin raise exception 'synthetic part failure'; end $$; create trigger test_failure before insert on public.telegram_finance_operation_parts for each row execute function public.fail_test_part();`);
 assert.equal((await call('operations','POST',{...base,client_mutation_id:randomUUID()})).status,500);
 assert.equal((await db.query('select count(*)::int as n from telegram_finance_operations')).rows[0].n,before);
 await db.exec('drop trigger test_failure on public.telegram_finance_operation_parts; drop function public.fail_test_part();');
 success(await call('categories','DELETE',{},42,category.id));success(await call('categories','DELETE',{},42,category.id));
 assert.equal((await call('operations','POST',{...base,client_mutation_id:randomUUID()})).status,422);
 assert.equal((await call('accounts','PATCH',{version:'1',currency:'USD'},42,a.id)).status,422);
 assert.equal((await call('categories','PATCH',{version:'1',kind:'expense'},42,income.id)).status,422);
 success(await call('accounts','DELETE',{},42,a.id));success(await call('accounts','DELETE',{},42,a.id));
 assert.equal((await call('accounts')).items.some(x=>x.id===a.id),false);
 assert.equal((await call('operations','POST',{...base,category_id:null,client_mutation_id:randomUUID()})).status,422);
 assert.equal((await db.query('select count(*)::int as n from telegram_finance_operation_parts where account_id=$1',[a.id])).rows[0].n,4);
 assert.equal(success(await call('operations','POST',base)).id,expense.id);
 await db.exec('set role service_role');assert.ok((await db.query("select telegram_finance_read(42,'accounts','{}') as value")).rows[0].value.length);await db.exec('reset role');
 const flags=(await db.query("select relrowsecurity,relforcerowsecurity from pg_class where relname in ('telegram_finance_accounts','telegram_finance_categories','telegram_finance_operations','telegram_finance_operation_parts')")).rows;assert.equal(flags.length,4);assert.ok(flags.every(r=>r.relrowsecurity&&r.relforcerowsecurity));
 for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(db.query('select * from telegram_finance_accounts'));await assert.rejects(db.query("select telegram_finance_read(42,'accounts','{}')"));await db.exec('reset role');}
 const bootstrap=await call('bootstrap');assert.equal(bootstrap.status,200);assert.equal(JSON.stringify(bootstrap).includes('telegram_user_id'),false);assert.equal(JSON.stringify(bootstrap).includes('secret'),false);
 await db.close();console.log('PASS: real SQL + API tenant isolation, CRUD/version/soft-delete, exact balances, history/cursor/filters, analytics, atomic rollback, idempotency, grants');
})().catch(error=>{console.error(error);process.exitCode=1});
