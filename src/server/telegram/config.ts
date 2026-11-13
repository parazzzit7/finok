import 'server-only';
export type TelegramConfig = {
    token: string;
    secret: string;
    username: string;
    miniAppUrl: string;
    databaseUrl: string;
    databaseKey: string;
};
export function telegramConfig(env: Readonly<Record<string, string | undefined>> = process.env): TelegramConfig {
    const values = [env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_WEBHOOK_SECRET, env.TELEGRAM_BOT_USERNAME,
        env.TELEGRAM_MINI_APP_URL, env.TELEGRAM_INGEST_SUPABASE_URL, env.TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY];
    if (values.some(value => !value))
        throw new Error('TELEGRAM_CONFIGURATION_MISSING');
    const [token, secret, username, miniAppUrl, databaseUrl, databaseKey] = values as string[];
    if (!/^[A-Za-z0-9_-]{32,256}$/.test(secret) || !/^[A-Za-z0-9_]{5,32}$/.test(username))
        throw new Error('TELEGRAM_CONFIGURATION_INVALID');
    for (const value of [miniAppUrl, databaseUrl]) {
        const url = new URL(value);
        if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
            throw new Error('TELEGRAM_CONFIGURATION_INVALID');
    }
    // Prevent accidental reuse of the financial database configuration.
    if (env.SUPABASE_URL && new URL(env.SUPABASE_URL).origin === new URL(databaseUrl).origin)
        throw new Error('TELEGRAM_DATABASE_MUST_BE_SEPARATE');
    if (env.SUPABASE_SERVICE_ROLE_KEY === databaseKey)
        throw new Error('TELEGRAM_DATABASE_MUST_BE_SEPARATE');
    return { token, secret, username, miniAppUrl, databaseUrl: databaseUrl.replace(/\/$/, ''), databaseKey };
}
