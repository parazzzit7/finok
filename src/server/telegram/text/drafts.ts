import 'server-only';
import { randomUUID } from 'node:crypto';
import { ingestionConfig } from '../config';
import { financeRepository } from '../finance/api';
import type { ValidationContext } from '../finance/domain';
import { parseTextOperation, formatPreview, confirmationKeyboard, type ParseResult, type ParseContext } from './parser';

export type DraftStatus = 'awaiting_confirmation' | 'confirmed' | 'cancelled' | 'expired' | 'superseded' | 'failed';
export type Draft = {
  id: string; telegram_user_id: string; source_update_id: string; source_message_id: string;
  status: DraftStatus; normalized_payload: Omit<Extract<ParseResult, { status: 'parsed' }>, 'status'>;
  parser_version: string; created_at: string; expires_at: string; confirmed_at: string | null; cancelled_at: string | null; error_code: string | null;
};
// Context is supplied by the authenticated webhook caller, never from message text.
export type TrustedMessage = { ownerId: string; updateId: number; messageId: number };
export function operationDraftRepository(env: Readonly<Record<string,string|undefined>>, transport: typeof fetch = fetch) {
  return {
    async context(ownerId: string): Promise<ValidationContext> {
      const finance = financeRepository(ownerId,env,transport);
      const [accounts,categories] = await Promise.all([finance.read('accounts'),finance.read('categories')]);
      return { ownerId, accounts: accounts.map((row: object) => ({...row,telegram_user_id:ownerId})), categories: categories.map((row: object) => ({...row,telegram_user_id:ownerId})) };
    },
    async transition(source: TrustedMessage, action: 'create'|'get'|'confirm'|'cancel'|'edit'|'fail', payload?: Draft['normalized_payload'], id?: string): Promise<Draft|null> {
      try {
        const config = ingestionConfig(env);
        const response = await transport(`${config.databaseUrl}/rest/v1/rpc/telegram_operation_draft`, {
          method:'POST', cache:'no-store', signal:AbortSignal.timeout(5000),
          headers:{apikey:config.databaseKey,Authorization:`Bearer ${config.databaseKey}`,'Content-Type':'application/json'},
          body:JSON.stringify({p_user:source.ownerId,p_action:action,p_update:source.updateId,p_message:source.messageId,p_payload:payload??null,p_id:id??null})
        });
        if (!response.ok) throw new Error();
        return await response.json() as Draft|null;
      } catch { throw new Error('TELEGRAM_DRAFT_UNAVAILABLE'); }
    }
  };
}
export type DraftRepository = ReturnType<typeof operationDraftRepository>;
/** Preparation only. Approval is recorded, ledger commit is deliberately a later service boundary. */
export async function prepareOperationDraft(source: TrustedMessage, text: string, repository: DraftRepository,
  clock: Pick<ParseContext,'now'|'utcOffsetMinutes'>, allow: (ownerId:string)=>Promise<boolean>) {
  if (Object.keys(source).some(key=>!['ownerId','updateId','messageId'].includes(key))) throw new Error('INVALID_TELEGRAM_CONTEXT');
  if (!/^[1-9]\d*$/.test(source.ownerId) || !Number.isSafeInteger(source.updateId) || source.updateId<0 || !Number.isSafeInteger(source.messageId) || source.messageId<=0) throw new Error('INVALID_TELEGRAM_CONTEXT');
  if (!await allow(source.ownerId)) return {status:'rate_limited',message:'Слишком много сообщений. Попробуйте чуть позже.'} as const;
  const context = await repository.context(source.ownerId);
  if (context.ownerId !== source.ownerId) throw new Error('INVALID_TELEGRAM_CONTEXT');
  const parsed = parseTextOperation(text,{...context,...clock,mutationId:randomUUID()});
  if (parsed.status!=='parsed') return parsed;
  const {status:_,...payload} = parsed;
  const draft = await repository.transition(source,'create',payload);
  if (!draft) throw new Error('TELEGRAM_DRAFT_UNAVAILABLE');
  return {status:'draft',draft,text:formatPreview(draft.normalized_payload.preview),reply_markup:confirmationKeyboard} as const;
}
