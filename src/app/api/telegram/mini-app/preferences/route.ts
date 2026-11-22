import { handleAiPreferences } from '@/server/telegram/ai/preferencesApi';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) { return handleAiPreferences(request); }
export async function PATCH(request: Request) { return handleAiPreferences(request); }
