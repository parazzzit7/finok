import type {Account, AccountTerms, GracePeriodRule, InstallmentTerms, LoanTerms, PlannedPayment, Transaction, WithdrawalLimitRule} from "./types";
import {resolveAccountTermsAtDate} from "./accountTerms";
import {canonicalAccountType} from "./accountTypes";

const DAY=86_400_000;
const iso=(date:Date)=>date.toISOString().slice(0,10);
const date=(value:string)=>new Date(`${value}T00:00:00Z`);
const addDays=(value:string,days:number)=>iso(new Date(date(value).getTime()+days*DAY));
const addMonths=(value:string,months:number)=>{const next=date(value);next.setUTCMonth(next.getUTCMonth()+months);return iso(next)};

export type LoanScheduleInput={principal:number;annualRate:number;termMonths:number;paymentType:"annuity"|"differentiated"|"manual";startDate:string;firstPaymentDate?:string;commission?:number;commissionType?:"fixed"|"percent";plannedPaymentAmount?:number};
export type LoanSchedulePayment={index:number;date:string;payment:number;principal:number;interest:number;remainingPrincipal:number};
export type LoanSchedule={payments:LoanSchedulePayment[];monthlyPayment:number;firstPayment:number;lastPayment:number;totalPayments:number;overpayment:number;endDate:string;formula:string};

/** Deterministic planning schedule. It is not a bank statement and does not mutate account data. */
export function calculateLoanSchedule(input:LoanScheduleInput):LoanSchedule{
  const principal=Math.max(0,input.principal),months=Math.max(1,Math.trunc(input.termMonths)),annualRate=Math.max(0,input.annualRate),monthlyRate=annualRate/1200,rawCommission=Math.max(0,input.commission??0),commission=input.commissionType==="percent"?principal*rawCommission/100:rawCommission,payments:LoanSchedulePayment[]=[];
  const annuity=monthlyRate===0?principal/months:principal*monthlyRate*Math.pow(1+monthlyRate,months)/(Math.pow(1+monthlyRate,months)-1);
  const manual=Math.max(0,input.plannedPaymentAmount??0);let remaining=principal;
  for(let index=1;index<=months;index++){
    const interest=remaining*monthlyRate;
    const principalPart=input.paymentType==="differentiated"?principal/months:input.paymentType==="manual"?Math.max(0,Math.min(remaining,manual-interest)):Math.max(0,Math.min(remaining,annuity-interest));
    const payment=input.paymentType==="differentiated"?principalPart+interest:input.paymentType==="manual"?Math.min(remaining+interest,manual):index===months?remaining+interest:annuity;
    remaining=Math.max(0,remaining-principalPart);
    payments.push({index,date:input.firstPaymentDate?addMonthsClamped(input.firstPaymentDate,index-1):addMonthsClamped(input.startDate,index),payment,principal:principalPart,interest,remainingPrincipal:remaining});
  }
  const firstPayment=payments[0]?.payment??0,lastPayment=payments.at(-1)?.payment??0,totalPayments=payments.reduce((sum,item)=>sum+item.payment,0)+commission;
  return{payments,monthlyPayment:input.paymentType==="differentiated"?(firstPayment+lastPayment)/2:firstPayment,firstPayment,lastPayment,totalPayments,overpayment:Math.max(0,totalPayments-principal),endDate:payments.at(-1)?.date??input.startDate,formula:input.paymentType==="annuity"?"A = P × r × (1 + r)^n / ((1 + r)^n − 1)":input.paymentType==="differentiated"?"Платёж = P / n + остаток долга × r":"Платёж задан пользователем; остаток рассчитывается по периодам"};
}

export function creditCardSnapshot(balance:number,terms:AccountTerms,today:string){
  const card=terms.creditCard??{};const debt=Math.max(0,-balance),positiveBalance=Math.max(0,balance),limit=card.creditLimit??terms.creditLimit??0;
  const minimumByPercent=card.minimumPaymentPercent===undefined?0:debt*card.minimumPaymentPercent/100;
  const minimumPayment=Math.max(card.minimumPaymentAmount??terms.minimumPayment??0,minimumByPercent);
  const nextPaymentDate=card.paymentDueDay?nextDayOfMonth(today,card.paymentDueDay):terms.paymentDate;
  return {debt,positiveBalance,creditLimit:limit,availableCredit:Math.max(0,limit-debt+positiveBalance),minimumPayment:Math.min(debt,minimumPayment),nextPaymentDate};
}

export function graceApplies(rule:GracePeriodRule,kind:"purchase"|"transfer"|"cash_withdrawal",on:string){
  if(on<rule.effectiveFrom||(rule.effectiveTo!==undefined&&on>rule.effectiveTo))return false;
  if(rule.startDate&&on<rule.startDate||rule.endDate&&on>rule.endDate)return false;
  return kind==="purchase"?rule.appliesToPurchases:kind==="transfer"?rule.appliesToTransfers:rule.appliesToCashWithdrawals;
}

export function graceEnd(rule:GracePeriodRule,from:string){return rule.endDate??(rule.durationDays===undefined?undefined:addDays(rule.startDate??from,rule.durationDays));}

/** Cash withdrawal is a transfer from a credit card to a system cash account, never a name match. */
export function isCreditCardCashWithdrawal(transaction:Transaction,accounts:Account[],creditAccountId?:string){
  if(transaction.type!=="transfer")return false;
  const sourceId=transaction.parts?.find(part=>part.direction==="out")?.accountId??transaction.accountId;
  const destinationId=transaction.parts?.find(part=>part.direction==="in")?.accountId??transaction.destinationAccountId;
  const source=accounts.find(account=>account.id===sourceId),destination=accounts.find(account=>account.id===destinationId);
  return Boolean(source&&destination&&(creditAccountId===undefined||source.id===creditAccountId)&&source.baseKind==="credit_card"&&canonicalAccountType(destination.type)==="cash");
}

export function withdrawalUsage(transactions:Transaction[],accounts:Account[],accountId:string,rule:WithdrawalLimitRule,on:string){
  const range=withdrawalRange(rule,on);const used=transactions.filter(tx=>(isCreditCardCashWithdrawal(tx,accounts,accountId)||tx.cashWithdrawal===true)&&tx.date>=range.from&&tx.date<=range.to&&tx.recordStatus!=="cancelled").reduce((sum,tx)=>sum+creditCardOutgoingAmount(tx,accountId),0);
  return {used,remaining:Math.max(0,rule.limitAmount-used),exceeded:Math.max(0,used-rule.limitAmount),range};
}

export function withdrawalRange(rule:WithdrawalLimitRule,on:string){
  if(rule.period==="day")return{from:on,to:on};
  if(rule.period==="month")return{from:`${on.slice(0,7)}-01`,to:iso(new Date(Date.UTC(Number(on.slice(0,4)),Number(on.slice(5,7)),0)))};
  const start=rule.effectiveFrom;const months=Math.max(0,(date(on).getUTCFullYear()-date(start).getUTCFullYear())*12+date(on).getUTCMonth()-date(start).getUTCMonth());return{from:addMonths(start,months),to:addDays(addMonths(start,months+1),-1)};
}

export function generatePlannedPayments(account:Account,transactions:Transaction[],from:string,count=24):PlannedPayment[]{
  const terms=resolveAccountTermsAtDate(account.baseTerms,account.termsChanges,from);if(account.baseKind!=="loan"&&account.baseKind!=="installment")return[];
  const model=account.baseKind==="loan"?terms.loan:terms.installment;if(!model)return[];
  const frequency=account.baseKind==="loan"?(model as LoanTerms).paymentFrequency??"monthly":(model as InstallmentTerms).paymentFrequency??"monthly";
  const start=(account.baseKind==="loan"?(model as LoanTerms).firstPaymentDate:(model as InstallmentTerms).nextPaymentDate)??model.startDate??from;
  const periods=account.baseKind==="loan"?(model as LoanTerms).termMonths??count:(model as InstallmentTerms).termCount??count;
  const amount=plannedAmount(model,account.baseKind);const output:PlannedPayment[]=[];
  for(let index=0;index<Math.min(periods,count);index++){const dueDate=frequency==="weekly"?addDays(start,index*7):addMonthsClamped(start,index);const id=`planned:${account.id}:${dueDate}`;const linked=transactions.filter(tx=>tx.plannedPaymentId===id&&tx.recordStatus!=="cancelled");const paid=linked.reduce((sum,tx)=>sum+Math.abs(tx.amount),0);output.push({id,accountId:account.id,dueDate,plannedAmount:amount,paidAmount:paid,linkedTransactionIds:linked.map(tx=>tx.id),status:paymentStatus(amount,paid,dueDate,from),generatedFromTermsVersion:termsVersion(account,dueDate)});}
  return output;
}

export function paymentStatus(planned:number,paid:number,dueDate:string,today:string):PlannedPayment["status"]{if(paid>=planned&&planned>0)return"paid";if(paid>0)return"partial";return dueDate<today?"overdue":"planned"}

export function loanPaymentPreview(balance:number,terms:LoanTerms){return calculateLoanSchedule({principal:Math.abs(balance),annualRate:terms.annualRate??0,termMonths:terms.termMonths??12,paymentType:terms.paymentType??"annuity",startDate:terms.startDate??"2000-01-01",plannedPaymentAmount:terms.plannedPaymentAmount}).monthlyPayment}
export function installmentWarning(terms:InstallmentTerms){if(!terms.originalAmount||!terms.plannedPaymentAmount||!terms.termCount)return undefined;const expected=terms.originalAmount+(terms.commissionFixed??0)+terms.originalAmount*(terms.commissionPercent??0)/100;const planned=terms.plannedPaymentAmount*terms.termCount;return Math.abs(planned-expected)>Math.max(1,expected*.01)?`Контрольная сумма: ${planned.toFixed(2)} отличается от ${expected.toFixed(2)}.`:undefined}
export function earlyRepaymentPreview(account:Account,transactions:Transaction[],amount:number,on:string){const schedule=generatePlannedPayments(account,transactions,on);const remaining=Math.max(0,schedule.reduce((sum,item)=>sum+Math.max(0,item.plannedAmount-item.paidAmount),0)-amount);return{amount,date:on,remainingForecast:remaining,affectedPaymentIds:schedule.filter(item=>item.dueDate>=on).map(item=>item.id)};}
export function getGracePeriodState(account:Account,transactions:Transaction[],today:string,balance:number,accounts:Account[]=[]){
  if(account.baseKind!=="credit_card"||balance>=0)return undefined;
  const candidates=transactions.filter(tx=>tx.recordStatus!=="cancelled"&&tx.date<=today&&creditCardOutgoingAmount(tx,account.id)>0).flatMap(tx=>{
    const terms=resolveAccountTermsAtDate(account.baseTerms,account.termsChanges,tx.date);
    const kind=isCreditCardCashWithdrawal(tx,accounts,account.id)||tx.cashWithdrawal===true?"cash_withdrawal":tx.type==="transfer"?"transfer":"purchase";
    return (terms.gracePeriodRules??[]).filter(rule=>graceApplies(rule,kind,tx.date)).map(rule=>({end:graceEnd(rule,tx.date),rule,transactionDate:tx.date}));
  }).filter((item):item is {end:string;rule:GracePeriodRule;transactionDate:string}=>Boolean(item.end));
  const active=candidates.filter(item=>item.end>=today).sort((a,b)=>a.end.localeCompare(b.end)||a.transactionDate.localeCompare(b.transactionDate))[0];
  return active?{endDate:active.end,daysRemaining:daysUntil(today,active.end),rule:active.rule,transactionDate:active.transactionDate}:undefined;
}

export function validateCreditCardOperation(accounts:Account[],transactions:Transaction[],candidate:Transaction){
  const affected=accounts.filter(account=>account.baseKind==="credit_card");
  for(const account of affected){
    const outgoing=creditCardOutgoingAmount(candidate,account.id);if(outgoing<=0)continue;
    const balance=creditCardBalance(account,transactions);const after=balance-outgoing;
    const terms=resolveAccountTermsAtDate(account.baseTerms,account.termsChanges,candidate.date);
    const snapshot=creditCardSnapshot(after,terms,candidate.date);
    if(terms.creditCard?.creditLimit!==undefined&&snapshot.debt>snapshot.creditLimit+0.000001)return{ok:false as const,error:`Недостаточно доступного кредитного лимита. Доступно: ${snapshot.availableCredit.toFixed(2)}. Операция: ${outgoing.toFixed(2)}.`,accountId:account.id};
    if(isCreditCardCashWithdrawal(candidate,accounts,account.id))for(const rule of terms.withdrawalLimitRules??[]){
      if(rule.effectiveFrom>candidate.date||(rule.effectiveTo&&rule.effectiveTo<candidate.date))continue;
      const usage=withdrawalUsage(transactions,accounts,account.id,rule,candidate.date);
      if(outgoing>usage.remaining+0.000001)return{ok:false as const,error:`Превышен доступный лимит снятия наличных. Доступно: ${usage.remaining.toFixed(2)}. Операция: ${outgoing.toFixed(2)}.`,accountId:account.id};
    }
  }
  return{ok:true as const};
}

export function creditCardOutgoingAmount(transaction:Transaction,accountId:string){
  if(transaction.parts?.length)return transaction.parts.filter(part=>part.accountId===accountId&&part.direction==="out").reduce((sum,part)=>sum+Math.abs(part.amount),0);
  return transaction.accountId===accountId&&transaction.type!=="income"&&transaction.type!=="reimbursement"?Math.abs(transaction.amount):0;
}
function creditCardBalance(account:Account,transactions:Transaction[]){
  return transactions.filter(tx=>tx.recordStatus!=="cancelled").reduce<number>((balance,tx)=>{
    const parts:Array<{accountId:string;amount:number;direction:"in"|"out"}>=tx.parts?.length
      ?tx.parts
      :[{accountId:tx.accountId,amount:tx.amount,direction:tx.type==="income"||tx.type==="reimbursement"?"in":"out"},...(tx.type==="transfer"&&tx.destinationAccountId?[{accountId:tx.destinationAccountId,amount:tx.amount,direction:"in" as const}]:[])];
    return parts.reduce<number>((value,part)=>part.accountId===account.id?value+(part.direction==="in"?part.amount:-part.amount):value,balance);
  },account.initialBalance);
}
export function creditWarnings(account:Account,balance:number,transactions:Transaction[],today:string,accounts:Account[]=[]){const terms=resolveAccountTermsAtDate(account.baseTerms,account.termsChanges,today),warnings:string[]=[];if(account.baseKind==="credit_card"){const card=creditCardSnapshot(balance,terms,today);if(card.nextPaymentDate&&card.debt>0&&daysUntil(today,card.nextPaymentDate)<=3)warnings.push(card.nextPaymentDate<today?"Платёж по карте просрочен":`Платёж по карте — ${card.nextPaymentDate}`);const grace=getGracePeriodState(account,transactions,today,balance,accounts);if(grace&&grace.daysRemaining<=Math.max(...(grace.rule.reminderDaysBefore??[3])))warnings.push(`Льготный период заканчивается ${grace.endDate}.`);for(const rule of terms.withdrawalLimitRules??[]){const usage=withdrawalUsage(transactions,accounts,account.id,rule,today);if(rule.warningThresholdPercent!==undefined&&usage.used>=rule.limitAmount*rule.warningThresholdPercent/100)warnings.push(`Лимит снятия: использовано ${usage.used} из ${rule.limitAmount}`)}}return warnings;}
function plannedAmount(model:LoanTerms|InstallmentTerms,kind:"loan"|"installment"){if(model.plannedPaymentAmount!==undefined)return model.plannedPaymentAmount;if(kind==="loan"){const loan=model as LoanTerms;return loanPaymentPreview(loan.principal??0,loan)}const installment=model as InstallmentTerms;return installment.termCount?(installment.originalAmount??0)/installment.termCount:0}
function termsVersion(account:Account,on:string){return [...(account.termsChanges??[])].filter(item=>item.status!=="cancelled"&&item.effectiveFrom<=on).sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom)||a.createdAt.localeCompare(b.createdAt)).at(-1)?.id}
function nextDayOfMonth(today:string,day:number){const d=date(today);d.setUTCDate(Math.min(day,daysInMonth(d.getUTCFullYear(),d.getUTCMonth()+1)));if(iso(d)<today)d.setUTCMonth(d.getUTCMonth()+1),d.setUTCDate(Math.min(day,daysInMonth(d.getUTCFullYear(),d.getUTCMonth()+1)));return iso(d)}
function daysInMonth(year:number,month:number){return new Date(Date.UTC(year,month,0)).getUTCDate()}
function daysUntil(from:string,to:string){return Math.round((date(to).getTime()-date(from).getTime())/DAY)}
function addMonthsClamped(value:string,months:number){const next=date(value),day=next.getUTCDate();next.setUTCDate(1);next.setUTCMonth(next.getUTCMonth()+months);next.setUTCDate(Math.min(day,daysInMonth(next.getUTCFullYear(),next.getUTCMonth()+1)));return iso(next)}
