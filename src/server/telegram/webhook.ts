import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { TelegramConfig } from './config';
import type { TelegramAdapter, SendMessage } from './adapter';
import type { IngestionStore, IngestItem } from './store';
import type { TextMessage, TextOperationFlow } from './text/flow';
const MAX_BODY_BYTES = 64 * 1024;
const welcome = 'Привет! Я помогу быстро записывать расходы, доходы и переводы в FinOK.\n\nМожно будет написать операцию текстом, отправить голосовое или сфотографировать чек.\n\nОткрой FinOK, чтобы посмотреть счета, историю и аналитику.';
const help = 'Напишите одну операцию, например «Кофе 350 с карты». Я покажу черновик. Нажмите «Подтвердить», чтобы сохранить, или «Отменить». Для изменения отправьте операцию заново. Счета, история и аналитика доступны в Mini App.';
function object(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function identifier(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0; }
function parseUpdate(value: unknown, config: TelegramConfig): IngestItem {
    if (!object(value) || !Number.isSafeInteger(value.update_id) || (value.update_id as number) < 0)
        throw new Error('INVALID_UPDATE');
    const item: IngestItem = { updateId: value.update_id as number, userId: null, chatId: null, language: null, type: 'unsupported', payload: null };
    const callback = object(value.callback_query) ? value.callback_query : null;
    const message = callback?.message ?? value.message;
    if (!object(message))
        return item;
    if (!object(message.chat) || !identifier(message.chat.id) || message.chat.type !== 'private')
        return item;
    const user = callback?.from ?? message.from;
    if (object(user) && user.is_bot === true) return item;
    if (!object(user) || !identifier(user.id) || user.is_bot !== false)
        throw new Error('INVALID_UPDATE');
    let text: string | null = null;
    if (callback?.data === 'finok_help') {
        item.type = 'help';
        text = help;
    }
    if (!callback && typeof message.text === 'string') {
        const match = /^\/start(?:@([A-Za-z0-9_]+))?(?: (.*))?$/.exec(message.text);
        if (match && (!match[1] || match[1].toLowerCase() === config.username.toLowerCase())) {
            if (match[2] !== undefined && !/^[A-Za-z0-9_-]{1,64}$/.test(match[2]))
                throw new Error('INVALID_START_PAYLOAD');
            item.type = 'start';
            text = welcome;
        }
    }
    if (text) {
        item.userId = user.id;
        item.chatId = message.chat.id;
        item.language = typeof user.language_code === 'string' ? user.language_code.slice(0, 16) : null;
        item.payload = { chat_id: item.chatId, text, reply_markup: { inline_keyboard: [[{ text: 'Открыть FinOK', web_app: { url: `${config.miniAppUrl.replace(/\/$/, '')}/telegram` } }], [{ text: 'Как это работает', callback_data: 'finok_help' }]] } };
    }
    return item;
}
function privateTextMessage(value: unknown): TextMessage | null {
    if (!object(value) || value.callback_query || !object(value.message)) return null;
    const message = value.message;
    const media = ['photo','document','voice','audio','video','animation','sticker','contact','location','poll','new_chat_members'];
    if (media.some(key => key in message) || !object(message.chat) || message.chat.type !== 'private'
        || !object(message.from) || message.from.is_bot !== false || !identifier(message.from.id)
        || message.chat.id !== message.from.id || typeof message.text !== 'string') return null;
    if (!identifier(message.message_id) || typeof message.date !== 'number' || !Number.isSafeInteger(message.date)
        || message.date <= 0 || !Number.isFinite(new Date(message.date * 1000).getTime())) throw new Error('INVALID_UPDATE');
    return { updateId: value.update_id as number, userId: message.from.id, chatId: message.from.id,
        messageId: message.message_id, date: message.date, text: message.text };
}
export async function deliverOutbox(id: string, store: IngestionStore, adapter: TelegramAdapter): Promise<boolean> {
    const payload: SendMessage | null = await store.claim(id);
    if (!payload)
        return false;
    try {
        await adapter.sendMessage(payload);
    }
    catch {
        await store.finish(id, 'TELEGRAM_SEND_FAILED');
        return false;
    }
    await store.finish(id, null);
    return true;
}
export function validWebhookSecret(request: Request, expected: string | undefined): boolean {
    const actual = request.headers.get('x-telegram-bot-api-secret-token') ?? '';
    const digest = (value: string) => createHash('sha256').update(value).digest();
    return Boolean(expected && actual && timingSafeEqual(digest(actual), digest(expected)));
}
export async function handleWebhook(request: Request, config: TelegramConfig, store: IngestionStore, adapter: TelegramAdapter, textFlow?: TextOperationFlow): Promise<Response> {
    if (request.method !== 'POST')
        return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405 });
    if (!validWebhookSecret(request, config.secret))
        return Response.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
        return Response.json({ error: 'UNSUPPORTED_MEDIA_TYPE' }, { status: 415 });
    const reader = request.body?.getReader();
    if (!reader)
        return Response.json({ error: 'INVALID_UPDATE' }, { status: 400 });
    let size = 0;
    const chunks: Uint8Array[] = [];
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done)
                break;
            size += value.byteLength;
            if (size > MAX_BODY_BYTES) {
                await reader.cancel();
                return Response.json({ error: 'BODY_TOO_LARGE' }, { status: 413 });
            }
            chunks.push(value);
        }
        const update: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const item = parseUpdate(update, config);
        try {
            const message = item.type === 'unsupported' ? privateTextMessage(update) : null;
            if (textFlow && message) {
                const ids = await textFlow.process(message);
                for (const id of ids) {
                    if (!await deliverOutbox(id, store, adapter)) break;
                }
                return Response.json({ ok: true });
            }
            const id = await store.ingest(item);
            if (id)
                await deliverOutbox(id, store, adapter);
            return Response.json({ ok: true });
        }
        catch {
            return Response.json({ error: 'INGESTION_UNAVAILABLE' }, { status: 503 });
        }
    }
    catch {
        return Response.json({ error: 'INVALID_UPDATE' }, { status: 400 });
    }
}
