import { FinancialProduct, InterestFrequency } from "./types";
import { resolveProductTermsAtDate } from "./productTerms";

export function calculateProductValue(product:FinancialProduct,date:string){const terms=resolveProductTermsAtDate(product,product.termsChanges,date);const events=(product.events??[]).filter(event=>event.date<=date);if(terms.accountId){if(terms.type==="deposit"){const contributions=events.reduce((sum,event)=>sum+event.principalAmount,0);const interest=events.reduce((sum,event)=>sum+event.interestAmount,0);return{total:terms.principal+contributions+interest,interest,periods:events.length}}const principalPaid=events.reduce((sum,event)=>sum+event.principalAmount,0);const interest=events.reduce((sum,event)=>sum+event.interestAmount,0);return{total:Math.max(0,terms.principal-principalPaid),interest,periods:events.length}}
 const result=accrueByDay(product,date);return{total:result.total,interest:result.interest,periods:completedPeriods(terms.startDate,date,terms.interestFrequency)}}

/**
 * Forecast from a factual snapshot. It deliberately reuses accrueByDay instead
 * of treating manually accrued interest as a replacement for future accrual.
 */
export function projectDepositValue(product:FinancialProduct,asOfDate:string,date:string){
 const terms=resolveProductTermsAtDate(product,product.termsChanges,asOfDate),events=(product.events??[]).filter(event=>event.date<=asOfDate),current=calculateProductValue(product,asOfDate),own=terms.principal+events.reduce((sum,event)=>sum+event.principalAmount,0);
 if(date<=asOfDate)return{own,interest:Math.max(0,current.total-own),total:current.total};
 const snapshot:FinancialProduct={...product,...terms,principal:current.total,startDate:asOfDate,termsChanges:(product.termsChanges??[]).filter(change=>change.effectiveFrom>asOfDate)};
 const projected=accrueByDay(snapshot,date);return{own,interest:Math.max(0,projected.total-own),total:projected.total};
}

export function isActiveProduct(product:FinancialProduct){return !product.archived&&(product.recordStatus??"active")==="active"}

export function accrueByDay(product:FinancialProduct,date:string){const initial=resolveProductTermsAtDate(product,product.termsChanges,product.startDate);if(date<=initial.startDate)return{total:initial.principal,interest:0};let principal=initial.principal;let accrued=0;let cursor=parse(initial.startDate);const end=parse(date);while(cursor<end){const day=iso(cursor);const terms=resolveProductTermsAtDate(product,product.termsChanges,day);const rate=rateOn(product,day)/100/daysInYear(cursor.getFullYear());const interest=principal*rate;if(terms.capitalization==="simple")accrued+=interest;else if(terms.interestFrequency==="daily")principal+=interest;else{accrued+=interest;const tomorrow=nextDay(cursor);const capitalize=terms.interestFrequency==="monthly"?tomorrow.getMonth()!==cursor.getMonth():tomorrow.getFullYear()!==cursor.getFullYear();if(capitalize){principal+=accrued;accrued=0}}cursor=nextDay(cursor)}return{total:principal+accrued,interest:principal+accrued-initial.principal}}
export function outstandingPrincipal(product:FinancialProduct,date:string){const terms=resolveProductTermsAtDate(product,product.termsChanges,date);return Math.max(0,terms.principal-(product.events??[]).filter(event=>event.date<=date).reduce((sum,event)=>sum+(event.principalAmount??0),0))}
export function rateOn(product:FinancialProduct,date:string){const resolved=resolveProductTermsAtDate(product,product.termsChanges,date);const legacy=[...(product.rateHistory??[]),{date:product.startDate,annualRate:product.annualRate}].filter(item=>item.date<=date).sort((a,b)=>b.date.localeCompare(a.date))[0]?.annualRate??product.annualRate;return product.termsChanges?.some(change=>!change.cancelledAt&&change.effectiveFrom<=date&&change.patch.annualRate!==undefined)?resolved.annualRate:legacy}
function completedPeriods(from:string,to:string,frequency:InterestFrequency){const days=Math.max(0,Math.round((parse(to).getTime()-parse(from).getTime())/86400000));if(frequency==="daily")return days;if(frequency==="monthly"){const a=parse(from),b=parse(to);return Math.max(0,(b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth()-(b.getDate()<a.getDate()?1:0))}return Math.floor(days/365)}
function parse(value:string){return new Date(`${value}T00:00:00Z`)}function iso(value:Date){return value.toISOString().slice(0,10)}function nextDay(value:Date){const next=new Date(value);next.setUTCDate(next.getUTCDate()+1);return next}function daysInYear(year:number){return new Date(Date.UTC(year,1,29)).getUTCDate()===29?366:365}
