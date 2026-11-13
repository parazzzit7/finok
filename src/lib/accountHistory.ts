import type {Account,AccountTermsChange,AuditEvent} from "./types";

export type CombinedAccountHistoryItem=
  | {kind:"account";id:string;occurredAt:string;event:AuditEvent}
  | {kind:"terms";id:string;occurredAt:string;change:AccountTermsChange};

/** UI-only projection. The audit journal and versioned terms remain separate sources of truth. */
export function getCombinedAccountHistory(account:Account,auditEvents:AuditEvent[]):CombinedAccountHistoryItem[]{
  const accountItems=auditEvents
    .filter(event=>event.entityType==="account"&&event.entityId===account.id)
    .map(event=>({kind:"account" as const,id:`account:${event.id}`,occurredAt:event.createdAt,event}));
  const termsItems=(account.termsChanges??[])
    .map(change=>({kind:"terms" as const,id:`terms:${change.id}`,occurredAt:change.updatedAt??change.createdAt,change}));
  return [...accountItems,...termsItems].sort((left,right)=>right.occurredAt.localeCompare(left.occurredAt)||right.id.localeCompare(left.id));
}
