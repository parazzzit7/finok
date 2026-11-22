// Only in-memory PostgreSQL. The dependency is supplied by external test tooling, not the app.
const { PGlite } = require('@electric-sql/pglite');
const fs = require('node:fs'), assert = require('node:assert/strict');
(async () => {
 const db = new PGlite();
 await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
 const dir = 'supabase/telegram-ingestion/migrations/';
 for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(dir + file, 'utf8'));
 await db.exec('insert into telegram_users(telegram_user_id) values(42),(99);');
 const rpc = async (sql, args = []) => (await db.query('select ' + sql + ' as value', args)).rows[0].value;
 const preferences = (owner, enabled = null, version = null, consent = null) => rpc('telegram_ai_preferences($1,$2,$3,$4)', [owner, enabled, version, consent]);
 const key = n => String(n).padStart(64, '0');
 const reserve = (n, owner = 42, model = 'gpt-6-luna') => rpc('telegram_ai_reserve($1,$2,$3)', [owner, key(n), model]);
 const finish = (id, outcome = 'success', owner = 42) => rpc('telegram_ai_finish($1,$2,$3,120,80)', [owner, id, outcome]);
 assert.deepEqual(await preferences(42), { ai_parser_enabled: false, ai_consent_version: null, version: '0' });
 assert.equal((await reserve(1)).status, 'consent_required');
 await assert.rejects(preferences(42, true, '0', 'old'));
 assert.equal((await preferences(42, true, '0', 'lavi-ai-1')).version, '1');
 await assert.rejects(preferences(42, false, '0'));
 assert.equal((await preferences(99)).ai_parser_enabled, false);
 const first = await reserve(1); assert.equal(first.status, 'allowed');
 assert.equal((await reserve(1)).status, 'duplicate');
 // Another owner cannot complete an attempt and does not see the consent of A.
 await finish(first.id, 'success', 99); assert.equal((await db.query('select outcome from telegram_ai_usage where id=$1', [first.id])).rows[0].outcome, 'pending');
 await finish(first.id); await finish(first.id, 'provider_error');
 assert.equal((await db.query('select outcome from telegram_ai_usage where id=$1', [first.id])).rows[0].outcome, 'success');
 for (let i = 2; i <= 5; i++) { const r = await reserve(i); assert.equal(r.status, 'allowed'); await finish(r.id); }
 assert.equal((await reserve(6)).status, 'minute_limit');
 await preferences(99, true, '0', 'lavi-ai-1'); assert.equal((await reserve(1, 99)).status, 'allowed');
 // Age only in-memory fixtures. Reservations count even if provider result is lost.
 await db.exec("update telegram_ai_usage set created_at=now()-interval '2 minutes' where telegram_user_id=42");
 for (let i = 6; i <= 30; i++) {
  const r = await reserve(i); assert.equal(r.status, 'allowed'); await finish(r.id);
  await db.query("update telegram_ai_usage set created_at=now()-interval '2 minutes' where id=$1", [r.id]);
 }
 assert.equal((await reserve(31)).status, 'daily_limit');
 await db.exec("update telegram_ai_usage set usage_day=usage_day-1 where telegram_user_id=42");
 for (let i = 31; i <= 33; i++) { const r = await reserve(i); assert.equal(r.status, 'allowed'); await finish(r.id, 'provider_error'); }
 assert.equal((await reserve(34)).status, 'circuit_open'); assert.equal((await reserve(2, 99)).status, 'circuit_open');
 await db.exec("update telegram_ai_provider_state set open_until=now()-interval '1 second'");
 const recovered = await reserve(34); assert.equal(recovered.status, 'allowed'); await finish(recovered.id);
 await preferences(42, false, '1'); assert.equal((await reserve(35)).status, 'consent_required');
 const schema = (await db.query("select relname,relrowsecurity,relforcerowsecurity from pg_class where relname in ('telegram_user_preferences','telegram_ai_usage','telegram_ai_provider_state')")).rows;
 assert.equal(schema.length, 3); assert.ok(schema.every(t => t.relrowsecurity && t.relforcerowsecurity));
 const usageColumns = (await db.query("select column_name from information_schema.columns where table_name='telegram_ai_usage'")).rows.map(r => r.column_name);
 for (const field of ['prompt','response','raw_text','username','session_hash','account_id']) assert.ok(!usageColumns.includes(field));
 for (const role of ['anon','authenticated']) {
  await db.exec('set role ' + role);
  await assert.rejects(db.query('select * from telegram_user_preferences'));
  await assert.rejects(db.query('select * from telegram_ai_usage'));
  await assert.rejects(db.query('select * from telegram_ai_provider_state'));
  await assert.rejects(db.query('select telegram_ai_preferences(42)'));
  await assert.rejects(db.query("select telegram_ai_reserve(42,$1,'gpt-6-luna')", [key(99)]));
  await db.exec('reset role');
 }
 assert.equal((await db.query("select count(*)::int n from pg_proc f cross join lateral aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) a where proname like 'telegram_ai_%' and a.grantee=0 and a.privilege_type='EXECUTE'")).rows[0].n, 0);
 await db.exec('set role service_role'); assert.equal((await preferences(42)).ai_parser_enabled, false); await db.exec('reset role');
 assert.equal((await db.query('select count(*)::int n from telegram_finance_operations')).rows[0].n, 0);
 assert.equal((await db.query('select count(*)::int n from telegram_drafts')).rows[0].n, 0);
 await db.close();
 console.log('PASS: real SQL consent/OCC, tenant isolation, atomic reservations, duplicate, 5/minute, 30/day, shared circuit/recovery, no raw text, RLS/FORCE/grants, zero ledger/draft writes. PGlite uses one connection: hosted multi-session verification pending T-06.2.');
})().catch(e => { console.error(e); process.exitCode = 1; });
