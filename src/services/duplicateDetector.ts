import { transactionFingerprint } from "../lib/transactionImport";
import type { FinanceState } from "../lib/types";
import type { DuplicateDetector, ImportCandidate } from "../types/import";

export class DefaultDuplicateDetector implements DuplicateDetector {
  mark(candidates:ImportCandidate[],state:FinanceState):ImportCandidate[]{
    const transactionKeys=new Set(state.transactions.map(transactionFingerprint));const accountKeys=new Set(state.accounts.map(item=>`${normalize(item.name)}|${item.currency}`));const categoryKeys=new Set(state.categories.map(item=>`${item.type}|${normalize(item.name)}`));const productKeys=new Set(state.products.map(item=>`${item.type}|${normalize(item.name)}|${item.startDate}`));const investmentKeys=new Set(state.portfolio.map(item=>`${normalize(item.name)}|${item.purchaseDate}|${round(item.purchaseAmount)}|${item.purchaseAccountId}`));const rateKeys=new Set(state.exchangeRates.map(item=>`${item.currency}|${item.date}`));const ids=new Set([...state.accounts,...state.categories,...state.transactions,...state.products,...state.portfolio,...state.exchangeRates].map(item=>item.id));
    return candidates.map(candidate=>{
      if(candidate.status!=="ready")return candidate;let duplicate=ids.has(candidate.entity.id);
      if(candidate.kind==="transaction"||candidate.kind==="transfer"){const key=transactionFingerprint(candidate.entity);duplicate||=transactionKeys.has(key);transactionKeys.add(key)}
      else if(candidate.kind==="account"){const key=`${normalize(candidate.entity.name)}|${candidate.entity.currency}`;duplicate||=accountKeys.has(key);accountKeys.add(key)}
      else if(candidate.kind==="category"){const key=`${candidate.entity.type}|${normalize(candidate.entity.name)}`;duplicate||=categoryKeys.has(key);categoryKeys.add(key)}
      else if(candidate.kind==="loan"||candidate.kind==="deposit"){const key=`${candidate.entity.type}|${normalize(candidate.entity.name)}|${candidate.entity.startDate}`;duplicate||=productKeys.has(key);productKeys.add(key)}
      else if(candidate.kind==="investment"){const key=`${normalize(candidate.entity.name)}|${candidate.entity.purchaseDate}|${round(candidate.entity.purchaseAmount)}|${candidate.entity.purchaseAccountId}`;duplicate||=investmentKeys.has(key);investmentKeys.add(key)}
      else if(candidate.kind==="exchangeRate"){const key=`${candidate.entity.currency}|${candidate.entity.date}`;duplicate||=rateKeys.has(key);rateKeys.add(key)}
      ids.add(candidate.entity.id);return duplicate?{...candidate,status:"duplicate" as const,issueClass:"ambiguous" as const,issues:[...candidate.issues,"Такая запись уже существует и будет пропущена."]}:candidate;
    });
  }
}
function normalize(value:string){return value.trim().toLocaleLowerCase("ru-RU").replace(/ё/g,"е").replace(/\s+/g," ")}function round(value:number){return Math.round(value*100)/100}
