import test from 'node:test';
import assert from 'node:assert/strict';
import { handleWebhook, deliverOutbox } from '../src/server/telegram/webhook';
import { telegramAdapter, type SendMessage } from '../src/server/telegram/adapter';
import { telegramConfig, type TelegramConfig } from '../src/server/telegram/config';
import { telegramHealth } from '../src/server/telegram/health';
import type { IngestItem, IngestionStore } from '../src/server/telegram/store';
const config: TelegramConfig = { token: 'test-token', secret: 'a'.repeat(32), username: 'FinokTestBot', miniAppUrl: 'https://example.test', databaseUrl: 'https://ingest.test', databaseKey: 'test-key' };
class FakeStore implements IngestionStore {
    users = new Set<number>();
    updates = new Map<number, IngestItem>();
    outbox = new Map<string, {
        payload: SendMessage;
        status: string;
    }>();
    seen = 0;
    async ingest(item: IngestItem) {
        if (this.updates.has(item.updateId))
            return null;
        this.updates.set(item.updateId, item);
        if (!item.payload)
            return null;
        this.users.add(item.userId!);
        this.seen++;
        const id = String(item.updateId);
        this.outbox.set(id, { payload: item.payload, status: 'pending' });
        return id;
    }
    async claim(id: string) { const item = this.outbox.get(id); if (!item || item.status !== 'pending')
        return null; item.status = 'sending'; return item.payload; }
    async finish(id: string, error: string | null) { this.outbox.get(id)!.status = error ? 'failed' : 'sent'; }
    async health() { return true; }
}
function update(id = 1, text = '/start') { return { update_id: id, message: { from: { id: 9, is_bot: false, language_code: 'ru' }, chat: { id: 9, type: 'private' }, text } }; }
function request(body: unknown, secret: string | null = config.secret, type = 'application/json') {
    return new Request('https://example.test/api/telegram/webhook', { method: 'POST', headers: { 'content-type': type, ...(secret === null ? {} : { 'x-telegram-bot-api-secret-token': secret }) }, body: JSON.stringify(body) });
}
function setup() { const store = new FakeStore(); const messages: SendMessage[] = []; const adapter = { async sendMessage(value: SendMessage) { messages.push(value); } }; return { store, messages, adapter, run: (r: Request) => handleWebhook(r, config, store, adapter) }; }
test('missing and wrong secret rejected before storage', async () => { const s = setup(); for (const secret of [null, 'wrong'])
    assert.equal((await s.run(request(update(), secret))).status, 401); assert.equal(s.store.updates.size, 0); });
test('start accepted, user and welcome keyboard created', async () => { const s = setup(); assert.equal((await s.run(request(update()))).status, 200); assert.equal(s.store.users.size, 1); assert.equal(s.messages.length, 1); assert.match(s.messages[0].text, /Привет! Я Lavi/ ); assert.deepEqual(s.messages[0].reply_markup?.inline_keyboard?.[0][0], { text: "Открыть Lavi", web_app: { url: `${config.miniAppUrl}/telegram` } }); assert.equal(s.messages[0].reply_markup?.inline_keyboard?.[1][0].callback_data, "finok_help"); });
test('distinct start updates reuse user and update last seen', async () => { const s = setup(); await s.run(request(update())); await s.run(request(update(2, '/start abc_-123'))); assert.equal(s.store.users.size, 1); assert.equal(s.store.seen, 2); assert.equal(s.messages.length, 2); });
test('concurrent duplicate update creates one outbox and message', async () => { const s = setup(); const responses = await Promise.all([s.run(request(update())), s.run(request(update()))]); assert.deepEqual(responses.map(r => r.status), [200, 200]); assert.equal(s.store.outbox.size, 1); assert.equal(s.messages.length, 1); });
test('malformed JSON and update rejected safely', async () => { const s = setup(); for (const body of [{}, { update_id: -1 }, { update_id: 0.5 }, []])
    assert.equal((await s.run(request(body))).status, 400); const r = request(update()); const bad = new Request(r.url, { method: 'POST', headers: r.headers, body: '{' }); assert.equal((await s.run(bad)).status, 400); });
test('unknown update is durably ignored without side effects', async () => { const s = setup(); assert.equal((await s.run(request({ update_id: 1, poll: {} }))).status, 200); assert.equal(s.store.updates.size, 1); assert.equal(s.messages.length, 0); });
test('long and invalid start payload rejected', async () => { const s = setup(); for (const payload of ['a'.repeat(65), 'bad payload', '😃'])
    assert.equal((await s.run(request(update(1, '/start ' + payload)))).status, 400); assert.equal(s.store.updates.size, 0); });
test('send failure retained and duplicate does not resend; explicit retry uses claim', async () => { const s = setup(); const adapter = { async sendMessage() { throw new Error('private'); } }; assert.equal((await handleWebhook(request(update()), config, s.store, adapter)).status, 200); assert.equal(s.store.outbox.get('1')?.status, 'failed'); await s.run(request(update())); assert.equal(s.messages.length, 0); s.store.outbox.get('1')!.status = 'pending'; await Promise.all([deliverOutbox('1', s.store, s.adapter), deliverOutbox('1', s.store, s.adapter)]); assert.equal(s.messages.length, 1); assert.equal(s.store.outbox.get('1')?.status, 'sent'); });
test('wrong media type and oversized body rejected', async () => { const s = setup(); assert.equal((await s.run(request(update(), config.secret, 'text/plain'))).status, 415); assert.equal((await s.run(request({ text: 'x'.repeat(65536) }))).status, 413); assert.equal(s.store.updates.size, 0); });
test('storage failure returns retryable response without sending', async () => { const s = setup(); s.store.ingest = async () => { throw new Error('private storage'); }; assert.equal((await s.run(request(update()))).status, 503); assert.equal(s.messages.length, 0); });
test('adapter redacts token in HTTP, API and transport errors', async () => { for (const transport of [async () => { throw new Error(config.token); }, async () => new Response(JSON.stringify({ ok: false, description: config.token }), { status: 400 }), async () => new Response('{')]) {
    await assert.rejects(telegramAdapter(config.token, transport as typeof fetch).sendMessage({ chat_id: 9, text: 'hello' }), { message: 'TELEGRAM_SEND_FAILED' });
} });
test('health exposes only safe configuration presence and version', async () => { const env = { TELEGRAM_BOT_TOKEN: config.token, TELEGRAM_WEBHOOK_SECRET: config.secret, TELEGRAM_BOT_USERNAME: config.username, TELEGRAM_MINI_APP_URL: config.miniAppUrl, TELEGRAM_INGEST_SUPABASE_URL: config.databaseUrl, TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY: config.databaseKey }; const response = await telegramHealth(env, async () => true); const body = await response.text(); for (const secret of [config.token, config.secret, config.databaseUrl, config.databaseKey])
    assert.equal(body.includes(secret), false); assert.equal(JSON.parse(body).status, 'ok'); assert.equal((await (await telegramHealth({})).json()).status, 'not_ready'); });
test('configuration rejects financial database reuse and missing secrets', () => { assert.throws(() => telegramConfig({}), /MISSING/); const env = { TELEGRAM_BOT_TOKEN: config.token, TELEGRAM_WEBHOOK_SECRET: config.secret, TELEGRAM_BOT_USERNAME: config.username, TELEGRAM_MINI_APP_URL: config.miniAppUrl, TELEGRAM_INGEST_SUPABASE_URL: config.databaseUrl, TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY: config.databaseKey, SUPABASE_URL: config.databaseUrl }; assert.throws(() => telegramConfig(env), /MUST_BE_SEPARATE/); });

test('storage adapter uses only ingestion RPC and server credentials', async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const { ingestionStore } = await import('../src/server/telegram/store');
    const transport = (async (input: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : {} });
        return new Response(JSON.stringify('outbox-1'));
    }) as typeof fetch;
    const store = ingestionStore(config, transport);
    assert.equal(await store.ingest({ updateId: 7, userId: 9, chatId: 9, language: 'ru', type: 'start', payload: { chat_id: 9, text: 'hello' } }), 'outbox-1');
    assert.equal(calls[0].url, config.databaseUrl + '/rest/v1/rpc/telegram_ingest');
    assert.equal(calls[0].body.p_update_id, 7);
    assert.equal('raw_payload' in calls[0].body, false);
});

test('storage errors and health failure reveal no provider details', async () => {
    const { ingestionStore } = await import('../src/server/telegram/store');
    const store = ingestionStore(config, (async () => { throw new Error(config.databaseKey); }) as typeof fetch);
    await assert.rejects(store.claim('id'), { message: 'TELEGRAM_STORAGE_UNAVAILABLE' });
    assert.equal(await store.health(), false);
});

const ingestionEnv = {
    TELEGRAM_INGEST_SUPABASE_URL: config.databaseUrl,
    TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY: config.databaseKey
};
const telegramEnv = {
    TELEGRAM_BOT_TOKEN: config.token,
    TELEGRAM_WEBHOOK_SECRET: config.secret,
    TELEGRAM_BOT_USERNAME: config.username,
    TELEGRAM_MINI_APP_URL: config.miniAppUrl
};

test('health without configuration skips database probe', async () => {
    let calls = 0;
    const response = await telegramHealth({}, async () => { calls++; return true; });
    const body = await response.json();
    assert.equal(calls, 0);
    assert.equal(body.ingestionConfigured, false);
    assert.equal(body.telegramConfigured, false);
    assert.equal(body.connection, 'not_configured');
    assert.equal(body.status, 'not_ready');
});

test('health probes configured database without Telegram and remains not ready', async () => {
    let calls = 0;
    const response = await telegramHealth(ingestionEnv, async () => { calls++; return true; });
    const body = await response.json();
    assert.equal(calls, 1);
    assert.equal(body.ingestionConfigured, true);
    assert.equal(body.telegramConfigured, false);
    assert.equal(body.connection, 'ok');
    assert.equal(body.status, 'not_ready');
    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes(config.databaseUrl), false);
    assert.equal(serialized.includes(config.databaseKey), false);
});

test('health reports unavailable for failed or throwing database probe without Telegram', async () => {
    for (const failsByThrowing of [false, true]) {
        let calls = 0;
        const response = await telegramHealth(ingestionEnv, async () => {
            calls++;
            if (failsByThrowing) throw new Error(config.databaseKey);
            return false;
        });
        const body = await response.json();
        assert.equal(calls, 1);
        assert.equal(body.ingestionConfigured, true);
        assert.equal(body.telegramConfigured, false);
        assert.equal(body.connection, 'unavailable');
        assert.equal(body.status, 'not_ready');
        assert.equal(JSON.stringify(body).includes(config.databaseKey), false);
    }
});

test('health with only Telegram configured skips database probe', async () => {
    let calls = 0;
    const response = await telegramHealth(telegramEnv, async () => { calls++; return true; });
    const body = await response.json();
    assert.equal(calls, 0);
    assert.equal(body.telegramConfigured, true);
    assert.equal(body.ingestionConfigured, false);
    assert.equal(body.connection, 'not_configured');
    assert.equal(body.status, 'not_ready');
});

test('health is ready when both configurations and database probe succeed', async () => {
    let calls = 0;
    const response = await telegramHealth({ ...ingestionEnv, ...telegramEnv }, async () => { calls++; return true; });
    const body = await response.json();
    assert.equal(calls, 1);
    assert.equal(body.ingestionConfigured, true);
    assert.equal(body.telegramConfigured, true);
    assert.equal(body.connection, 'ok');
    assert.equal(body.status, 'ok');
});

test('health rejects reused financial database before probing without Telegram', async () => {
    let calls = 0;
    const response = await telegramHealth({ ...ingestionEnv, SUPABASE_URL: config.databaseUrl }, async () => { calls++; return true; });
    const body = await response.json();
    assert.equal(calls, 0);
    assert.equal(body.connection, 'unavailable');
    assert.equal(body.status, 'not_ready');
});

test('invalid Telegram configuration does not block database probe or report service ready', async () => {
    let calls = 0;
    const response = await telegramHealth({ ...ingestionEnv, ...telegramEnv, TELEGRAM_WEBHOOK_SECRET: 'invalid' }, async () => { calls++; return true; });
    const body = await response.json();
    assert.equal(calls, 1);
    assert.equal(body.connection, 'ok');
    assert.equal(body.status, 'not_ready');
});
