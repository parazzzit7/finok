import 'server-only';
import type { TelegramConfig } from './config';
import type { SendMessage } from './adapter';
export type IngestItem = {
    updateId: number;
    userId: number | null;
    chatId: number | null;
    language: string | null;
    type: string;
    payload: SendMessage | null;
};
export interface IngestionStore {
    ingest(item: IngestItem): Promise<string | null>;
    claim(id: string): Promise<SendMessage | null>;
    finish(id: string, error: string | null): Promise<void>;
    health(): Promise<boolean>;
}
export function ingestionStore(config: Pick<TelegramConfig, 'databaseUrl' | 'databaseKey'>, transport: typeof fetch = fetch): IngestionStore {
    const headers = { apikey: config.databaseKey, Authorization: `Bearer ${config.databaseKey}`, 'Content-Type': 'application/json' };
    async function rpc<T>(name: string, body: object): Promise<T> {
        try {
            const response = await transport(`${config.databaseUrl}/rest/v1/rpc/${name}`, {
                method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(2500), cache: 'no-store'
            });
            if (!response.ok)
                throw new Error();
            const text = await response.text();
            return (text ? JSON.parse(text) : null) as T;
        }
        catch {
            throw new Error('TELEGRAM_STORAGE_UNAVAILABLE');
        }
    }
    return {
        ingest: item => rpc<string | null>('telegram_ingest', { p_update_id: item.updateId, p_user_id: item.userId, p_chat_id: item.chatId, p_language: item.language, p_type: item.type, p_payload: item.payload }),
        claim: id => rpc<SendMessage | null>('telegram_claim', { p_id: id }),
        finish: (id, error) => rpc<void>('telegram_finish', { p_id: id, p_error: error }),
        async health() {
            try {
                const response = await transport(`${config.databaseUrl}/rest/v1/telegram_updates?select=update_id&limit=0`, { headers, cache: 'no-store', signal: AbortSignal.timeout(2500) });
                return response.ok;
            }
            catch {
                return false;
            }
        }
    };
}
