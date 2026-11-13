import type { Account, DraftMissingField, FinanceState, OperationDraft, OperationDraftStatus, OperationPart, Transaction } from "./types";

export type OperationDraftInput = Partial<Omit<OperationDraft,"id"|"status"|"missingFields"|"createdAt"|"updatedAt">> & Pick<OperationDraft,"source">;

export function requiredDraftFields(draft:Pick<OperationDraft,"operationType"|"currency"|"sourceAccountId"|"destinationAccountId">):DraftMissingField[]{
  if(!draft.operationType)return["operationType"];
  if(draft.operationType==="transfer")return["amount","currency","date","sourceAccountId","destinationAccountId"];
  if(draft.operationType==="investment")return["currency","date","sourceAccountId","assetType","quantity","unitPrice"];
  if(draft.operationType==="income"||draft.operationType==="reimbursement")return["amount","currency","date","destinationAccountId"];
  return["amount","currency","date","sourceAccountId"];
}

export function missingFieldsForDraft(draft:Partial<OperationDraft>,accounts:Account[]=[],baseCurrency="RUB"):DraftMissingField[]{
  const required=requiredDraftFields(draft);
  const missing=required.filter(field=>isMissing(field,draft));
  const source=accounts.find(item=>item.id===draft.sourceAccountId);
  const destination=accounts.find(item=>item.id===draft.destinationAccountId);
  const sourceCurrency=source?.currency??draft.currency;
  const destinationCurrency=destination?.currency??draft.destinationCurrency??draft.currency;
  if(draft.currency&&draft.currency!==baseCurrency&&!(draft.baseExchangeRate&&draft.baseExchangeRate>0))missing.push("exchangeRate");
  if(draft.operationType==="transfer"&&sourceCurrency&&destinationCurrency&&sourceCurrency!==destinationCurrency){
    if(!(draft.destinationAmount&&draft.destinationAmount>0))missing.push("destinationAmount");
    if(destinationCurrency!==baseCurrency&&!(draft.destinationBaseExchangeRate&&draft.destinationBaseExchangeRate>0))missing.push("exchangeRate");
  }
  return [...new Set(missing)];
}

export function createOperationDraft(input:OperationDraftInput,accounts:Account[]=[],baseCurrency="RUB",now=new Date()):OperationDraft{
  const createdAt=now.toISOString();
  return normalizeOperationDraft({id:crypto.randomUUID(),status:"incomplete",missingFields:[],warnings:[],createdAt,updatedAt:createdAt,...cleanDraftPatch(input)},accounts,baseCurrency,now);
}

export function normalizeOperationDraft(draft:OperationDraft,accounts:Account[]=[],baseCurrency="RUB",now=new Date()):OperationDraft{
  if(draft.status==="converted"||draft.status==="discarded")return{...draft,missingFields:missingFieldsForDraft(draft,accounts,baseCurrency)};
  const missingFields=missingFieldsForDraft(draft,accounts,baseCurrency);
  const status:OperationDraftStatus=draft.warnings.some(item=>item.severity==="critical")?"needs_review":missingFields.length?"incomplete":"ready";
  return{...draft,status,missingFields,updatedAt:draft.updatedAt||now.toISOString()};
}

export function patchOperationDraft(draft:OperationDraft,patch:Partial<OperationDraft>,accounts:Account[]=[],baseCurrency="RUB",now=new Date()):OperationDraft{
  return normalizeOperationDraft({...draft,...patch,id:draft.id,createdAt:draft.createdAt,updatedAt:now.toISOString(),convertedOperationId:draft.convertedOperationId},accounts,baseCurrency,now);
}

export function visibleOperationDrafts(drafts:OperationDraft[]){return drafts.filter(item=>item.status!=="discarded"&&item.status!=="converted");}

export function findPossibleDraftDuplicates(draft:OperationDraft,transactions:Transaction[]){
  return transactions.filter(tx=>(tx.recordStatus!=="cancelled"&&tx.date===draft.date&&Math.abs(tx.amount-(draft.amount??0))<0.005&&tx.accountId===(draft.operationType==="income"||draft.operationType==="reimbursement"?draft.destinationAccountId:draft.sourceAccountId)&&(!draft.merchant||normalize(tx.title??tx.comment).includes(normalize(draft.merchant))))||Boolean(draft.sourceReference&&tx.externalImportId===draft.sourceReference));
}

export function transactionFromDraft(draft:OperationDraft,state:Pick<FinanceState,"accounts"|"baseCurrency"|"transactions">):Transaction{
  const normalized=normalizeOperationDraft(draft,state.accounts,state.baseCurrency);
  if(normalized.status!=="ready")throw new Error(`Черновик не готов: ${normalized.missingFields.join(", ")}`);
  const accountId=normalized.operationType==="income"||normalized.operationType==="reimbursement"?normalized.destinationAccountId!:normalized.sourceAccountId!;
  const account=state.accounts.find(item=>item.id===accountId);if(!account)throw new Error("Связанный счёт не существует.");
  if(normalized.destinationAccountId&&!state.accounts.some(item=>item.id===normalized.destinationAccountId))throw new Error("Счёт зачисления не существует.");
  const duplicate=findPossibleDraftDuplicates(normalized,state.transactions);
  if(duplicate.length)throw new Error(`Найден возможный дубль: ${duplicate[0].id}`);
  const id=`draft-operation:${normalized.id}`;
  const amount=normalized.amount??((normalized.quantity??0)*(normalized.unitPrice??0));
  const sourceRate=normalized.currency===state.baseCurrency?1:normalized.baseExchangeRate!;
  const baseAmount=amount*sourceRate;
  const accountAmount=account.currency===normalized.currency?amount:account.currency===state.baseCurrency?baseAmount:undefined;if(accountAmount===undefined)throw new Error("Для операции между двумя иностранными валютами нужна явная сумма в валюте счёта.");
  const type=normalized.operationType==="investment"?"investment":normalized.operationType==="income"?"income":normalized.operationType==="transfer"?"transfer":normalized.operationType==="reimbursement"?"reimbursement":"expense";
  const direction=type==="income"||type==="reimbursement"?"in":"out";
  const parts:OperationPart[]=[{id:`${id}:source`,operationGroupId:id,accountId,currency:account.currency,amount:accountAmount,inputAmount:amount,inputCurrency:normalized.currency,conversionRate:accountAmount/amount,exchangeRate:baseAmount/accountAmount,baseAmount,direction}];
  if(type==="transfer"){
    const destinationAccount=state.accounts.find(item=>item.id===normalized.destinationAccountId)!;
    const destinationAmount=normalized.destinationAmount??amount;
    const destinationRate=destinationAccount.currency===state.baseCurrency?1:normalized.destinationBaseExchangeRate!;
    parts.push({id:`${id}:destination`,operationGroupId:id,accountId:destinationAccount.id,currency:destinationAccount.currency,amount:destinationAmount,exchangeRate:destinationRate,baseAmount:destinationAmount*destinationRate,direction:"in"});
  }
  return{id,type,amount:baseAmount,baseAmount,accountId,destinationAccountId:type==="transfer"?normalized.destinationAccountId:undefined,categoryId:normalized.categoryId,date:normalized.date!,title:normalized.merchant??(type==="investment"?`Инвестиция: ${normalized.assetType}`:undefined),comment:normalized.description,externalImportId:normalized.sourceReference,sourceRecordIndex:normalized.importRowId?Number(normalized.importRowId):undefined,parts};
}

export function convertDraftInState(state:FinanceState,id:string):{state:FinanceState;operationId?:string;converted:boolean}{
  const draft=(state.operationDrafts??[]).find(item=>item.id===id);if(!draft)return{state,converted:false};const stableId=`draft-operation:${id}`;
  if(draft.convertedOperationId||state.transactions.some(item=>item.id===stableId))return{state:{...state,operationDrafts:(state.operationDrafts??[]).map(item=>item.id===id?{...item,status:"converted",convertedOperationId:item.convertedOperationId??stableId}:item)},operationId:draft.convertedOperationId??stableId,converted:false};
  const transaction=transactionFromDraft(draft,state);const now=new Date().toISOString();return{state:{...state,transactions:[transaction,...state.transactions],operationDrafts:(state.operationDrafts??[]).map(item=>item.id===id?{...item,status:"converted",convertedOperationId:transaction.id,updatedAt:now}:item)},operationId:transaction.id,converted:true};
}

export function cleanDraftPatch<T extends object>(value:T):T{
  return Object.fromEntries(Object.entries(value).filter(([,item])=>item!==undefined&&item!=="")) as T;
}

function isMissing(field:DraftMissingField,draft:Partial<OperationDraft>){
  const value=field==="date"?draft.date:draft[field as keyof OperationDraft];
  if(field==="amount"&&draft.operationType==="investment")return false;
  return value===undefined||value===null||value===""||(typeof value==="number"&&(!Number.isFinite(value)||value<=0));
}
function normalize(value?:string){return(value??"").trim().toLocaleLowerCase("ru-RU");}
