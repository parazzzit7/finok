import type { Account, AccountKind, AccountTerms, AccountTermsChange } from "./types";

const CREDIT_FIELDS=new Set<keyof AccountTerms>(["creditLimit","annualInterestRate","paymentAccountId","statementDay","mandatoryPaymentDay","statementDate","mandatoryPaymentDate","minimumPayment","graceEnabled","gracePeriodDays","graceStartDate","graceEndDate","gracePurchases","graceCashWithdrawals","graceTransfers","notifyBeforeGraceDays","notifyOnGraceEnd","notifyBeforePaymentDays","cashFreeLimit","cashFreeLimitPeriod","cashRuleStartDate","cashRuleEndDate","cashOverLimitRate","cashOverLimitFee","cashThresholdNotification","comment"]);
const INSTALLMENT_FIELDS=new Set<keyof AccountTerms>(["installmentAmount","installmentTerm","installmentTermUnit","installmentStartDate","installmentEndDate","installmentPayment","paymentFrequency","commission","annualInterestRate","interestAccrualPeriod","paymentAccountId","nextPaymentDate","comment"]);
const SAVINGS_FIELDS=new Set<keyof AccountTerms>(["annualInterestRate","savingsRateEffectiveFrom","savingsAccrualFrequency","savingsPayoutFrequency","savingsCapitalization","minimumBalance","interestPayoutAccountId","nextAccrualDate","comment"]);

export function nonEmptyAccountTermsPatch(patch:Partial<AccountTerms>){
  return Object.fromEntries(Object.entries(patch).filter(([,value])=>value!==undefined&&value!=="")) as Partial<AccountTerms>;
}

export function hasAccountTermsPatch(patch:Partial<AccountTerms>){return Object.keys(nonEmptyAccountTermsPatch(patch)).length>0}

export function validateAccountTermsPatch(kind:AccountKind,patch:Partial<AccountTerms>){
  const clean=nonEmptyAccountTermsPatch(patch);
  const allowed=kind==="credit"?CREDIT_FIELDS:kind==="installment"?INSTALLMENT_FIELDS:kind==="savings"?SAVINGS_FIELDS:new Set<keyof AccountTerms>(["comment"]);
  const invalid=Object.keys(clean).find(key=>!allowed.has(key as keyof AccountTerms));
  if(invalid)return{ok:false as const,error:"Поле не относится к выбранному типу счёта"};
  for(const key of ["creditLimit","annualInterestRate","minimumPayment","gracePeriodDays","cashFreeLimit","cashOverLimitRate","cashOverLimitFee","installmentAmount","installmentTerm","installmentPayment","commission","minimumBalance"] as const){
    const value=clean[key];if(typeof value==="number"&&(!Number.isFinite(value)||value<0))return{ok:false as const,error:"Числовые условия не могут быть отрицательными"};
  }
  for(const key of ["statementDay","mandatoryPaymentDay"] as const){const value=clean[key];if(value!==undefined&&(!Number.isInteger(value)||value<1||value>31))return{ok:false as const,error:"День месяца должен быть от 1 до 31"}}
  if(clean.installmentStartDate&&clean.installmentEndDate&&clean.installmentEndDate<clean.installmentStartDate)return{ok:false as const,error:"Дата окончания не может быть раньше даты начала"};
  if(clean.graceStartDate&&clean.graceEndDate&&clean.graceEndDate<clean.graceStartDate)return{ok:false as const,error:"Конец льготного периода не может быть раньше начала"};
  return{ok:true as const,patch:clean};
}

export function resolveAccountTermsAtDate(account:Pick<Account,"baseTerms"|"termsChanges">,changes:AccountTermsChange[]|undefined,date:string):AccountTerms{
  const resolved:{[K in keyof AccountTerms]?:AccountTerms[K]}={...(account.baseTerms??{})};
  [...(changes??account.termsChanges??[])]
    .filter(change=>!change.cancelledAt&&change.effectiveFrom<=date)
    .sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom)||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id))
    .forEach(change=>Object.assign(resolved,nonEmptyAccountTermsPatch(change.patch)));
  return resolved as AccountTerms;
}

export function accountTermsChangeStatus(change:AccountTermsChange,date:string){return change.cancelledAt?"cancelled" as const:change.effectiveFrom>date?"scheduled" as const:"active" as const}
