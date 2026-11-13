import type {CancellationInfo, FinancialProduct, FinancialRecordStatus, Transaction} from "./types";

export type SavedTransactionState={id:string;recordStatus?:FinancialRecordStatus;cancellation?:CancellationInfo};

/** Stable links are persisted on the product itself; names and comments are never used. */
export function productTransactionIds(product:FinancialProduct){return [...new Set([product.openingTransactionId,...(product.events??[]).flatMap(event=>[event.transactionId,event.interestTransactionId])].filter((id):id is string=>Boolean(id)))];}

/** Stable account links include both transfer legs and multipart operations. */
export function accountTransactionIds(transactions:Transaction[],accountId:string){return transactions.filter(transaction=>transaction.accountId===accountId||transaction.destinationAccountId===accountId||transaction.parts?.some(part=>part.accountId===accountId)).map(transaction=>transaction.id)}

export function deactivateLinkedTransactions(transactions:Transaction[],ids:Set<string>,cancellation:CancellationInfo){
  const previous=transactions.filter(transaction=>ids.has(transaction.id)).map(transaction=>({id:transaction.id,recordStatus:transaction.recordStatus,cancellation:transaction.cancellation}));
  return {previous,transactions:transactions.map(transaction=>ids.has(transaction.id)?{...transaction,recordStatus:"cancelled" as const,cancellation}:transaction)};
}

export function restoreLinkedTransactions(transactions:Transaction[],states:SavedTransactionState[]|undefined){
  const saved=new Map((states??[]).map(state=>[state.id,state]));
  return transactions.map(transaction=>{const state=saved.get(transaction.id);return state?{...transaction,recordStatus:state.recordStatus??"active",cancellation:state.cancellation}:transaction});
}
