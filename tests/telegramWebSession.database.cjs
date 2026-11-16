// Runs only in an ephemeral local PostgreSQL engine. No network/database credentials.
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs');const assert=require('node:assert/strict');const crypto=require('node:crypto');
(async()=>{
 const db=new PGlite();
 await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
 const dir=require('node:path').join(process.cwd(),'supabase/telegram-ingestion/migrations/');
 for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(dir+file,'utf8'));
 const hash=i=>crypto.createHash('sha256').update(String(i)).digest('hex');
 const create=async(i,previous=null)=> (await db.query('select public.telegram_web_session_create($1,$2,$3,$4,$5,$6,$7) as session',[42,hash(i),previous,null,'Synthetic','synthetic','ru'])).rows[0].session;
 for(let i=1;i<=6;i++) await create(i);
 let rows=(await db.query('select token_hash,revoked_at,expires_at>created_at as ttl from telegram_web_sessions')).rows;
 assert.equal(rows.filter(r=>!r.revoked_at).length,5);assert.ok(rows.find(r=>r.token_hash===hash(1)).revoked_at);assert.ok(rows.every(r=>r.ttl));
 await create(7,hash(6));assert.equal((await db.query('select revoked_at is not null as revoked from telegram_web_sessions where token_hash=$1',[hash(6)])).rows[0].revoked,true);
 await assert.rejects(create(7));assert.equal((await db.query('select count(*)::int as n from telegram_web_sessions where revoked_at is null')).rows[0].n,5);
 await db.query('select public.telegram_web_session_revoke($1)',[hash(7)]);
 assert.equal((await db.query('select public.telegram_web_session_get($1) as session',[hash(7)])).rows[0].session,null);
 assert.equal((await db.query('select count(*)::int as n from telegram_finance_categories where telegram_user_id=42')).rows[0].n,10);
 for(const role of ['anon','authenticated']) {
  await db.exec('set role '+role);
  await assert.rejects(db.query('select * from public.telegram_web_sessions'));
  await assert.rejects(db.query('select public.telegram_web_session_get($1)',[hash(2)]));
  await db.exec('reset role');
 }
 await db.close(); console.log('PASS: migrations execute, sixth revokes oldest, rotation, failed create rollback, revoke/get, seed idempotency, anon/authenticated denied');
})().catch(e=>{console.error(e);process.exitCode=1});
