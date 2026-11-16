// Run against a temporary in-memory PostgreSQL instance, never hosted Supabase.
const {PGlite}=require('@electric-sql/pglite');
const {parseTextOperation}=require('../.test-build/src/server/telegram/text/parser');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const db=new PGlite();
 await db.exec('create role anon;create role authenticated;create role service_role bypassrls;');
 const dir='supabase/telegram-ingestion/migrations/';
 for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())await db.exec(fs.readFileSync(dir+file,'utf8'));
 await db.exec("insert into telegram_users(telegram_user_id) values(42),(99);insert into telegram_updates(update_id,telegram_user_id,update_type) values(100,42,'text'),(101,42,'text'),(102,42,'text'),(103,42,'text'),(104,99,'text'),(105,42,'text');select telegram_finance_seed_categories(42);");
 const account=(await db.query("insert into telegram_finance_accounts(telegram_user_id,name,type,currency) values(42,'Наличные','cash','RUB') returning *")).rows[0];
 const categories=(await db.query('select * from telegram_finance_categories where telegram_user_id=42')).rows;
 const result=parseTextOperation('Кофе 350',{ownerId:'42',now:new Date(),utcOffsetMinutes:180,mutationId:'00000000-0000-4000-8000-000000000001',accounts:[{...account,telegram_user_id:'42'}],categories:categories.map(c=>({...c,telegram_user_id:'42'}))});assert.equal(result.status,'parsed');
 const {status,...payload}=result;
 async function rpc(action,update=100,id=null,owner=42,value=payload){return (await db.query('select telegram_operation_draft($1,$2,$3,1,$4::jsonb,$5) as value',[owner,action,update,JSON.stringify(value),id])).rows[0].value;}
 const first=await rpc('create');assert.equal(first.status,'awaiting_confirmation');assert.equal(Date.parse(first.expires_at)-Date.parse(first.created_at),30*60000);
 const replay=await rpc('create');assert.equal(replay.id,first.id);assert.equal(replay.normalized_payload.input.client_mutation_id,first.normalized_payload.input.client_mutation_id);
 const second=await rpc('create',102);assert.notEqual(second.id,first.id);assert.equal((await rpc('confirm',100,first.id)).status,'superseded');
 const delayed=await rpc('create',101);assert.equal(delayed.status,'superseded');assert.equal((await rpc('get')).id,second.id);
 assert.equal(await rpc('confirm',102,second.id,99),null);
 await assert.rejects(rpc('create',104));
 const confirmed=await rpc('confirm',102,second.id);assert.equal(confirmed.status,'confirmed');assert.ok(confirmed.confirmed_at);assert.equal((await rpc('confirm',102,second.id)).confirmed_at,confirmed.confirmed_at);
 const third=await rpc('create',103);assert.equal((await rpc('cancel',103,third.id)).status,'cancelled');assert.ok((await rpc('cancel',103,third.id)).cancelled_at);
 const fourth=await rpc('create',105);assert.equal((await rpc('fail',105,fourth.id)).status,'failed');
 await db.exec("insert into telegram_updates(update_id,telegram_user_id,update_type) values(106,42,'text'),(107,42,'text')");
 const expiring=await rpc('create',106);await db.query("update telegram_drafts set created_at=now()-interval '1 hour',expires_at=now()-interval '1 second' where id=$1",[expiring.id]);assert.equal((await rpc('confirm',106,expiring.id)).status,'expired');
 const editing=await rpc('create',107);assert.equal((await rpc('edit',107,editing.id)).status,'superseded');
 await db.exec("insert into telegram_updates(update_id,telegram_user_id,update_type) values(108,42,'text')");
 await assert.rejects(rpc('create',108,null,42,{...payload,owner_id:99}));
 await assert.rejects(rpc('create',108,null,42,{...payload,preview:{...payload.preview,owner_id:99}}));
 await assert.rejects(rpc('create',108,null,42,{...payload,input:{...payload.input,parts:payload.input.parts.map(p=>({...p,owner_id:99}))}}));
 assert.equal((await db.query('select count(*)::int as n from telegram_finance_operations')).rows[0].n,0);
 assert.equal((await db.query('select count(*)::int as n from telegram_finance_operation_parts')).rows[0].n,0);
 for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(db.query("select telegram_operation_draft(42,'get')"));await assert.rejects(db.query('select * from telegram_drafts'));await db.exec('reset role');}
 await db.close();console.log('PASS: SQL draft replay/stable mutation ID, supersede/out-of-order, tenant isolation, confirm/cancel/edit/fail/expiry, zero ledger writes, grants');
})().catch(e=>{console.error(e);process.exitCode=1;});
