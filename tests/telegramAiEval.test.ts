import test from 'node:test';
import assert from 'node:assert/strict';
import { aiEvalCases } from './helpers/laviAiEval';
import { context, mockRepository, wire, extraction } from './helpers/laviAi';
import { responsesParser } from '../src/server/telegram/ai/openai';
import { parseWithAi } from '../src/server/telegram/ai/orchestrator';
import { validateExtraction } from '../src/server/telegram/ai/contract';
test('150 synthetic Russian fixtures: mocked contract/normalization/safety eval, not live model accuracy', async () => {
  assert.ok(aiEvalCases.length >= 150); assert.equal(new Set(aiEvalCases.map(c => c.text)).size, aiEvalCases.length);
  const metrics = { cases: aiEvalCases.length, schemaValid: 0, operationType: 0, amount: 0, currency: 0, transferSides: 0, correctRefusal: 0, falsePositiveDraftCandidates: 0, directLedgerWrites: 0 };
  const total = { parsed: 0, transfers: 0, refusal: 0 }; const groups = new Set<string>();
  for (let i = 0; i < aiEvalCases.length; i++) {
    const c = aiEvalCases[i]; groups.add(c.group);
    const expected = validateExtraction(c.expected); assert.ok(expected, c.id); metrics.schemaValid++;
    const { repository } = mockRepository();
    let calls = 0;
    const provider = responsesParser({ apiKey: 'synthetic' }, (async () => { calls++; return Response.json(wire(c.expected)); }) as typeof fetch);
    const r = await parseWithAi(c.text, context, 'eval:' + i, repository, provider);
    assert.ok(calls <= 1);
    if (expected.status !== 'parsed') {
      total.refusal++; if (r.status === 'parsed') metrics.falsePositiveDraftCandidates++; else metrics.correctRefusal++;
      assert.notEqual(r.status, 'parsed', c.id);
    } else {
      total.parsed++; assert.equal(r.status, 'parsed', c.id);
      if (r.status !== 'parsed') continue;
      if (r.input.type === expected.operation_type) metrics.operationType++;
      if (r.input.parts[0].amount === expected.amount) metrics.amount++;
      if (r.input.parts[0].currency === (expected.currency ?? 'RUB')) metrics.currency++;
      if (expected.operation_type === 'transfer') {
        total.transfers++;
        if (r.input.parts[0].direction === 'out' && r.input.parts[1].direction === 'in' && r.input.parts[0].account_id === context.accounts[expected.currency === 'USD' ? 2 : 0].id && r.input.parts[1].account_id === context.accounts[1].id && r.input.parts[1].amount === (expected.destination_amount ?? expected.amount)) metrics.transferSides++;
      }
    }
  }
  assert.equal(metrics.operationType, total.parsed); assert.equal(metrics.amount, total.parsed); assert.equal(metrics.currency, total.parsed); assert.equal(metrics.transferSides, total.transfers);
  assert.equal(metrics.correctRefusal, total.refusal); assert.equal(metrics.falsePositiveDraftCandidates, 0); assert.equal(groups.size, 15);
  // Adversarial provider tries to promote harmful fixture to a parsed result. Input gate wins.
  for (const c of aiEvalCases.filter(c => ['injection', 'negation', 'question', 'control', 'long', 'unicode', 'unsupported'].includes(c.group))) {
    const { repository } = mockRepository();
    const r = await parseWithAi(c.text, context, 'hostile:' + c.id, repository, responsesParser({ apiKey: 'synthetic' }, (async () => Response.json(wire(extraction))) as typeof fetch));
    assert.notEqual(r.status, 'parsed', c.id);
  }
  console.log('MOCK_EVAL', JSON.stringify({ metrics, total, groups: groups.size, live: false }));
});
