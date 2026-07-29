import type { AuditEvent, FinanceState } from "../lib/types";
import type { ImportRollbackResult, ImportRollbackService } from "../types/import";

export class DefaultImportRollbackService implements ImportRollbackService {
  rollback(state:FinanceState,batchId:string,now=new Date()):ImportRollbackResult{
    const active=(state.importBatches??[]).filter(item=>item.status==="completed");const batch=active.find(item=>item.id===batchId);if(!batch)return{ok:false,state,error:"Активный batch импорта не найден."};if(active[0]?.id!==batchId)return{ok:false,state,error:"Можно откатить только последний активный импорт."};const audit:AuditEvent={id:`audit:rollback:${batchId}`,entityType:"importBatch",entityId:batchId,action:"cancel",createdAt:now.toISOString(),details:`Откат импорта ${batch.fileName}`};return{ok:true,batchId,state:{...state,accounts:state.accounts.filter(item=>item.importBatchId!==batchId),categories:state.categories.filter(item=>item.importBatchId!==batchId),transactions:state.transactions.filter(item=>item.importBatchId!==batchId),products:state.products.filter(item=>item.importBatchId!==batchId),portfolio:state.portfolio.filter(item=>item.importBatchId!==batchId),exchangeRates:state.exchangeRates.filter(item=>item.importBatchId!==batchId),adjustments:(state.adjustments??[]).filter(item=>item.importBatchId!==batchId),importBatches:(state.importBatches??[]).map(item=>item.id===batchId?{...item,status:"rolled_back",rolledBackAt:now.toISOString()}:item),auditEvents:[audit,...(state.auditEvents??[])]}};
  }
}
