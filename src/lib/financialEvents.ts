import type {Account, FinancialEvent, Transaction, UserFinancialEvent} from "./types";
import {resolveAccountTermsAtDate} from "./accountTerms";
import {creditCardSnapshot, generatePlannedPayments, getGracePeriodState} from "./creditMath";
import {calculateInterestAccruals} from "./savingsMath";

export function generateFinancialEvents(accounts:Account[],transactions:Transaction[],today:string,horizonDays=90,balances:Record<string,number>={}):FinancialEvent[]{
  const end=addDays(today,horizonDays),events:FinancialEvent[]=[];
  for(const account of accounts.filter(item=>!item.archived)){
    const terms=resolveAccountTermsAtDate(account.baseTerms,account.termsChanges,today);
    if(account.baseKind==="loan"||account.baseKind==="installment"){
      for(const payment of generatePlannedPayments(account,transactions,today,24).filter(item=>item.dueDate<=end)){
        events.push(makeEvent(account.id,account.baseKind==="loan"?"credit_payment":"installment_payment",payment.dueDate,today,payment.plannedAmount,account.name,payment.status));
      }
    }
    if(account.baseKind==="credit_card"){
      const card=creditCardSnapshot(balances[account.id]??account.initialBalance,terms,today);
      if(card.nextPaymentDate&&card.nextPaymentDate<=end)events.push(makeEvent(account.id,"credit_payment",card.nextPaymentDate,today,card.minimumPayment,account.name));
      const grace=getGracePeriodState(account,transactions,today,balances[account.id]??account.initialBalance,accounts);
      if(grace&&grace.endDate>=today&&grace.endDate<=end)events.push(makeEvent(account.id,"grace_period_end",grace.endDate,today,undefined,account.name));
      for(const [index,rule] of (terms.withdrawalLimitRules??[]).entries()){
        const date=nextWithdrawalReset(rule.period,today,terms.creditCard?.statementDay);
        if(rule.effectiveFrom<=date&&(!rule.effectiveTo||rule.effectiveTo>=date)&&date<=end)events.push(makeEvent(account.id,"withdrawal_limit_reset",date,today,rule.limitAmount,account.name,"planned",`Правило ${index+1} · лимит ${rule.limitAmount}`));
      }
    }
    if(account.baseKind==="deposit"&&terms.deposit?.endDate&&terms.deposit.endDate>=today&&terms.deposit.endDate<=end){
      events.push(makeEvent(account.id,"deposit_maturity",terms.deposit.endDate,today,undefined,account.name));
    }
    if(account.baseKind==="deposit"||account.baseKind==="savings"){
      for(const accrual of calculateInterestAccruals(account,transactions,today,end))events.push(makeEvent(account.id,"interest_payout",accrual.periodEnd,today,accrual.calculatedAmount,account.name,accrual.status));
    }
    for(const change of account.termsChanges??[]){
      if(change.status!=="cancelled"&&change.effectiveFrom>=today&&change.effectiveFrom<=end){
        const fields=Object.keys(change.patch).join(", ");
        events.push(makeEvent(account.id,"rate_change",change.effectiveFrom,today,undefined,account.name,"planned",fields?`Изменятся: ${fields}`:undefined));
      }
    }
  }
  return dedupeEvents(events);
}

export function unifiedFinancialEvents(generated:FinancialEvent[],manual:UserFinancialEvent[],today:string):FinancialEvent[]{
  const converted=manual.map(item=>makeEvent(item.id,"manual",item.date,today,undefined,item.name,item.status==="archived"?"cancelled":"planned",item.description,false));
  return dedupeEvents([...generated,...converted]);
}

export function dedupeEvents(events:FinancialEvent[]):FinancialEvent[]{
  return [...new Map(events.map(item=>[item.deduplicationKey,item])).values()].sort((a,b)=>a.date.localeCompare(b.date)||a.deduplicationKey.localeCompare(b.deduplicationKey));
}

function makeEvent(sourceId:string,sourceType:FinancialEvent["sourceType"],date:string,today:string,amount:number|undefined,name:string,sourceStatus:string="planned",description?:string,generated=true):FinancialEvent{
  const key=`${sourceType}:${sourceId}:${date}`;
  const status:FinancialEvent["status"]=sourceStatus==="paid"||sourceStatus==="confirmed"?"completed":sourceStatus==="cancelled"?"cancelled":sourceStatus==="overdue"||date<today?"overdue":date===today?"due":"upcoming";
  return{id:key,sourceType,sourceId,date,amount,title:eventTitle(sourceType,name),description,status,deduplicationKey:key,generated};
}

function eventTitle(type:FinancialEvent["sourceType"],name:string){
  if(type==="deposit_maturity")return`Окончание вклада: ${name}`;
  if(type==="grace_period_end")return`Конец грейса: ${name}`;
  if(type==="interest_payout")return`Начисление процентов: ${name}`;
  if(type==="rate_change")return`Изменение условий: ${name}`;
  if(type==="withdrawal_limit_reset")return`Сброс лимита снятия: ${name}`;
  if(type==="manual")return name;
  return`Платёж: ${name}`;
}

function nextWithdrawalReset(period:"day"|"month"|"statement_period",today:string,statementDay?:number){
  if(period==="day")return addDays(today,1);
  const date=new Date(`${today}T00:00:00Z`);
  if(period==="month"){date.setUTCMonth(date.getUTCMonth()+1,1);return date.toISOString().slice(0,10)}
  const day=Math.min(28,Math.max(1,statementDay??1));date.setUTCDate(day);if(date.toISOString().slice(0,10)<=today)date.setUTCMonth(date.getUTCMonth()+1);return date.toISOString().slice(0,10);
}

function addDays(value:string,days:number){const date=new Date(`${value}T00:00:00Z`);date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10)}
