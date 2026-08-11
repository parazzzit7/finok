import type {SmartImportPreview} from "../types/import";

export type ImportDiff={newOperations:number;duplicates:number;changedSnapshots:number;newAccounts:number;missingReferences:number;adjustments:number;newCategories:number};
export function buildImportDiff(preview:SmartImportPreview):ImportDiff{return{
  newOperations:preview.candidates.filter(item=>(item.kind==="transaction"||item.kind==="transfer")&&item.status==="ready").length,
  duplicates:preview.candidates.filter(item=>item.status==="duplicate").length,
  changedSnapshots:preview.corrections.filter(item=>/balance|остат/i.test(`${item.field} ${item.reason}`)).length,
  newAccounts:preview.candidates.filter(item=>item.kind==="account"&&item.status==="ready").length,
  missingReferences:preview.questions.filter(item=>/отсутств|не найден|удален/i.test(`${item.prompt} ${item.reason}`)).length,
  adjustments:preview.corrections.filter(item=>/коррект|adjust/i.test(`${item.field} ${item.reason}`)).length,
  newCategories:preview.candidates.filter(item=>item.kind==="category"&&item.status==="ready").length
}}
