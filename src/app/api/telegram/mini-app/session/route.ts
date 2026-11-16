import { handleMiniAppSession } from '@/server/telegram/webSession';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) { return handleMiniAppSession(request); }
export async function GET(request: Request) { return handleMiniAppSession(request); }
export async function DELETE(request: Request) { return handleMiniAppSession(request); }
