import type { Account, AccountBaseKind, AccountTerms, AccountTermsChange, AccountTermsPatch } from "./types";

const TERM_KEYS: Array<keyof AccountTerms> = [
  "annualRate", "interestFrequency", "capitalization", "creditLimit", "paymentAccountId",
  "paymentDate", "nextPaymentDate", "minimumPayment", "minimumBalance",
  "interestPayoutAccountId", "startDate", "endDate", "note"
];

const KIND_FIELDS: Record<AccountBaseKind, Array<keyof AccountTerms>> = {
  asset: [], credit_card: ["annualRate","creditLimit","paymentAccountId","paymentDate","minimumPayment","note"],
  loan: ["annualRate","paymentAccountId","nextPaymentDate","minimumPayment","startDate","endDate","note"],
  installment: ["annualRate","paymentAccountId","nextPaymentDate","minimumPayment","startDate","endDate","note"],
  savings: ["annualRate","interestFrequency","capitalization","minimumBalance","interestPayoutAccountId","startDate","note"],
  deposit: ["annualRate","interestFrequency","capitalization","interestPayoutAccountId","startDate","endDate","note"],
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
    const next={...resolved,...change.patch};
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

export function validateAccountTermsPatch(kind: AccountBaseKind, baseTerms: AccountTerms, patch: AccountTermsPatch, clear: Array<keyof AccountTerms> = []): string | undefined {
  if(!hasAccountTermsPatch(patch,clear)) return "Измените хотя бы одно условие";
  if(Object.keys(patch).some(key=>!accountTermKeysForKind(kind).includes(key as keyof AccountTerms))) return "Поле не относится к выбранному типу счёта";
  for(const key of clear) if(!accountTermKeysForKind(kind).includes(key)) return "Нельзя очистить это поле для выбранного типа счёта";
  for(const key of ["annualRate","creditLimit","minimumPayment","minimumBalance"] as const) if(patch[key]!==undefined&&(!Number.isFinite(patch[key])||patch[key]!<0)) return key==="annualRate"?"Ставка не может быть отрицательной":"Сумма не может быть отрицательной";
  const start=clear.includes("startDate")?undefined:patch.startDate??baseTerms.startDate;
  const end=clear.includes("endDate")?undefined:patch.endDate??baseTerms.endDate;
  if(start&&!isCalendarDate(start)||end&&!isCalendarDate(end)||patch.paymentDate&&!isCalendarDate(patch.paymentDate)||patch.nextPaymentDate&&!isCalendarDate(patch.nextPaymentDate)) return "Укажите корректную дату";
  if(start&&end&&end<start) return "Дата окончания не может быть раньше даты начала";
  return undefined;
}

export function accountTermsChangeSummary(before: AccountTerms, after: AccountTerms) {
  const labels: Record<keyof AccountTerms,string>={annualRate:"ставка",interestFrequency:"начисление",capitalization:"капитализация",creditLimit:"кредитный лимит",paymentAccountId:"счёт оплаты",paymentDate:"дата платежа",nextPaymentDate:"следующий платёж",minimumPayment:"минимальный платёж",minimumBalance:"минимальный остаток",interestPayoutAccountId:"счёт выплаты процентов",startDate:"дата начала",endDate:"дата окончания",note:"примечание"};
  return TERM_KEYS.filter(key=>before[key]!==after[key]).map(key=>({key,label:labels[key],before:formatTerm(key,before[key]),after:formatTerm(key,after[key])}));
}

export function accountTermsDisplayStatus(change:AccountTermsChange,date:string):AccountTermsChange["status"] { return change.status==="cancelled"?"cancelled":change.effectiveFrom>date?"scheduled":"active"; }

function formatTerm(key:keyof AccountTerms,value:AccountTerms[keyof AccountTerms]) { if(value===undefined)return "не задано";if(key==="annualRate")return `${value}%`;if(key==="capitalization")return value==="capitalized"?"С капитализацией":"Без капитализации";return String(value); }
function isCalendarDate(value:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(`${value}T00:00:00Z`);return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;}
