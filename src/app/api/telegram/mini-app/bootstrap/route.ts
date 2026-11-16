import { handleFinance } from '@/server/telegram/finance/api';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) { return handleFinance(request, 'bootstrap'); }
