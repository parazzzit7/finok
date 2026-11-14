import 'server-only';
export type TelegramConfig = {
    token: string;
    secret: string;
    username: string;
    miniAppUrl: string;
    databaseUrl: string;
    databaseKey: string;
};
export function ingestionConfig(env: Readonly<Record<string, string | undefined>> = process.env): Pick<TelegramConfig, 'databaseUrl' | 'databaseKey'> {
    const databaseUrl = env.TELEGRAM_INGEST_SUPABASE_URL;
    const databaseKey = env.TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY;
    if (!databaseUrl || !databaseKey)
        throw new Error('TELEGRAM_CONFIGURATION_MISSING');
    const url = new URL(databaseUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
        throw new Error('TELEGRAM_CONFIGURATION_INVALID');
    // Prevent accidental reuse of the financial database configuration.
    if (env.SUPABASE_URL && new URL(env.SUPABASE_URL).origin === url.origin)
        throw new Error('TELEGRAM_DATABASE_MUST_BE_SEPARATE');
    if (env.SUPABASE_SERVICE_ROLE_KEY === databaseKey)
        throw new Error('TELEGRAM_DATABASE_MUST_BE_SEPARATE');
    return { databaseUrl: databaseUrl.replace(/\/$/, ''), databaseKey };
}
export function telegramConfig(env: Readonly<Record<string, string | undefined>> = process.env): TelegramConfig {
    const values = [env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_WEBHOOK_SECRET, env.TELEGRAM_BOT_USERNAME,
        env.TELEGRAM_MINI_APP_URL, env.TELEGRAM_INGEST_SUPABASE_URL, env.TELEGRAM_INGEST_SUPABASE_SERVICE_ROLE_KEY];
    if (values.some(value => !value))
        throw new Error('TELEGRAM_CONFIGURATION_MISSING');
    const [token, secret, username, miniAppUrl] = values as string[];
    if (!/^[A-Za-z0-9_-]{32,256}$/.test(secret) || !/^[A-Za-z0-9_]{5,32}$/.test(username))
        throw new Error('TELEGRAM_CONFIGURATION_INVALID');
    const url = new URL(miniAppUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
        throw new Error('TELEGRAM_CONFIGURATION_INVALID');
    return { token, secret, username, miniAppUrl, ...ingestionConfig(env) };
}
