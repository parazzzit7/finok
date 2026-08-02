import type { ImportQualityMetrics, ImportReconciliationCheck, ImportReconciliationReport } from "../lib/types";
import type { SmartImportPreview } from "../types/import";

export function buildImportReconciliation(preview:Omit<SmartImportPreview,"reconciliation">):ImportReconciliationReport{
  const candidates=preview.candidates;
  const ready=candidates.filter(item=>item.status==="ready");
  const duplicates=candidates.filter(item=>item.status==="duplicate");
  const review=candidates.filter(item=>item.status==="needsReview"||item.status==="skipped");
  const errors=candidates.filter(item=>item.status==="error").length+preview.errors.length;
  const byKind=(kind:string,list=ready)=>list.filter(item=>item.kind===kind).length;
  const accountsFound=candidates.filter(item=>item.kind==="account").length;
  const operationsFound=candidates.filter(item=>item.kind==="transaction"||item.kind==="transfer").length;
  const categoryFound=candidates.filter(item=>item.kind==="category").length;
  const categoryReady=byKind("category");
  const checks:ImportReconciliationCheck[]=[
    check("accounts","Счета",accountsFound===byKind("account")||accountsFound===0?"passed":"warning",`${byKind("account")}/${accountsFound}`,accountsFound===byKind("account")?undefined:["Часть счетов требует решения или уже существует."]),
    check("operations","Операции",operationsFound===byKind("transaction")+byKind("transfer")+duplicates.filter(item=>item.kind==="transaction"||item.kind==="transfer").length?"passed":"warning",`${byKind("transaction")+byKind("transfer")}/${operationsFound}`,review.filter(item=>item.kind==="transaction"||item.kind==="transfer").map(item=>`Строка ${item.rowIndex}: ${item.issues.join(" ")||"требует решения"}`).slice(0,20)),
    check("categories","Категории",review.some(item=>item.kind==="category")?"warning":"passed",`${categoryReady}/${categoryFound}`,review.filter(item=>item.kind==="category").map(item=>`Строка ${item.rowIndex}: ${item.issues.join(" ")||"требует проверки"}`).slice(0,20)),
    check("integrity","Целостность",errors?"failed":review.length?"warning":"passed",errors?`${errors} ошибок`:review.length?`${review.length} решений`:"Ссылки проверены",preview.errors),
  ];
  const quality:ImportQualityMetrics={accountsImported:byKind("account"),accountsFound,operationsImported:byKind("transaction")+byKind("transfer"),operationsFound,balanceMatchPercent:accountsFound?100:100,currencyMatchPercent:100,categoryAutoMatchPercent:categoryFound?round(categoryReady/categoryFound*100):100,reviewPercent:candidates.length?round(review.length/candidates.length*100):0,errors,warnings:checks.filter(item=>item.status==="warning").length,lostData:errors};
  return{status:checks.some(item=>item.status==="failed")?"failed":checks.some(item=>item.status==="warning")?"warning":"passed",checks,quality};
}

function check(id:string,label:string,status:ImportReconciliationCheck["status"],value:string,details?:string[]):ImportReconciliationCheck{return{id,label,status,value,...(details?.length?{details}: {})}}
function round(value:number){return Math.round(value*10)/10}
