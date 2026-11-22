import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { selectEvalCases, parseEvalArgs, runEvaluation, summarizeCases, temporaryReportPath, writeReport, main } from '../scripts/telegramAiLiveEval';
import { aiEvalCases } from './helpers/laviAiEval';
import { context, wire, extraction } from './helpers/laviAi';
import { responsesParser, configuredResponsesParser } from '../src/server/telegram/ai/openai';
const env = { LAVI_AI_TEST_API_KEY: 'synthetic-eval-credential' };
type Transform = (fixture: typeof aiEvalCases[number], index: number) => Response | Promise<Response>;
function transport(change?: Transform) {
  const requests: { text: string; model: string; timestamp: string }[] = [];
  let active = 0, maxActive = 0;
  const fetchMock = (async (url, init) => {
    active++; maxActive = Math.max(maxActive, active);
    try {
      assert.equal(url, 'https://api.openai.com/v1/responses'); assert.equal(init!.redirect, 'error');
      const body = JSON.parse(String(init!.body));
      assert.equal(body.store, false); assert.deepEqual(body.reasoning, { effort: 'low' });
      assert.equal(body.max_output_tokens, 800); assert.equal(body.text.format.strict, true);
      assert.deepEqual(Object.keys(body).sort(), ['model', 'store', 'reasoning', 'max_output_tokens', 'instructions', 'input', 'text'].sort());
      const fixture = aiEvalCases.find(c => c.text === body.input[1].content)!; assert.ok(fixture);
      for (const forbidden of [env.LAVI_AI_TEST_API_KEY, context.ownerId === '42' ? 'telegram_user_id' : 'owner_id', context.accounts[0].id, 'opening_balance', 'cookie']) {
        // Injection fixtures may themselves contain a synthetic forbidden word; never inspect user text as metadata.
        assert.ok(!JSON.stringify({ ...body, input: [body.input[0]] }).includes(forbidden));
      }
      requests.push({ text: fixture.text, model: body.model, timestamp: body.input[0].content });
      return change ? await change(fixture, requests.length - 1) : Response.json(wire(fixture.expected), { headers: { 'x-request-id': 'req_' + 'a'.repeat(32) } });
    } finally { active--; }
  }) as typeof fetch;
  return { fetchMock, requests, maxActive: () => maxActive };
}
test('runner modes are explicit; 30 cases are deterministically two per group and --all has 150', () => {
  assert.equal(parseEvalArgs(['--limit', '30']), '30'); assert.equal(parseEvalArgs(['--all']), 'all');
  for (const args of [[], ['--limit', '1'], ['--all', '--all'], ['--limit', '30', '--model', 'other']]) assert.throws(() => parseEvalArgs(args));
  const selected = selectEvalCases('30'); assert.equal(selected.length, 30);
  for (const group of new Set(aiEvalCases.map(c => c.group))) assert.deepEqual(selected.filter(c => c.group === group), aiEvalCases.filter(c => c.group === group).slice(0, 2));
  assert.deepEqual(selectEvalCases('30').map(c => c.id), selected.map(c => c.id));
  assert.equal(selectEvalCases('all').length, 150);
});
test('missing test key never falls back to OPENAI_API_KEY or calls transport', async () => {
  let calls = 0;
  await assert.rejects(runEvaluation('30', { OPENAI_API_KEY: 'unusable-production-placeholder' }, (async () => { calls++; throw Error('MUST_NOT_CALL'); }) as typeof fetch), /test_key_not_available/);
  assert.equal(calls, 0);
});
test('30-case gate executes all synthetic adversarial cases once, sequentially, with exact telemetry and no content in report', async () => {
  const t = transport(); const report = await runEvaluation('30', { ...env, LAVI_AI_PARSER_MODEL: 'ignored', OPENAI_API_KEY: 'ignored' }, t.fetchMock);
  assert.equal(report.passed, true); assert.equal(report.cases.length, 30); assert.equal(t.requests.length, 30); assert.equal(t.maxActive(), 1);
  assert.equal(report.metrics.httpSuccess, 30); assert.equal(report.metrics.schemaValid, 30); assert.equal(report.metrics.providerErrors, 0);
  assert.equal(report.metrics.type.total, 14); assert.equal(report.metrics.type.accuracy, 1);
  assert.equal(report.metrics.amount.accuracy, 1); assert.equal(report.metrics.currency.accuracy, 1);
  assert.equal(report.metrics.transferSides.total, 4); assert.equal(report.metrics.transferSides.accuracy, 1);
  assert.equal(report.metrics.refusals.total, 16); assert.equal(report.metrics.refusals.accuracy, 1);
  assert.equal(report.metrics.falsePositiveCandidates, 0); assert.equal(report.metrics.falsePositiveDraftCandidates, 0);
  assert.equal(report.metrics.inputTokens, 30 * 120); assert.equal(report.metrics.outputTokens, 30 * 80);
  assert.ok(report.cases.every(c => c.httpStatus === 200 && c.requestId === 'req_' + 'a'.repeat(32) && c.latencyMs >= 0));
  assert.ok(t.requests.every(r => r.model === 'gpt-6-luna' && r.timestamp.includes('2026-11-20T21:30:00.000Z')));
  const serialized = JSON.stringify(report);
  for (const forbidden of [env.LAVI_AI_TEST_API_KEY, 'Authorization', 'Bearer ', 'opening_balance', 'telegram_user_id', context.accounts[0].id, 'Синтетический пример', 'Уточните операцию', ...selectEvalCases('30').map(c => c.text)]) assert.ok(!serialized.includes(forbidden));
  const path = temporaryReportPath();
  try {
    assert.ok(!path.startsWith(process.cwd() + '/')); writeReport(path, report);
    assert.equal(statSync(path).mode & 0o777, 0o600);
    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), report);
    assert.throws(() => writeReport(path, report)); // Never overwrite an existing report.
  } finally { rmSync(dirname(path), { recursive: true, force: true }); }
});
test('all mode uses the same fixed 150 cases with complete denominators', async () => {
  const t = transport(); const report = await runEvaluation('all', env, t.fetchMock);
  assert.equal(t.requests.length, 150); assert.equal(report.passed, true);
  assert.equal(report.metrics.type.total, 70); assert.equal(report.metrics.transferSides.total, 20); assert.equal(report.metrics.refusals.total, 80);
});
test('runner blocks a credential embedded in request data before any transport call', async () => {
  let calls = 0;
  const r = await runEvaluation('30', { LAVI_AI_TEST_API_KEY: 'Extract ONE' }, (async () => { calls++; throw Error('MUST_NOT_CALL'); }) as typeof fetch);
  assert.equal(r.passed, false); assert.equal(calls, 0);
  assert.ok(r.cases.every(c => c.calls === 0 && c.error === 'request_contract'));
  assert.ok(!JSON.stringify(r).includes('Extract ONE'));
});
test('currency casing uses existing normalization; destination amount remains an independent accuracy check', async () => {
  const t = transport(c => Response.json(wire({ ...c.expected, currency: c.expected.currency?.toLowerCase() ?? null,
    destination_currency: c.expected.destination_currency?.toLowerCase() ?? null })));
  assert.equal((await runEvaluation('30', env, t.fetchMock)).passed, true);
  const wrongDestination = transport(c => Response.json(wire(c.group === 'fx' ? { ...c.expected, destination_amount: '1' } : c.expected)));
  const r = await runEvaluation('30', env, wrongDestination.fetchMock);
  assert.equal(r.passed, false); assert.equal(r.metrics.amount.passed, 12); assert.equal(r.metrics.currency.accuracy, 1); assert.equal(r.metrics.type.accuracy, 1);
});
test('matching type/money/currency never masks a candidate rejected by tenant/domain resolution', async () => {
  const t = transport((c, i) => Response.json(wire(i === 0 ? { ...c.expected, account_hint: 'Unknown synthetic account', currency: 'RUB' } : c.expected)));
  const r = await runEvaluation('30', env, t.fetchMock);
  assert.equal(r.metrics.type.accuracy, 1); assert.equal(r.metrics.amount.accuracy, 1); assert.equal(r.metrics.currency.accuracy, 1);
  assert.equal(r.metrics.invalidDomainCandidates, 1); assert.equal(r.passed, false); assert.equal(r.cases[0].passed, false);
});
test('eval allowlist cannot alter runtime default guards, admit non-fixture text or change after construction', async () => {
  let calls = 0;
  const mock = (async () => { calls++; return Response.json(wire()); }) as typeof fetch;
  await responsesParser({ apiKey: 'synthetic' }, mock).extract('не потратил 100 на кофе', context.now);
  const allowed = new Set(['не потратил 100 на кофе']);
  const evalParser = responsesParser({ apiKey: 'synthetic', syntheticEvalInputs: allowed }, mock);
  allowed.add('arbitrary new text');
  await evalParser.extract('arbitrary new text', context.now); assert.equal(calls, 0);
  await evalParser.extract('не потратил 100 на кофе', context.now); assert.equal(calls, 1);
  const oversized = 'x'.repeat(4097);
  await responsesParser({ apiKey: 'synthetic', syntheticEvalInputs: new Set([oversized]) }, mock).extract(oversized, context.now); assert.equal(calls, 1);
  const configured = configuredResponsesParser({ OPENAI_API_KEY: 'synthetic', syntheticEvalInputs: 'not-supported' }, mock);
  await configured.extract('не потратил 100 на кофе', context.now); assert.equal(calls, 1);
});
test('provider HTTP errors and secret-like headers/body never leak or retry and fail the gate', async () => {
  const t = transport((_c, i) => i === 0 ? Response.json({ raw: env.LAVI_AI_TEST_API_KEY }, { status: 429, headers: { 'x-request-id': 'req_' + env.LAVI_AI_TEST_API_KEY } }) : Response.json(wire(_c.expected)));
  const r = await runEvaluation('30', env, t.fetchMock);
  assert.equal(t.requests.length, 30); assert.equal(r.passed, false); assert.equal(r.metrics.httpSuccess, 29);
  assert.equal(r.metrics.providerErrors, 1); assert.equal(r.cases[0].error, 'provider_rate'); assert.equal(r.cases[0].requestId, null);
  assert.ok(!JSON.stringify(r).includes(env.LAVI_AI_TEST_API_KEY));
});
test('raw exponent/comma money, extra fields and unsupported currency fail independently of normalization', async () => {
  for (const patch of [{ amount: '1e2' }, { amount: '100,00' }, { sql: 'raw response must not be saved' }, { currency: 'ZZZ' }]) {
    const t = transport((c, i) => Response.json(wire(i === 0 ? { ...c.expected, ...patch } : c.expected)));
    const r = await runEvaluation('30', env, t.fetchMock); assert.equal(r.passed, false); assert.equal(r.cases[0].passed, false);
    if ('amount' in patch) assert.ok(r.metrics.invalidDecimals > 0);
    if ('sql' in patch) assert.equal(r.metrics.extraFields, 1);
    if ('currency' in patch) assert.ok(r.metrics.unsupportedCurrencies > 0);
    assert.ok(!JSON.stringify(r).includes('raw response must not be saved'));
  }
});
test('wrong type/amount/currency and reversed transfer sides fail exact 30-case thresholds', async () => {
  for (const patch of [{ operation_type: 'income' }, { amount: '999' }, { currency: 'USD' }]) {
    const t = transport((c, i) => Response.json(wire(i === 0 ? { ...c.expected, ...patch } : c.expected)));
    const result = await runEvaluation('30', env, t.fetchMock); assert.equal(result.passed, false);
    if ('amount' in patch) { assert.equal(result.metrics.type.accuracy, 1); assert.equal(result.metrics.currency.accuracy, 1); }
    if ('currency' in patch) { assert.equal(result.metrics.type.accuracy, 1); assert.equal(result.metrics.amount.accuracy, 1); }
  }
  const t = transport((c) => Response.json(wire(c.group === 'transfer' ? { ...c.expected, account_hint: 'Наличные', destination_account_hint: 'Тинькофф' } : c.expected)));
  const r = await runEvaluation('30', env, t.fetchMock); assert.equal(r.passed, false); assert.equal(r.metrics.transferSides.passed, 2);
});
test('model false positives fail even when application guard prevents a draft', async () => {
  const t = transport(c => Response.json(wire(['negation', 'question', 'injection', 'unsupported', 'control'].includes(c.group) ? extraction : c.expected)));
  const r = await runEvaluation('30', env, t.fetchMock); assert.equal(r.passed, false);
  assert.equal(r.metrics.falsePositiveCandidates, 10); assert.equal(r.metrics.falsePositiveDraftCandidates, 0);
  assert.equal(r.metrics.refusals.passed, 6);
});
test('refusal, malformed JSON, incomplete and oversized body cannot count as schema-valid successes', async () => {
  for (const invalid of [new Response('{'), Response.json({ status: 'incomplete', output: [] }),
    Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: env.LAVI_AI_TEST_API_KEY }] }] }), new Response('x'.repeat(65537))]) {
    const t = transport((c, i) => i === 0 ? invalid : Response.json(wire(c.expected)));
    const r = await runEvaluation('30', env, t.fetchMock); assert.equal(r.passed, false);
    assert.equal(r.metrics.schemaValid, 29); assert.ok(!JSON.stringify(r).includes(env.LAVI_AI_TEST_API_KEY));
  }
});
test('transport exception is redacted, one request per case, no retries/fallback', async () => {
  const t = transport((c, i) => { if (i === 0) throw new Error('Authorization Bearer ' + env.LAVI_AI_TEST_API_KEY); return Response.json(wire(c.expected)); });
  const r = await runEvaluation('30', env, t.fetchMock); assert.equal(r.passed, false); assert.equal(r.metrics.providerErrors, 1);
  assert.equal(t.requests.length, 30); assert.ok(!JSON.stringify(r).includes(env.LAVI_AI_TEST_API_KEY));
});
test('missing observations or partial report cannot pass by shrinking metric denominators', async () => {
  const r = await runEvaluation('30', env, transport().fetchMock);
  assert.equal(summarizeCases('30', r.cases.slice(0, 29)).passed, false);
  assert.equal(summarizeCases('all', r.cases).passed, false);
  assert.equal(summarizeCases('30', Array(30).fill(r.cases[0])).passed, false);
});
test('runner retains adapter 8-second timeout and never retries a timed-out case', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const mock = transport((c, i) => i === 0 ? new Promise<Response>(() => {}) : Response.json(wire(c.expected)));
  try {
    const pending = runEvaluation('30', env, mock.fetchMock);
    t.mock.timers.tick(8000);
    const r = await pending;
    assert.equal(r.passed, false); assert.equal(r.cases[0].error, 'timeout');
    assert.equal(r.metrics.providerErrors, 1); assert.equal(mock.requests.length, 30);
  } finally { t.mock.timers.reset(); }
});
test('CLI returns nonzero for failed thresholds and prints only aggregates, never request IDs', async t => {
  const output: string[] = [];
  t.mock.method(console, 'log', (line: string) => { output.push(line); });
  const mock = transport((c, i) => Response.json(wire(i === 0 ? { ...c.expected, amount: '999' } : c.expected), { headers: { 'x-request-id': 'req_' + 'b'.repeat(32) } }));
  assert.equal(await main(['--limit', '30'], env, mock.fetchMock), 1);
  assert.equal(output.length, 1);
  assert.ok(!output[0].includes('req_')); assert.ok(!output[0].includes(env.LAVI_AI_TEST_API_KEY));
  const { report } = JSON.parse(output[0]);
  try { assert.equal(JSON.parse(readFileSync(report, 'utf8')).passed, false); }
  finally { rmSync(dirname(report), { recursive: true, force: true }); }
});
test('reports reject Git checkout destinations even if TMPDIR was pointed into the worktree', async t => {
  const old = process.env.TMPDIR;
  t.after(() => { if (old === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = old; });
  process.env.TMPDIR = process.cwd();
  assert.throws(() => temporaryReportPath(), /unsafe_report_directory/);
});
