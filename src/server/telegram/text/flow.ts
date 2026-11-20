import 'server-only';
import { randomUUID } from 'node:crypto';
import type { TelegramConfig } from '../config';
import { ingestionConfig } from '../config';
import { operationDraftRepository } from './drafts';
import { confirmationAction, confirmationKeyboard, formatPreview, MAX_TEXT_LENGTH, parseTextOperation } from './parser';

export type TextMessage = { updateId: number; userId: number; chatId: number; messageId: number; date: number; text: string };
export interface TextOperationFlow { process(message: TextMessage): Promise<string[]> }
const HELP = 'Отправьте одну операцию, например «Кофе 350 с карты». Запись появится после подтверждения.';

export function textOperationFlow(config: TelegramConfig, transport: typeof fetch = fetch,
  parser: typeof parseTextOperation = parseTextOperation): TextOperationFlow {
  const repository = operationDraftRepository({
    TELEGRAM_INGEST_SUPABASE_URL: config.databaseUrl,
    TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY: config.databaseKey
  }, transport);
  async function rpc<T>(name: string, input: object): Promise<T> {
    try {
      const database = ingestionConfig({ TELEGRAM_INGEST_SUPABASE_URL: config.databaseUrl, TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY: config.databaseKey });
      const response = await transport(`${database.databaseUrl}/rest/v1/rpc/${name}`, {
        method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(5000),
        headers: { apikey: database.databaseKey, Authorization: `Bearer ${database.databaseKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
      });
      if (!response.ok) throw new Error();
      return await response.json() as T;
    } catch { throw new Error('TELEGRAM_TEXT_UNAVAILABLE'); }
  }
  const miniAppUrl = `${config.miniAppUrl.replace(/\/$/, '')}/telegram`;
  const openButton = { inline_keyboard: [[{ text: 'Открыть Lavi', web_app: { url: miniAppUrl } }]] };
  return {
    async process(message) {
      const gate = await rpc<string>('telegram_text_gate', { p_user: String(message.userId), p_update: message.updateId });
      if (gate === 'duplicate') return rpc<string[]>('telegram_text_replies', { p_user: String(message.userId), p_update: message.updateId });
      let action = 'reply';
      let payload: object | null = null;
      let reply: object = { text: HELP, reply_markup: openButton };
      const command = message.text.trim().startsWith('/');
      const control = confirmationAction(message.text);
      if (gate === 'limited') reply = { text: 'Слишком много сообщений. Попробуйте через минуту.' };
      else if (message.text.length > MAX_TEXT_LENGTH) reply = { text: `Сообщение слишком длинное. Максимум ${MAX_TEXT_LENGTH} символов.` };
      else if (command) reply = { text: HELP, reply_markup: openButton };
      else if (control) action = control;
      else {
        const context = await repository.context(String(message.userId));
        try {
          const parsed = parser(message.text, { ...context, now: new Date(message.date * 1000), utcOffsetMinutes: 180, mutationId: randomUUID() });
          if (parsed.status === 'parsed') {
            action = 'create';
            const { status: _, ...normalized } = parsed;
            payload = normalized;
            reply = { text: formatPreview(parsed.preview), reply_markup: confirmationKeyboard };
          } else {
            const names = parsed.status === 'needs_account' || parsed.status === 'ambiguous'
              ? context.accounts.filter(a => a.telegram_user_id === context.ownerId && a.status === 'active' && a.deleted_at === null).slice(0,10).map(a => a.name).join(', ') : '';
            reply = { text: `${parsed.message}${names ? `\nВаши счета: ${names}. Отправьте исправленную фразу.` : ''}`, reply_markup: openButton };
          }
        } catch {
          reply = { text: 'Не удалось распознать сообщение. Отправьте одну простую операцию заново.', reply_markup: openButton };
        }
      }
      return rpc<string[]>('telegram_text_process', {
        p_user: String(message.userId), p_chat: message.chatId, p_update: message.updateId,
        p_message: message.messageId, p_action: action, p_payload: payload, p_reply: reply, p_url: miniAppUrl
      });
    }
  };
}
