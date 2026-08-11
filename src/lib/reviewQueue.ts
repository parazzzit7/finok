import type {ReviewItem} from "./types";
import type {ImportQuestion, SmartImportPreview} from "../types/import";

export function reviewItemsFromImport(preview:SmartImportPreview,createdAt:string):ReviewItem[]{
  const questions=preview.questions.map(question=>fromQuestion(preview.batchId,question,createdAt));
  const duplicates=preview.candidates.filter(item=>item.status==="duplicate");
  if(duplicates.length)questions.push({id:`review:${preview.batchId}:duplicates`,importBatchId:preview.batchId,type:"duplicate_source_rows",severity:"info",title:"Повторяющиеся строки",description:`Найдено ${duplicates.length}. Они не импортированы повторно.`,status:"pending",createdAt,options:[{id:"confirm",label:"Подтвердить дубли"},{id:"ignore",label:"Оставить нерешённым"}]});
  return dedupeReviewItems(questions);
}

export function dedupeReviewItems(items:ReviewItem[]):ReviewItem[]{return[...new Map(items.map(item=>[item.id,item])).values()].sort((a,b)=>severity(b.severity)-severity(a.severity)||a.createdAt.localeCompare(b.createdAt))}
export function resolveReviewItems(items:ReviewItem[],ids:string[],resolution:string,status:"resolved"|"ignored"="resolved",now=new Date().toISOString()):ReviewItem[]{const selected=new Set(ids);return items.map(item=>selected.has(item.id)&&item.status==="pending"?{...item,status,resolution,resolvedAt:now}:item)}
export function reviewSummary(items:ReviewItem[]){const pending=items.filter(item=>item.status==="pending");return{total:pending.length,critical:pending.filter(item=>item.severity==="critical").length,byType:Object.fromEntries([...new Set(pending.map(item=>item.type))].map(type=>[type,pending.filter(item=>item.type===type).length]))}}

function fromQuestion(batchId:string,question:ImportQuestion,createdAt:string):ReviewItem{return{id:`review:${batchId}:${question.id}`,importBatchId:batchId,type:questionType(question),severity:question.issueClass==="critical"?"critical":question.issueClass==="ambiguous"?"warning":"info",title:question.prompt,description:`${question.explanation} ${question.reason}`.trim(),options:question.options.map(item=>({id:item.value,label:item.label})),status:"pending",createdAt}}
function questionType(question:ImportQuestion):ReviewItem["type"]{if(question.field==="accountType")return"account_type";if(question.field==="currency"||question.field==="rateToRub")return"currency_rate";if(question.field==="icon")return"category_icon";if(question.group==="duplicates")return"duplicate_source_rows";return"deleted_reference"}
function severity(value:ReviewItem["severity"]){return value==="critical"?3:value==="warning"?2:1}
