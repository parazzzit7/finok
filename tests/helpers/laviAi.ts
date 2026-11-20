import type { ParseContext } from '../../src/server/telegram/text/parser';
import type { AiExtraction } from '../../src/server/telegram/ai/contract';
import type { AiRepository, Preferences, Reservation } from '../../src/server/telegram/ai/repository';
export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const entity = { telegram_user_id: '42', future_finok_id: null, version: '1', created_at: '', updated_at: '', deleted_at: null };
export const context: ParseContext = {
  ownerId: '42', now: new Date('2026-11-20T21:30:00Z'), utcOffsetMinutes: 180, mutationId: uuid(100),
  accounts: ['Тинькофф', 'Наличные', 'Долларовая карта'].map((name, i) => ({ ...entity, id: uuid(i + 1), name, currency: i === 2 ? 'USD' : 'RUB', status: 'active', type: 'cash', opening_balance: '0.0000' })),
  categories: [['Кафе', 'expense'], ['Продукты', 'expense'], ['Транспорт', 'expense'], ['Другое', 'expense'], ['Зарплата', 'income'], ['Другое', 'income']].map(([name, kind], i) => ({ ...entity, id: uuid(i + 10), name, kind: kind as 'income' | 'expense', icon: null, color: null, is_system: true, seed_key: 'seed_' + i }))
};
export const extraction: AiExtraction = { status: 'parsed', operation_type: 'expense', amount: '350', currency: null,
  destination_amount: null, destination_currency: null, account_hint: 'Тинькофф', destination_account_hint: null,
  category_hint: 'кофе', date_hint: 'current', description: 'Кофе', clarification_reason: null };
export function wire(value: unknown = extraction) {
  return { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }], usage: { input_tokens: 120, output_tokens: 80 } };
}
export function mockRepository(enabled = true) {
  const calls: { name: string; args: unknown[] }[] = [];
  let pref: Preferences = { ai_parser_enabled: enabled, ai_consent_version: enabled ? 'lavi-ai-1' : null, version: '1' };
  const repository: AiRepository = {
    preferences: async () => { calls.push({ name: 'preferences', args: [] }); return pref; },
    consent: async (enabled, version) => { calls.push({ name: 'consent', args: [enabled, version] }); pref = { ai_parser_enabled: enabled, ai_consent_version: enabled ? 'lavi-ai-1' : null, version: '2' }; return pref; },
    reserve: async (...args) => { calls.push({ name: 'reserve', args }); return { status: 'allowed', id: uuid(200) } as Reservation; },
    finish: async (...args) => { calls.push({ name: 'finish', args }); }
  };
  return { repository, calls };
}
