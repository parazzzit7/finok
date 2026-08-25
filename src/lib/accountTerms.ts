import type { Account, AccountBaseKind, AccountTerms, AccountTermsChange, AccountTermsPatch } from "./types";

const TERM_KEYS: Array<keyof AccountTerms> = [
  "annualRate", "interestFrequency", "capitalization", "creditLimit", "paymentAccountId",
  "paymentDate", "nextPaymentDate", "minimumPayment", "minimumBalance",
  "interestPayoutAccountId", "startDate", "endDate", "note", "creditCard",
  "gracePeriodRules", "withdrawalLimitRules", "loan", "installment", "creditStatus", "closedAt", "deposit", "savings"
];

const KIND_FIELDS: Record<AccountBaseKind, Array<keyof AccountTerms>> = {
  asset: [], credit_card: ["paymentAccountId","note","creditCard","gracePeriodRules","withdrawalLimitRules","creditStatus","closedAt"],
  loan: ["annualRate","paymentAccountId","nextPaymentDate","minimumPayment","startDate","endDate","note","loan","creditStatus","closedAt"],
  installment: ["annualRate","paymentAccountId","nextPaymentDate","minimumPayment","startDate","endDate","note","installment","creditStatus","closedAt"],
  savings: ["annualRate","interestFrequency","capitalization","minimumBalance","interestPayoutAccountId","startDate","note","savings"],
  deposit: ["annualRate","interestFrequency","capitalization","interestPayoutAccountId","startDate","endDate","note","deposit"],
  investment: [], wallet: [], other: []
};

export function accountBaseTerms(account: Pick<Account,"baseTerms">): AccountTerms { return {...(account.baseTerms ?? {})}; }
export function accountTermKeysForKind(kind: AccountBaseKind): Array<keyof AccountTerms> { return KIND_FIELDS[kind]; }

/** Pure, deterministic temporal resolver. Array order never affects the result. */
export function resolveAccountTermsAtDate(
  baseTerms: AccountTerms | undefined,
  changes: AccountTermsChange[] | undefined,
  date: string
): AccountTerms {
  const applicable=(changes??[])
    .filter(change=>change.status!=="cancelled"&&change.effectiveFrom<=date)
    .sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom)||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
  return applicable.reduce<AccountTerms>((resolved,change)=>{
    const next={...resolved,...change.patch,...(change.patch.creditCard?{creditCard:{...resolved.creditCard,...change.patch.creditCard}}:{})};
    for(const key of change.clear??[]) delete next[key];
    return next;
  },{...(baseTerms??{})});
}

export function nonEmptyAccountTermsPatch(patch: AccountTermsPatch, kind: AccountBaseKind): AccountTermsPatch {
  const allowed=new Set(accountTermKeysForKind(kind));
  return Object.fromEntries(TERM_KEYS.filter(key=>allowed.has(key)&&patch[key]!==undefined&&patch[key]!=="" ).map(key=>[key,patch[key]])) as AccountTermsPatch;
}

export function normalizeAccountTermsClear(clear: Array<keyof AccountTerms> | undefined, kind: AccountBaseKind) {
  const allowed=new Set(accountTermKeysForKind(kind));
  return [...new Set((clear??[]).filter(key=>allowed.has(key)))];
}

export function hasAccountTermsPatch(patch: AccountTermsPatch, clear: Array<keyof AccountTerms> = []) { return Object.keys(patch).length>0||clear.length>0; }

/** Computes one minimal, type-safe temporal version from the editor's full values. */
export function diffAccountTerms(kind: AccountBaseKind, before: AccountTerms, after: AccountTerms) {
  const patch: AccountTermsPatch = {};
  const clear: Array<keyof AccountTerms> = [];
  for (const key of accountTermKeysForKind(kind)) {
    const previous = before[key], next = after[key];
    if (termsEqual(previous, next)) continue;
    if (next === undefined) clear.push(key); else Object.assign(patch, {[key]: next});
  }
  return { patch, clear };
}

export function validateAccountTermsPatch(kind: AccountBaseKind, baseTerms: AccountTerms, patch: AccountTermsPatch, clear: Array<keyof AccountTerms> = []): string | undefined {
  if(!hasAccountTermsPatch(patch,clear)) return "Измените хотя бы одно условие";
  if(Object.keys(patch).some(key=>!accountTermKeysForKind(kind).includes(key as keyof AccountTerms))) return "Поле не относится к выбранному типу счёта";
  for(const key of clear) if(!accountTermKeysForKind(kind).includes(key)) return "Нельзя очистить это поле для выбранного типа счёта";
  for(const key of ["annualRate","creditLimit","minimumPayment","minimumBalance"] as const) if(patch[key]!==undefined&&(!Number.isFinite(patch[key])||patch[key]!<0)) return key==="annualRate"?"Ставка не может быть отрицательной":"Сумма не может быть отрицательной";
  if(patch.creditCard){const terms=patch.creditCard;if([terms.creditLimit,terms.annualRate,terms.minimumPaymentAmount,terms.minimumPaymentPercent].some(value=>value!==undefined&&(!Number.isFinite(value)||value<0)))return "Условия кредитной карты не могут быть отрицательными";if([terms.statementDay,terms.paymentDueDay].some(value=>value!==undefined&&(!Number.isInteger(value)||value<1||value>31)))return "День расчётного периода и платежа — от 1 до 31";}
  if(patch.loan){const terms=patch.loan;if([terms.principal,terms.annualRate,terms.plannedPaymentAmount].some(value=>value!==undefined&&(!Number.isFinite(value)||value<0)))return "Условия кредита не могут быть отрицательными";if(terms.termMonths!==undefined&&(!Number.isInteger(terms.termMonths)||terms.termMonths<1))return "Срок кредита укажите целым числом месяцев";}
  if(patch.installment){const terms=patch.installment;if([terms.originalAmount,terms.plannedPaymentAmount,terms.commissionFixed,terms.commissionPercent,terms.annualRate].some(value=>value!==undefined&&(!Number.isFinite(value)||value<0)))return "Условия рассрочки не могут быть отрицательными";if(terms.termCount!==undefined&&(!Number.isInteger(terms.termCount)||terms.termCount<1))return "Срок рассрочки укажите целым числом";}
  for(const terms of [patch.deposit,patch.savings])if(terms&&([terms.annualRate,terms.minimumBalance].some(value=>value!==undefined&&(!Number.isFinite(value)||value<0))||terms.tiers?.some(tier=>tier.fromAmount<0||(tier.toAmount!==undefined&&tier.toAmount<tier.fromAmount)||tier.annualRate<0)))return "Проверьте ставку, минимальный остаток и ступени";
  if(patch.gracePeriodRules?.some(rule=>!rule.id||!isCalendarDate(rule.effectiveFrom)||(rule.effectiveTo!==undefined&&!isCalendarDate(rule.effectiveTo))||(rule.durationDays!==undefined&&rule.durationDays<0)))return "Проверьте правила льготного периода";
  if(patch.withdrawalLimitRules?.some(rule=>!isCalendarDate(rule.effectiveFrom)||(rule.effectiveTo!==undefined&&!isCalendarDate(rule.effectiveTo))||rule.limitAmount<0||(rule.excessAnnualRate??0)<0||(rule.excessFeeFixed??0)<0||(rule.excessFeePercent??0)<0))return "Проверьте лимит снятия наличных";
  const cardLimit=patch.creditCard?.creditLimit??baseTerms.creditCard?.creditLimit;
  if(cardLimit!==undefined&&patch.withdrawalLimitRules?.some(rule=>rule.limitAmount>cardLimit))return "Лимит снятия наличных не может быть больше кредитного лимита";
  const start=clear.includes("startDate")?undefined:patch.startDate??baseTerms.startDate;
  const end=clear.includes("endDate")?undefined:patch.endDate??baseTerms.endDate;
  if(start&&!isCalendarDate(start)||end&&!isCalendarDate(end)||patch.paymentDate&&!isCalendarDate(patch.paymentDate)||patch.nextPaymentDate&&!isCalendarDate(patch.nextPaymentDate)) return "Укажите корректную дату";
  if(start&&end&&end<start) return "Дата окончания не может быть раньше даты начала";
  return undefined;
}

export function accountTermsChangeSummary(before: AccountTerms, after: AccountTerms) {
  const labels: Record<keyof AccountTerms,string>={annualRate:"ставка",interestFrequency:"начисление",capitalization:"капитализация",creditLimit:"кредитный лимит",paymentAccountId:"счёт оплаты",paymentDate:"дата платежа",nextPaymentDate:"следующий платёж",minimumPayment:"минимальный платёж",minimumBalance:"минимальный остаток",interestPayoutAccountId:"счёт выплаты процентов",startDate:"дата начала",endDate:"дата окончания",note:"примечание",creditCard:"условия карты",gracePeriodRules:"льготный период",withdrawalLimitRules:"лимит снятия",loan:"условия кредита",installment:"условия рассрочки",creditStatus:"статус",closedAt:"дата закрытия",deposit:"условия вклада",savings:"условия накопительного счёта"};
  return TERM_KEYS.filter(key=>before[key]!==after[key]).map(key=>({key,label:labels[key],before:formatTerm(key,before[key]),after:formatTerm(key,after[key])}));
}

export function accountTermsDisplayStatus(change:AccountTermsChange,date:string):AccountTermsChange["status"] { return change.status==="cancelled"?"cancelled":change.effectiveFrom>date?"scheduled":"active"; }

function formatTerm(key:keyof AccountTerms,value:AccountTerms[keyof AccountTerms]) { if(value===undefined)return "не задано";if(key==="annualRate")return `${value}%`;if(key==="capitalization")return value==="capitalized"?"С капитализацией":"Без капитализации";if(Array.isArray(value))return value.length?"настроено":"выключено";if(typeof value==="object")return "настроено";return String(value); }
function isCalendarDate(value:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(`${value}T00:00:00Z`);return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;}
function termsEqual(left: unknown, right: unknown) { return JSON.stringify(left) === JSON.stringify(right); }
