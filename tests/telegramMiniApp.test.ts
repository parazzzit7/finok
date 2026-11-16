import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { handleMiniAppSession, verifyInitData } from '../src/server/telegram/miniAppSession';

const token = 'synthetic-bot-token';
const databaseUrl = 'https://ingestion.example.test';
const databaseKey = 'synthetic-service-key';
const env = { TELEGRAM_BOT_TOKEN: token, TELEGRAM_INGEST_SUPABASE_URL: databaseUrl, TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY: databaseKey, SUPABASE_URL: 'https://financial.example.test', TELEGRAM_MINI_APP_URL: 'https://example.test' };
function signed(fields: Record<string, string>) {
  const params = new URLSearchParams(fields);
  const check = [...params.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, value]) => `${key}=${value}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  params.set('hash', createHmac('sha256', secret).update(check).digest('hex'));
  return params.toString();
}
function raw(user = JSON.stringify({ id: 42, language_code: 'ru' }), seconds = Math.floor(Date.now() / 1000)) {
  return signed({ auth_date: String(seconds), user, query_id: 'synthetic' });
}
function request(body: string, type = 'application/json') { return new Request('https://example.test/api/telegram/mini-app/session', { method: 'POST', headers: { 'content-type': type, origin: 'https://example.test' }, body: JSON.stringify({ initData: body }) }); }

test('valid signed initData returns minimal linked state from ingestion only', async () => {
  const calls: string[] = [];
  const transport = (async (input: RequestInfo | URL) => { calls.push(String(input)); return Response.json({ id: 'session-id', telegram_user_id: '42', expires_at: new Date(Date.now() + 43200000).toISOString(), revoked_at: null, first_name: null, username: null, linked: true }); }) as typeof fetch;
  const response = await handleMiniAppSession(request(raw()), env, transport);
  const body = await response.text();
  assert.deepEqual(JSON.parse(body), { ok: true, authenticated: true, user: { id: '42', firstName: null, username: null }, linked: true });
  assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0]).origin, databaseUrl);
  assert.equal(body.includes(token), false);
  assert.equal(body.includes(databaseKey), false);
  assert.equal(body.includes(databaseUrl), false);
});

test('bad signature, stale date, missing user and duplicate parameters are rejected before database access', async () => {
  let calls = 0;
  const transport = (async () => { calls++; throw new Error('unexpected'); }) as typeof fetch;
  const bad = new URLSearchParams(raw());
  bad.set('hash', '0'.repeat(64));
  const noUser = signed({ auth_date: String(Math.floor(Date.now() / 1000)) });
  for (const input of [bad.toString(), raw(undefined, Math.floor(Date.now() / 1000) - 86401), noUser, `${raw()}&user=duplicate`]) {
    const response = await handleMiniAppSession(request(input), env, transport);
    assert.equal(response.status, 401);
  }
  assert.equal(calls, 0);
});

test('rejects oversized body and wrong content type', async () => {
  assert.equal((await handleMiniAppSession(request('x'.repeat(8193)), env)).status, 413);
  assert.equal((await handleMiniAppSession(request(raw(), 'text/plain'), env)).status, 415);
});

test('database errors reveal no secrets and same financial project is rejected', async () => {
  const sameDatabase = { ...env, SUPABASE_URL: databaseUrl };
  let calls = 0;
  const transport = (async () => { calls++; throw new Error(token); }) as typeof fetch;
  const response = await handleMiniAppSession(request(raw()), sameDatabase, transport);
  const body = await response.text();
  assert.equal(response.status, 500);
  assert.equal(calls, 0);
  assert.equal(body.includes(token), false);
  assert.equal(body.includes(databaseKey), false);
});

test('rejects invalid user id and future auth date', () => {
  assert.equal(verifyInitData(raw(JSON.stringify({ id: -1 })), token), null);
  assert.equal(verifyInitData(raw(undefined, Math.floor(Date.now() / 1000) + 60), token), null);
});

test('accepts initData at 599 and 600 seconds and rejects 601 seconds and future dates', () => {
  const nowSeconds = 1_800_000_000;
  const nowMilliseconds = nowSeconds * 1000;
  const user = { id: 42, languageCode: 'ru' };
  assert.deepEqual(verifyInitData(raw(undefined, nowSeconds - 599), token, nowMilliseconds), user);
  assert.deepEqual(verifyInitData(raw(undefined, nowSeconds - 600), token, nowMilliseconds), user);
  assert.equal(verifyInitData(raw(undefined, nowSeconds - 601), token, nowMilliseconds), null);
  assert.equal(verifyInitData(raw(undefined, nowSeconds + 1), token, nowMilliseconds), null);
});

test('incorrect signature is rejected before any database request', async () => {
  let calls = 0;
  const transport = (async () => { calls++; return Response.json([]); }) as typeof fetch;
  const params = new URLSearchParams(raw());
  params.set('hash', '0'.repeat(64));
  const response = await handleMiniAppSession(request(params.toString()), env, transport);
  assert.equal(response.status, 401);
  assert.equal(calls, 0);
});
