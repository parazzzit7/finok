import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { handleMiniAppSession, requireTelegramSession, hashSessionToken } from '../src/server/telegram/webSession';
const env = { NODE_ENV: 'production', TELEGRAM_BOT_TOKEN: 'synthetic-bot-token', TELEGRAM_MINI_APP_URL: 'https://app.example.test', TELEGRAM_INGEST_SUPABASE_URL: 'https://ingest.example.test', TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY: 'synthetic-db-key' };
function signed(age = 0) {
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - age), user: JSON.stringify({ id: 42, first_name: 'Test', username: 'synthetic_user' }) });
  const check = [...params.entries()].sort(([a], [b]) => a < b ? -1 : 1).map(([k,v]) => `${k}=${v}`).join('\n');
  params.set('hash', createHmac('sha256', createHmac('sha256', 'WebAppData').update(env.TELEGRAM_BOT_TOKEN).digest()).update(check).digest('hex'));
  return params.toString();
}
function req(method = 'POST', options: { cookie?: string; origin?: string | null; type?: string; body?: string } = {}) {
  const headers: Record<string,string> = { 'content-type': options.type ?? 'application/json' };
  if (options.origin !== null) headers.origin = options.origin ?? 'https://app.example.test';
  if (options.cookie) headers.cookie = options.cookie;
  return new Request('https://app.example.test/api/telegram/mini-app/session', { method, headers, ...(method === 'POST' ? { body: options.body ?? JSON.stringify({ initData: signed() }) } : {}) });
}
const row = { id: '00000000-0000-0000-0000-000000000001', telegram_user_id: '42', expires_at: new Date(Date.now() + 43200000).toISOString(), revoked_at: null, first_name: 'Test', username: 'synthetic_user', linked: false };
function fake(response: unknown = row) {
  const calls: Array<{url: string; body: any}> = [];
  const transport = (async (url: RequestInfo | URL, init?: RequestInit) => { calls.push({ url: String(url), body: JSON.parse(String(init?.body)) }); return Response.json(response); }) as typeof fetch;
  return { calls, transport };
}
test('POST creates hash-only session and secure HttpOnly cookie; response omits credentials', async () => {
  const f = fake(); const initData = signed();
  const response = await handleMiniAppSession(req('POST', { body: JSON.stringify({ initData }) }), env, f.transport);
  assert.equal(response.status, 200);
  const cookie = response.headers.get('set-cookie')!;
  for (const text of ['HttpOnly','Secure','SameSite=Lax','Path=/','Max-Age=43200']) assert.ok(cookie.includes(text));
  const token = cookie.split(';')[0].split('=')[1];
  assert.equal(Buffer.from(token, 'base64url').length, 32);
  assert.equal(f.calls[0].body.p_hash, hashSessionToken(token));
  const db = JSON.stringify(f.calls); const body = await response.text();
  for (const text of [token, initData]) { assert.equal(db.includes(text),false); assert.equal(body.includes(text),false); }
  for (const text of [env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY, f.calls[0].body.p_hash]) assert.equal(body.includes(text),false);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});
test('initData age and bad signature are enforced before database', async () => {
  for (const age of [599, 600]) { const f = fake(); assert.equal((await handleMiniAppSession(req('POST', { body: JSON.stringify({initData:signed(age)}) }), env, f.transport)).status,200); }
  for (const initData of [signed(601), signed(-1), signed().replace(/hash=[^&]+/, 'hash='+'0'.repeat(64))]) { const f=fake(); assert.equal((await handleMiniAppSession(req('POST',{body:JSON.stringify({initData})}),env,f.transport)).status,401); assert.equal(f.calls.length,0); }
});
test('GET checks cookie hash, DB owner, expiry and revocation', async () => {
  const token = 'a'.repeat(43); const f=fake();
  const request=req('GET',{cookie:`lavi_tg_session=${token}`});
  const session=await requireTelegramSession(request,env,f.transport);
  assert.equal(session?.telegram_user_id,'42');
  assert.equal(f.calls[0].body.p_hash,createHash('sha256').update(token).digest('hex'));
  assert.equal((await handleMiniAppSession(request,env,f.transport)).status,200);
  for(const bad of [null,{...row,expires_at:new Date(0).toISOString()},{...row,revoked_at:new Date().toISOString()}]) assert.equal((await handleMiniAppSession(request,env,fake(bad).transport)).status,401);
  for(const cookie of [undefined,'lavi_tg_session=invalid']) { const empty=fake(); assert.equal((await handleMiniAppSession(req('GET',{cookie}),env,empty.transport)).status,401); assert.equal(empty.calls.length,0); }
});
test('DELETE is idempotent, clears cookie and rejects missing or foreign Origin',async()=>{
  const f=fake(null);const request=req('DELETE',{cookie:'lavi_tg_session='+'a'.repeat(43)});
  for(let i=0;i<2;i++){ const r=await handleMiniAppSession(request,env,f.transport);assert.equal(r.status,200);assert.match(r.headers.get('set-cookie')!,/Max-Age=0/); }
  for(const origin of [null,'https://evil.example.test']) assert.equal((await handleMiniAppSession(req('DELETE',{origin}),env,f.transport)).status,403);
  assert.equal(f.calls.length,2);
});
test('request validation rejects media, oversized input and owner injection without storage',async()=>{
  const f=fake();
  for(const [options,status] of [[{type:'text/plain'},415],[{body:'x'.repeat(16385)},413],[{body:'{'},400],[{body:JSON.stringify({initData:signed(),telegram_user_id:'99'})},400],[{origin:null},403]] as const) assert.equal((await handleMiniAppSession(req('POST',options),env,f.transport)).status,status);
  assert.equal(f.calls.length,0);
});
test('cookie security is configurable for tests and preview Origin uses trusted env',async()=>{
  const r=await handleMiniAppSession(req(),{...env,NODE_ENV:'test'},fake().transport);assert.equal(r.headers.get('set-cookie')!.includes('Secure'),false);
  const preview='https://preview.example.test';assert.equal((await handleMiniAppSession(req('POST',{origin:preview}),{...env,VERCEL_URL:'preview.example.test'},fake().transport)).status,200);
  assert.equal((await handleMiniAppSession(req('POST',{origin:'https://forged.example.test'}),env,fake().transport)).status,403);
});
test('rotation passes only hash of previous cookie',async()=>{
  const f=fake();const token='b'.repeat(43);await handleMiniAppSession(req('POST',{cookie:'lavi_tg_session='+token}),env,f.transport);
  assert.equal(f.calls[0].body.p_previous_hash,hashSessionToken(token));assert.equal(JSON.stringify(f.calls).includes(token),false);
});
test('migration forces RLS, restricts grants, hashes, cap and atomic locking',()=>{
  const sql=readFileSync('supabase/telegram-ingestion/migrations/20261116073524_telegram_web_sessions.sql','utf8');
  for(const text of ['token_hash text not null unique','force row level security','enable row level security','expires_at > created_at','pg_advisory_xact_lock(p_user_id)','>= 5','order by created_at, id limit 1',"interval '12 hours'",'telegram_finance_seed_categories(p_user_id)','from public, anon, authenticated','to service_role','set search_path = pg_catalog, public']) assert.ok(sql.includes(text),text);
  assert.doesNotMatch(sql,/on delete cascade|raw_token|session_token\s+text/i);
  assert.match(readFileSync('src/server/telegram/webSession.ts','utf8'),/^import 'server-only'/);
});
