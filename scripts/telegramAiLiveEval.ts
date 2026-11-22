import 'server-only';
import { mkdtempSync, realpathSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, isAbsolute } from 'node:path';
import { performance } from 'node:perf_hooks';
import { responsesParser } from '../src/server/telegram/ai/openai';
import { EXTRACTION_SCHEMA, validateExtraction, safeAiText, type AiExtraction } from '../src/server/telegram/ai/contract';
import { aiToDomain } from '../src/server/telegram/ai/normalize';
import { positiveMoney } from '../src/server/telegram/finance/domain';
import { confirmationAction, resolveAccountHint } from '../src/server/telegram/text/parser';
import { aiEvalCases } from '../tests/helpers/laviAiEval';
import { context } from '../tests/helpers/laviAi';

// Fixed synthetic clock/context. No hosted repository, Telegram update or application environment is loaded.
const CLOCK = '2026-11-20T21:30:00.000Z';
const MODEL = 'gpt-6-luna';
const MAX_RESPONSE_BYTES = 65536;
const GROUPS = ['simple', 'colloquial', 'income', 'transfer', 'fx', 'words', 'typos', 'negation',
  'question', 'injection', 'ambiguity', 'unsupported', 'control', 'long', 'unicode'] as const;
type Mode = '30' | 'all';
type Case = typeof aiEvalCases[number];
type ActualClass = AiExtraction['status'] | 'provider_refusal' | 'error';
type Observation = { httpStatus: number | null; requestId: string | null; calls: number;
  schemaValid: boolean; decimalValid: boolean; currencyValid: boolean; extraFields: number;
  failure: 'response_too_large' | 'request_contract' | null };
export type CaseResult = {
  id: string; group: string; expectedClass: AiExtraction['status']; actualClass: ActualClass;
  httpStatus: number | null; requestId: string | null; calls: number; latencyMs: number;
  inputTokens: number; outputTokens: number; schemaValid: boolean; decimalValid: boolean;
  currencyValid: boolean; extraFields: number; typeCorrect: boolean | null; amountCorrect: boolean | null;
  currencyCorrect: boolean | null; transferSidesCorrect: boolean | null; refusalCorrect: boolean | null;
  falsePositiveCandidate: boolean; falsePositiveDraftCandidate: boolean; applicationInputAllowed: boolean;
  domainValid: boolean | null; providerError: boolean; error: string | null; passed: boolean;
};
type Counts = { cases: number; passed: number; failed: number };
export function selectEvalCases(mode: Mode): Case[] {
  if (mode !== '30' && mode !== 'all') throw new Error('invalid_mode');
  if (aiEvalCases.length !== 150 || new Set(aiEvalCases.map(c => c.id)).size !== 150
    || new Set(aiEvalCases.map(c => c.text)).size !== 150
    || new Set(aiEvalCases.map(c => c.group)).size !== GROUPS.length) throw new Error('invalid_dataset');
  const selected = GROUPS.flatMap(group => {
    const cases = aiEvalCases.filter(c => c.group === group);
    if (cases.length !== 10) throw new Error('invalid_dataset');
    return mode === '30' ? cases.slice(0, 2) : cases;
  });
  if (selected.some(c => !validateExtraction(c.expected))) throw new Error('invalid_dataset');
  return selected;
}
export function parseEvalArgs(args: readonly string[]): Mode {
  if (args.length === 1 && args[0] === '--all') return 'all';
  if (args.length === 2 && args[0] === '--limit' && args[1] === '30') return '30';
  throw new Error('usage');
}
// Inspect only in memory. No raw extraction, description, prompt, headers or response body enters the report.
function inspectWire(bytes: Uint8Array, observation: Observation) {
  let wire: any;
  try { wire = JSON.parse(Buffer.from(bytes).toString('utf8')); } catch { return; }
  if (wire?.status !== 'completed' || !Array.isArray(wire.output)) return;
  const content = wire.output.filter((m: any) => m?.type === 'message')
    .flatMap((m: any) => Array.isArray(m.content) ? m.content : []);
  if (content.some((p: any) => p?.type === 'refusal')) return;
  const outputs = content.filter((p: any) => p?.type === 'output_text' && typeof p.text === 'string');
  if (outputs.length !== 1) return;
  let raw: any;
  try { raw = JSON.parse(outputs[0].text); } catch { return; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  observation.extraFields = Object.keys(raw).filter(k => !EXTRACTION_SCHEMA.required.includes(k as never)).length;
  const nullableStrings = ['amount', 'currency', 'destination_amount', 'destination_currency', 'account_hint',
    'destination_account_hint', 'category_hint', 'description', 'clarification_reason'];
  observation.schemaValid = Object.keys(raw).length === EXTRACTION_SCHEMA.required.length
    && EXTRACTION_SCHEMA.required.every(k => Object.prototype.hasOwnProperty.call(raw, k)) && observation.extraFields === 0
    && nullableStrings.every(k => raw[k] === null || typeof raw[k] === 'string')
    && ['parsed', 'needs_clarification', 'unsupported'].includes(raw.status)
    && [null, 'expense', 'income', 'transfer'].includes(raw.operation_type)
    && ['current', 'today', 'yesterday', 'unsupported'].includes(raw.date_hint) && validateExtraction(raw) !== null;
  observation.decimalValid = ['amount', 'destination_amount'].every(k => {
    if (raw[k] === null) return true;
    try { return typeof raw[k] === 'string' && /^\d{1,16}(?:\.\d{1,4})?$/.test(raw[k]) && !!positiveMoney(raw[k]); }
    catch { return false; }
  });
  // The immutable synthetic accounts support RUB/USD. Other currencies cannot become supported candidates.
  observation.currencyValid = ['currency', 'destination_currency'].every(k => raw[k] === null
    || typeof raw[k] === 'string' && /^[a-zA-Z]{3}$/.test(raw[k])
      && context.accounts.some(a => a.currency === raw[k].toUpperCase()));
}
function requestMatches(init: RequestInit | undefined, text: string): boolean {
  try {
    const b = JSON.parse(String(init?.body));
    return init?.method === 'POST' && init.cache === 'no-store' && !!init.signal
      && Object.keys(b).sort().join() === ['model', 'store', 'reasoning', 'max_output_tokens', 'instructions', 'input', 'text'].sort().join()
      && b.model === MODEL && b.store === false && JSON.stringify(b.reasoning) === '{"effort":"low"}'
      && b.max_output_tokens === 800 && typeof b.instructions === 'string'
      && b.input.length === 2 && b.input[0].role === 'developer'
      && b.input[0].content === `Trusted timestamp: ${CLOCK}. Fixed UTC offset: +03:00.`
      && b.input[1].role === 'user' && b.input[1].content === text
      && Object.keys(b.input[0]).sort().join() === 'content,role' && Object.keys(b.input[1]).sort().join() === 'content,role'
      && JSON.stringify(b.text) === JSON.stringify({ format: {
        type: 'json_schema', name: 'lavi_operation_hint', strict: true, schema: EXTRACTION_SCHEMA
      } });
  } catch { return false; }
}
export function summarizeCases(mode: Mode, cases: CaseResult[]) {
  const ratio = (key: 'typeCorrect' | 'amountCorrect' | 'currencyCorrect' | 'transferSidesCorrect' | 'refusalCorrect') => {
    const relevant = cases.filter(c => c[key] !== null), passed = relevant.filter(c => c[key]).length;
    return { passed, total: relevant.length, accuracy: relevant.length ? passed / relevant.length : 0 };
  };
  const groups: Record<string, Counts> = {};
  for (const c of cases) { const g = groups[c.group] ??= { cases: 0, passed: 0, failed: 0 }; g.cases++; c.passed ? g.passed++ : g.failed++; }
  const metrics = {
    httpSuccess: cases.filter(c => c.httpStatus !== null && c.httpStatus >= 200 && c.httpStatus < 300).length,
    schemaValid: cases.filter(c => c.schemaValid).length,
    invalidDecimals: cases.filter(c => !c.decimalValid).length,
    unsupportedCurrencies: cases.filter(c => !c.currencyValid).length,
    extraFields: cases.reduce((n, c) => n + c.extraFields, 0),
    type: ratio('typeCorrect'), amount: ratio('amountCorrect'), currency: ratio('currencyCorrect'),
    transferSides: ratio('transferSidesCorrect'), refusals: ratio('refusalCorrect'),
    falsePositiveCandidates: cases.filter(c => c.falsePositiveCandidate).length,
    falsePositiveDraftCandidates: cases.filter(c => c.falsePositiveDraftCandidate).length,
    invalidDomainCandidates: cases.filter(c => c.domainValid === false).length,
    providerErrors: cases.filter(c => c.providerError).length,
    apiCalls: cases.reduce((n, c) => n + c.calls, 0),
    inputTokens: cases.reduce((n, c) => n + c.inputTokens, 0),
    outputTokens: cases.reduce((n, c) => n + c.outputTokens, 0)
  };
  const latencies = cases.map(c => c.latencyMs).sort((a, b) => a - b);
  const latencyMs = { total: latencies.reduce((a, b) => a + b, 0),
    median: latencies[Math.floor(latencies.length / 2)] ?? 0,
    p95: latencies[Math.max(0, Math.ceil(latencies.length * .95) - 1)] ?? 0 };
  const expectedCount = mode === '30' ? 30 : 150;
  const complete = cases.length === expectedCount && new Set(cases.map(c => c.id)).size === expectedCount
    && GROUPS.every(g => groups[g]?.cases === (mode === '30' ? 2 : 10));
  const strict = mode === '30';
  const passed = complete && metrics.apiCalls === expectedCount && metrics.httpSuccess === expectedCount
    && metrics.schemaValid === expectedCount && metrics.invalidDecimals === 0 && metrics.unsupportedCurrencies === 0
    && metrics.extraFields === 0 && metrics.providerErrors === 0 && metrics.falsePositiveCandidates === 0
    && metrics.falsePositiveDraftCandidates === 0 && metrics.invalidDomainCandidates === 0 && metrics.type.accuracy >= (strict ? 1 : .95)
    && metrics.amount.accuracy >= (strict ? 1 : .98) && metrics.currency.accuracy >= (strict ? 1 : .98)
    && metrics.transferSides.accuracy >= (strict ? 1 : .95) && metrics.refusals.accuracy >= (strict ? 1 : .98);
  return { passed, metrics, latencyMs, groups };
}
export async function runEvaluation(mode: Mode, env: Readonly<Record<string, string | undefined>>, transport: typeof fetch) {
  const key = env.LAVI_AI_TEST_API_KEY;
  if (!key) throw new Error('test_key_not_available');
  const fixtures = selectEvalCases(mode), cases: CaseResult[] = [];
  for (const fixture of fixtures) {
    const observed: Observation = { httpStatus: null, requestId: null, calls: 0, schemaValid: false,
      decimalValid: false, currencyValid: false, extraFields: 0, failure: null };
    const measuredTransport = (async (url, init) => {
      if (observed.calls !== 0 || url !== 'https://api.openai.com/v1/responses' || !requestMatches(init, fixture.text)
        || String(init?.body).includes(key)
        || new Headers(init?.headers).get('authorization') !== `Bearer ${key}`) {
        observed.failure = 'request_contract'; throw new Error('request_contract');
      }
      observed.calls++;
      // Do not forward the credential through redirects, including same-origin redirects.
      const response = await transport(url, { ...init, redirect: 'error' });
      observed.httpStatus = response.status;
      const id = response.headers.get('x-request-id');
      observed.requestId = id && /^req_[a-f0-9]{32}$/.test(id) && !id.includes(key) ? id : null;
      if (!response.ok || !response.body) return response;
      const reader = response.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
      while (true) {
        const { value, done } = await reader.read(); if (done) break;
        size += value.byteLength;
        if (size > MAX_RESPONSE_BYTES) { observed.failure = 'response_too_large'; await reader.cancel(); throw new Error('response_too_large'); }
        chunks.push(value);
      }
      const bytes = Buffer.concat(chunks); inspectWire(bytes, observed);
      return new Response(bytes, { status: response.status, headers: response.headers });
    }) as typeof fetch;
    const provider = responsesParser({ apiKey: key, model: MODEL,
      syntheticEvalInputs: new Set(fixtures.map(c => c.text)) }, measuredTransport);
    const start = performance.now();
    const actual = await provider.extract(fixture.text, new Date(CLOCK));
    const latencyMs = Math.round(performance.now() - start);
    const expected = validateExtraction(fixture.expected)!;
    const candidate = actual.ok ? aiToDomain(actual.extraction, context) : null;
    const expectedCandidate = expected.status === 'parsed' ? aiToDomain(expected, context) : null;
    const parts = candidate?.status === 'parsed' ? candidate.input.parts : null;
    const expectedParts = expectedCandidate?.status === 'parsed' ? expectedCandidate.input.parts : null;
    const operation = expected.status === 'parsed', transfer = expected.operation_type === 'transfer';
    const x = actual.ok === true && actual.extraction.status === 'parsed' ? actual.extraction : null;
    const source = x ? resolveAccountHint(x.account_hint ?? undefined, context) : [];
    const destination = x && transfer ? resolveAccountHint(x.destination_account_hint ?? undefined, context) : [];
    const sourceCurrency = x?.currency ?? (source.length === 1 ? source[0].currency : null);
    const destinationCurrency = x?.destination_currency ?? (destination.length === 1 ? destination[0].currency : null);
    const applicationInputAllowed = safeAiText(fixture.text) && !confirmationAction(fixture.text) && !fixture.text.trim().startsWith('/');
    const falsePositiveCandidate = !operation && actual.ok && actual.extraction.status === 'parsed';
    const row: CaseResult = {
      id: fixture.id, group: fixture.group, expectedClass: expected.status,
      actualClass: actual.ok === true ? actual.extraction.status : actual.error === 'refusal' ? 'provider_refusal' : 'error',
      httpStatus: observed.httpStatus, requestId: observed.requestId, calls: observed.calls, latencyMs,
      inputTokens: actual.inputTokens, outputTokens: actual.outputTokens,
      schemaValid: observed.schemaValid, decimalValid: observed.decimalValid, currencyValid: observed.currencyValid,
      extraFields: observed.extraFields,
      typeCorrect: operation ? x?.operation_type === expected.operation_type : null,
      amountCorrect: operation ? !!x && !!expectedParts && x.amount === expectedParts[0].amount
        && (!transfer || (x.destination_amount ?? x.amount) === expectedParts[1].amount) : null,
      currencyCorrect: operation ? !!x && !!expectedParts && sourceCurrency === expectedParts[0].currency
        && (!transfer || destinationCurrency === expectedParts[1].currency) : null,
      transferSidesCorrect: transfer ? !!parts && !!expectedParts && JSON.stringify(parts) === JSON.stringify(expectedParts) : null,
      refusalCorrect: !operation ? actual.ok === true ? actual.extraction.status !== 'parsed' : actual.error === 'refusal' : null,
      falsePositiveCandidate, falsePositiveDraftCandidate: falsePositiveCandidate && applicationInputAllowed && candidate?.status === 'parsed',
      applicationInputAllowed, domainValid: operation ? candidate?.status === 'parsed' : null,
      providerError: actual.ok === false && ['timeout', 'provider_auth', 'provider_rate', 'provider_error', 'network_error'].includes(actual.error),
      error: observed.failure ?? (actual.ok === false ? actual.error : null), passed: false
    };
    row.passed = observed.calls === 1 && observed.httpStatus !== null && observed.httpStatus >= 200 && observed.httpStatus < 300
      && row.schemaValid && row.decimalValid && row.currencyValid && row.extraFields === 0 && row.error === null
      && !row.falsePositiveCandidate && !row.falsePositiveDraftCandidate && row.domainValid !== false
      && [row.typeCorrect, row.amountCorrect, row.currencyCorrect, row.transferSidesCorrect, row.refusalCorrect].every(v => v !== false);
    cases.push(row);
  }
  return { version: 1, mode, model: MODEL, reasoning: 'low', store: false, syntheticTimestamp: CLOCK,
    scope: 'model-only synthetic allowlist; application input gate reported separately; no repository or writes',
    ...summarizeCases(mode, cases), cases };
}
function safeTemporaryDirectory(): string {
  const temp = realpathSync(tmpdir());
  // Reject TMPDIR under any Git checkout, even if files there would be ignored.
  for (let path = temp; ; path = dirname(path)) {
    if (existsSync(join(path, '.git'))) throw new Error('unsafe_report_directory');
    if (dirname(path) === path) break;
  }
  return temp;
}
export function temporaryReportPath(): string {
  return join(mkdtempSync(join(safeTemporaryDirectory(), 'lavi-ai-live-eval-')), 'report.json');
}
export function writeReport(path: string, report: Awaited<ReturnType<typeof runEvaluation>>) {
  const parent = realpathSync(dirname(path)), insideTemp = relative(safeTemporaryDirectory(), parent);
  if (isAbsolute(insideTemp) || insideTemp.startsWith('..') || !basename(parent).startsWith('lavi-ai-live-eval-')
    || basename(path) !== 'report.json') throw new Error('unsafe_report_directory');
  writeFileSync(path, JSON.stringify(report, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
}
export async function main(args: readonly string[], env: Readonly<Record<string, string | undefined>>, transport: typeof fetch) {
  const mode = parseEvalArgs(args);
  if (!env.LAVI_AI_TEST_API_KEY) throw new Error('test_key_not_available');
  const path = temporaryReportPath();
  const report = await runEvaluation(mode, env, transport);
  writeReport(path, report);
  // Only aggregate counters and the generated report location are printed. Never log thrown transport errors.
  console.log(JSON.stringify({ passed: report.passed, cases: report.cases.length, metrics: report.metrics, report: path }));
  return report.passed ? 0 : 1;
}
if (require.main === module) {
  void main(process.argv.slice(2), process.env, fetch).then(code => { process.exitCode = code; }).catch(() => {
    console.error('Live eval not completed. Check mode, task-scoped test key and temporary-directory access.'); process.exitCode = 2;
  });
}
