import 'server-only';
export type ReplyKeyboard = {
    keyboard: Array<Array<{ text: string }>>;
    inline_keyboard?: never;
    resize_keyboard?: boolean;
    one_time_keyboard?: boolean;
};
export type InlineKeyboard = {
    keyboard?: never;
    inline_keyboard: Array<Array<{
        text: string;
        url?: string;
        web_app?: { url: string };
        callback_data?: string;
    }>>;
};
export type RemoveKeyboard = { remove_keyboard: true; inline_keyboard?: never; keyboard?: never };
export type SendMessage = {
    chat_id: number;
    text: string;
    reply_markup?: InlineKeyboard | ReplyKeyboard | RemoveKeyboard;
};
export interface TelegramAdapter {
    sendMessage(message: SendMessage): Promise<void>;
}
export function telegramAdapter(token: string, transport: typeof fetch = fetch): TelegramAdapter {
    return { async sendMessage(message) {
            try {
                const response = await transport(`https://api.telegram.org/bot${token}/sendMessage`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(message), signal: AbortSignal.timeout(4000)
                });
                const body = await response.json() as {
                    ok?: boolean;
                };
                if (!response.ok || body.ok !== true)
                    throw new Error('TELEGRAM_SEND_FAILED');
            }
            catch {
                // Transport errors can contain the request URL, including the bot token.
                throw new Error('TELEGRAM_SEND_FAILED');
            }
        } };
}
