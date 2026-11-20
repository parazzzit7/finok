import { telegramConfig } from '@/server/telegram/config';
import { ingestionStore } from '@/server/telegram/store';
import { telegramAdapter } from '@/server/telegram/adapter';
import { handleWebhook, validWebhookSecret } from '@/server/telegram/webhook';
import { textOperationFlow } from '@/server/telegram/text/flow';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;
export async function POST(request: Request) {
    // Reject unauthenticated probes even when live activation is incomplete.
    if (!validWebhookSecret(request, process.env.TELEGRAM_WEBHOOK_SECRET))
        return Response.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    try {
        const config = telegramConfig();
        return await handleWebhook(request, config, ingestionStore(config), telegramAdapter(config.token), textOperationFlow(config));
    }
    catch {
        console.error('TELEGRAM_CONFIGURATION_UNAVAILABLE');
        return Response.json({ error: 'TELEGRAM_NOT_CONFIGURED' }, { status: 503 });
    }
}
