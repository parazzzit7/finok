// In-memory integration of real webhook -> service -> SQL -> outbox, with synthetic fixtures only.
const {PGlite}=require('@electric-sql/pglite');
const {handleWebhook}=require('../.test-build/src/server/telegram/webhook');
const {textOperationFlow}=require('../.test-build/src/server/telegram/text/flow');
const {ingestionStore}=require('../.test-build/src/server/telegram/store');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const db=new PGlite();await db.exec('create role anon;create role authenticated;create role service_role bypassrls;');
 const dir='supabase/telegram-ingestion/migrations/';for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())await db.exec(fs.readFileSync(dir+file,'utf8'));
 const config={token:'synthetic-token',secret:'synthetic-secret',username:'LaviTestBot',miniAppUrl:'https://app.test',databaseUrl:'https://ingestion.test',databaseKey:'synthetic-key'};
 const transport=async(url,init)=>{
  const target=new URL(String(url));assert.equal(target.origin,config.databaseUrl);assert.ok(!target.pathname.startsWith('/api/'));
  const name=target.pathname.split('/').pop();assert.match(name,/^telegram_(?:text_gate|text_replies|text_process|finance_read|claim|finish)$/);
  const input=JSON.parse(init.body),keys=Object.keys(input),values=Object.values(input).map(v=>v!==null&&typeof v==='object'?JSON.stringify(v):v);
  try{return Response.json((await db.query(`select public.${name}(${keys.map((k,i)=>`${k} => $${i+1}`).join(',')}) value`,values)).rows[0].value);}catch(error){return Response.json({code:error.code},{status:400});}
 };
 const flow=textOperationFlow(config,transport),store=ingestionStore(config,transport);let next=100,failSend=false;const sent=[];
 const adapter={sendMessage:async message=>{if(failSend)throw new Error('synthetic-token');sent.push(message);}};
 async function send(text,owner=42,id=++next,customFlow=flow){const start=sent.length;const response=await handleWebhook(new Request('https://app.test/webhook',{method:'POST',headers:{'content-type':'application/json','x-telegram-bot-api-secret-token':config.secret},body:JSON.stringify({update_id:id,message:{message_id:id,from:{id:owner,is_bot:false},chat:{id:owner,type:'private'},date:1795150800,text}})}),config,store,adapter,customFlow);return {status:response.status,messages:sent.slice(start),id};}
 const count=async table=>(await db.query(`select count(*)::int n from ${table}`)).rows[0].n;
 const latest=async()=> (await db.query("select * from telegram_drafts where telegram_user_id=42 order by source_update_id desc limit 1")).rows[0];
 async function addAccount(owner,name,currency='RUB'){return (await db.query("insert into telegram_finance_accounts(telegram_user_id,name,type,currency,opening_balance) values($1,$2,'cash',$3,1000) returning id",[owner,name,currency])).rows[0].id;}
 await db.exec('insert into telegram_users(telegram_user_id) values(42),(84);select telegram_finance_seed_categories(42);select telegram_finance_seed_categories(84);');
 const a=await addAccount(42,'Тинькофф');const foreign=await addAccount(84,'Foreign');
 let r=await send('Кофе 350');assert.equal(r.status,200);assert.match(r.messages[0].text,/350.0000 RUB/);assert.match(r.messages[0].text,/Тинькофф/);assert.match(r.messages[0].text,/Кафе/);assert.ok(r.messages[0].reply_markup.keyboard);assert.equal(await count('telegram_finance_operations'),0);
 let d=await latest();const mutation=d.normalized_payload.input.client_mutation_id;await send('Кофе 350',42,r.id);assert.equal(await count('telegram_drafts'),1);assert.equal((await latest()).normalized_payload.input.client_mutation_id,mutation);
 await assert.rejects(db.query("select telegram_operation_draft(42,'confirm',null,null,null,$1)",[d.id]));
 // Concurrent JS requests to the real SQL RPC are serialized by single-connection PGlite.
 const confirms=await Promise.all([send('Подтвердить'),send('Подтвердить')]);assert.ok(confirms.every(r=>r.status===200));assert.equal(await count('telegram_finance_operations'),1);assert.equal(await count('telegram_finance_operation_parts'),1);d=await latest();assert.equal(d.status,'confirmed');assert.ok(d.operation_id);assert.ok(d.confirmed_at);assert.ok(confirms.flatMap(r=>r.messages).some(m=>m.reply_markup?.remove_keyboard));assert.ok(confirms.flatMap(r=>r.messages).some(m=>m.reply_markup?.inline_keyboard?.[0][0].web_app));
 await send('Подтвердить',42,confirms[0].id);assert.equal(await count('telegram_finance_operations'),1);
 await send('Кофе 10');const old=(await latest()).id;await send('Кофе 20');assert.equal((await db.query('select status from telegram_drafts where id=$1',[old])).rows[0].status,'superseded');
 let terminal=await send('Отменить');assert.equal(terminal.messages[0].text,'Операция отменена');assert.equal((await latest()).status,'cancelled');await send('Отменить');await send('Подтвердить');assert.equal(await count('telegram_finance_operations'),1);
 await send('Кофе 20');await send('Изменить');assert.equal((await latest()).status,'superseded');await send('Кофе 30');assert.equal((await latest()).status,'awaiting_confirmation');
 // Age only synthetic fixture requests to start a new rate window.
 await db.exec("update telegram_updates set received_at=now()-interval '2 minutes'");
 d=await latest();assert.equal((await db.query('select telegram_confirm_draft(84,$1) value',[d.id])).rows[0].value.status,'not_found');
 await db.query("update telegram_drafts set created_at=now()-interval '1 hour',expires_at=now()-interval '1 second' where id=$1",[d.id]);await send('Подтвердить');assert.equal((await latest()).status,'expired');
 const noAccounts=await send('Кофе 350',99);assert.match(noAccounts.messages[0].text,/создайте счёт/);assert.equal(noAccounts.messages[0].reply_markup.inline_keyboard[0][0].text,'Открыть Lavi');
 const b=await addAccount(42,'Наличные'),usd=await addAccount(42,'Долларовая карта','USD');
 const ambiguous=await send('Кофе 1');for(const name of ['Тинькофф','Наличные','Долларовая карта'])assert.ok(ambiguous.messages[0].text.includes(name));assert.ok(!ambiguous.messages[0].text.includes(a));assert.ok(!ambiguous.messages[0].text.includes('Foreign'));
 for(const phrase of ['Зарплата 80 на Тинькофф','Перевёл 5 с Тинькофф на Наличные','Перевод 1 USD с Долларовой карты на Наличные 90 RUB']){await send(phrase);await send('Подтвердить');}
 assert.equal(await count('telegram_finance_operations'),4);assert.equal(await count('telegram_finance_operation_parts'),6);
 await db.exec("update telegram_updates set received_at=now()-interval '2 minutes'");
 // DB must repeat account/category checks after preview, including crafted stale payloads.
 for(const invalid of ['foreign','category_kind','deleted_account','deleted_category']){
  await send('Кофе 1 с Тинькофф');d=await latest();
  if(invalid==='foreign')await db.query("update telegram_drafts set normalized_payload=jsonb_set(normalized_payload,'{input,parts,0,account_id}',to_jsonb($1::text)) where id=$2",[foreign,d.id]);
  if(invalid==='category_kind')await db.query("update telegram_drafts set normalized_payload=jsonb_set(normalized_payload,'{input,category_id}',to_jsonb((select id::text from telegram_finance_categories where telegram_user_id=42 and kind='income' limit 1))) where id=$1",[d.id]);
  if(invalid==='deleted_account')await db.query('update telegram_finance_accounts set deleted_at=now() where id=$1',[a]);
  if(invalid==='deleted_category')await db.query("update telegram_finance_categories set deleted_at=now() where id=$1",[d.normalized_payload.input.category_id]);
  await assert.rejects(db.query('select telegram_confirm_draft(42,$1)',[d.id]));assert.equal((await latest()).status,'awaiting_confirmation');assert.equal(await count('telegram_finance_operations'),4);
  await db.exec('update telegram_finance_accounts set deleted_at=null;update telegram_finance_categories set deleted_at=null');
 }
 // An actual insert failure must undo operation + confirmed receipt + source/outbox writes.
 await db.exec("create function fail_text_part() returns trigger language plpgsql as $$begin raise exception 'synthetic insert failure';end$$;create trigger fail_text_part before insert on telegram_finance_operation_parts for each row execute function fail_text_part();");
 const failedUpdate=++next;assert.equal((await send('Подтвердить',42,failedUpdate)).status,503);assert.equal((await latest()).status,'awaiting_confirmation');assert.equal(await count('telegram_finance_operations'),4);assert.equal((await db.query('select count(*)::int n from telegram_updates where update_id=$1',[failedUpdate])).rows[0].n,0);
 await db.exec('drop trigger fail_text_part on telegram_finance_operation_parts;drop function fail_text_part();');
 failSend=true;assert.equal((await send('Подтвердить',42,failedUpdate)).status,200);failSend=false;assert.equal((await latest()).status,'confirmed');assert.equal(await count('telegram_finance_operations'),5);assert.ok((await db.query("select count(*)::int n from telegram_outbox where status='failed'")).rows[0].n>0);
 const recoveryId=++next;const pending=await flow.process({updateId:recoveryId,userId:99,chatId:99,messageId:recoveryId,date:1795150800,text:'Кофе 1'});assert.ok(pending.length);const recovered=await send('Кофе 1',99,recoveryId);assert.equal(recovered.messages.length,1);assert.equal((await db.query('select status from telegram_outbox where id=$1',[pending[0]])).rows[0].status,'sent');
 await send('x'.repeat(1001),99);assert.match(sent.at(-1).text,/слишком длинное/);
 const brokenParser=textOperationFlow(config,transport,()=>{throw new Error('SQL secret stack');});await send('hello',99,++next,brokenParser);assert.match(sent.at(-1).text,/Не удалось распознать/);
 for(let i=0;i<22;i++)await send('Кофе 1',99);assert.match(sent.at(-1).text,/через минуту/);
 for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(db.query("select telegram_text_gate(42,9999)"));await assert.rejects(db.query("select telegram_confirm_draft(42,null)"));await db.exec('reset role');}
 await db.close();console.log('PASS: complete webhook/SQL/outbox flow, atomic confirmation/rollback, concurrency submissions/idempotency, terminal states, tenant revalidation, keyboard remove+web_app, rate limit, send failure retention');
})().catch(e=>{console.error(e);process.exitCode=1;});
