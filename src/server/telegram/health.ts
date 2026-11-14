import 'server-only';
import { ingestionConfig, telegramConfig } from './config';
import { ingestionStore } from './store';
export async function telegramHealth(env: Readonly<Record<string, string | undefined>> = process.env, probe?: () => Promise<boolean>): Promise<Response> {
    const telegramConfigured = Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_WEBHOOK_SECRET && env.TELEGRAM_BOT_USERNAME && env.TELEGRAM_MINI_APP_URL);
    const ingestionConfigured = Boolean(env.TELEGRAM_INGEST_SUPABASE_URL && env.TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY);
    let connection = 'not_configured';
    if (ingestionConfigured) {
        connection = 'unavailable';
        try {
            const config = ingestionConfig(env);
            connection = await (probe ? probe() : ingestionStore(config).health()) ? 'ok' : 'unavailable';
        }
        catch { /* Public output deliberately excludes configuration details. */ }
    }
    let ready = false;
    if (telegramConfigured && connection === 'ok') {
        try {
            telegramConfig(env);
            ready = true;
        }
        catch { /* Invalid Telegram configuration keeps the service not ready. */ }
    }
    return Response.json({ service: 'finok-telegram', status: ready ? 'ok' : 'not_ready', telegramConfigured, ingestionConfigured, connection, version: env.VERCEL_GIT_COMMIT_SHA ?? null }, { headers: { 'Cache-Control': 'no-store' } });
}
