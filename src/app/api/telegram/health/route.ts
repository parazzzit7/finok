import { telegramHealth } from '@/server/telegram/health';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() { return telegramHealth(); }
