import { handleFinance } from '@/server/telegram/finance/api';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) { return handleFinance(request, 'categories', (await context.params).id); }
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) { return handleFinance(request, 'categories', (await context.params).id); }
