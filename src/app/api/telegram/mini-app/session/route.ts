import { handleMiniAppSession } from '@/server/telegram/miniAppSession';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) { return handleMiniAppSession(request); }
