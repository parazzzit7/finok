import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAiPreferences } from '../src/server/telegram/ai/preferencesApi';
import { aiRepository } from '../src/server/telegram/ai/repository';
const env = { TELEGRAM_INGEST_SUPABASE_URL: 'https://telegram.test', TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service-key', TELEGRAM_MINI_APP_URL: 'https://lavi.test' };
const cookie = 'lavi_tg_session=' + 'x'.repeat(43);
function setup() {
  const calls: { name: string; input: any }[] = [];
  let enabled = false, version = '0';
  const transport = (async (url, init) => {
    assert.equal(new URL(String(url)).origin, 'https://telegram.test');
    const name = String(url).split('/').pop()!, input = JSON.parse(init!.body as string); calls.push({ name, input });
    if (name === 'telegram_web_session_get') return Response.json({ id: 'session', telegram_user_id: '42', expires_at: new Date(Date.now() + 60000).toISOString(), revoked_at: null, first_name: 'DO_NOT_SEND', username: 'DO_NOT_SEND', linked: false });
    assert.equal(input.p_user, '42');
    if (input.p_enabled !== undefined) {
      if (input.p_version !== version) return Response.json({ code: '40001', message: 'raw SQL synthetic-service-key' }, { status: 400 });
      enabled = input.p_enabled; version = String(Number(version) + 1);
    }
    return Response.json({ ai_parser_enabled: enabled, ai_consent_version: enabled ? 'lavi-ai-1' : null, version });
  }) as typeof fetch;
  const request = (body?: unknown, options: { origin?: string; type?: string; authenticated?: boolean; method?: string } = {}) => new Request('https://lavi.test/api/telegram/mini-app/preferences', {
    method: options.method ?? (body ? 'PATCH' : 'GET'), headers: { ...(options.authenticated === false ? {} : { cookie }), origin: options.origin ?? 'https://lavi.test', 'content-type': options.type ?? 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {})
  });
  return { calls, run: (body?: unknown, options?: Parameters<typeof request>[1]) => handleAiPreferences(request(body, options), env, transport), transport };
}
test('preferences default off, explicit consent on and off; owner from session only, no-store/no secrets', async () => {
  const s = setup(); let r = await s.run(); assert.equal(r.status, 200); assert.equal((await r.json()).preferences.ai_parser_enabled, false); assert.equal(r.headers.get('cache-control'), 'no-store');
  r = await s.run({ enabled: true, version: '0', consent_version: 'lavi-ai-1' }); assert.equal(r.status, 200); assert.equal((await r.json()).preferences.ai_parser_enabled, true);
  r = await s.run({ enabled: false, version: '1', consent_version: null }); assert.equal(r.status, 200); const body = await r.text();
  assert.equal(JSON.parse(body).preferences.ai_parser_enabled, false);
  for (const value of ['telegram_user_id', 'synthetic-service-key', 'DO_NOT_SEND', 'session']) assert.ok(!body.includes(value));
});
test('stale version returns safe conflict, missing/old consent and owner fields rejected', async () => {
  const s = setup(); await s.run({ enabled: true, version: '0', consent_version: 'lavi-ai-1' });
  const r = await s.run({ enabled: false, version: '0' }); assert.equal(r.status, 409); assert.deepEqual(await r.json(), { ok: false, error: 'conflict' });
  for (const body of [{ enabled: true, version: '1' }, { enabled: true, version: '1', consent_version: 'old' }, { enabled: false, version: '1', telegram_user_id: '99' }, { enabled: false, version: '1', p_user: '99' }, { enabled: true, version: '1', owner_id: '99' }]) assert.equal((await s.run(body)).status, 400);
  assert.ok(!s.calls.some(c => c.input.p_user === '99'));
});
test('settings enforce session, Origin, content-type, body limit and safe storage errors', async () => {
  const s = setup(); const body = { enabled: true, version: '0', consent_version: 'lavi-ai-1' };
  assert.equal((await s.run(undefined, { authenticated: false })).status, 401);
  assert.equal((await s.run(body, { origin: 'https://evil.test' })).status, 403);
  assert.equal((await s.run(body, { type: 'text/plain' })).status, 415);
  assert.equal((await s.run({ ...body, extra: 'x'.repeat(2049) })).status, 413);
  const response = await handleAiPreferences(new Request('https://lavi.test/preferences', { headers: { cookie } }), env, (async () => { throw new Error('secret SQL'); }) as typeof fetch);
  assert.deepEqual(await response.json(), { ok: false, error: 'internal_error' });
});
test('usage repository transmits only bounded counters and message digest to isolated ingestion RPC', async () => {
  const inputs: unknown[] = [];
  const r = aiRepository('42', env, (async (url, init) => {
    assert.equal(new URL(String(url)).origin, 'https://telegram.test'); inputs.push(JSON.parse(init!.body as string));
    return String(url).endsWith('reserve') ? Response.json({ status: 'allowed', id: 'synthetic-reservation' }) : new Response('null');
  }) as typeof fetch);
  await r.reserve('a'.repeat(64), 'gpt-6-luna'); await r.finish('synthetic-reservation', 'timeout', 0, 0);
  assert.deepEqual(inputs, [{ p_message_key: 'a'.repeat(64), p_model: 'gpt-6-luna', p_user: '42' }, { p_id: 'synthetic-reservation', p_outcome: 'timeout', p_input: 0, p_output: 0, p_user: '42' }]);
});
