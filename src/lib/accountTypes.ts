import type { Account, AccountBaseKind, AccountPurpose, AccountSubtype, AccountTerms, AccountTermsChange, AccountType, AccountTypeDefinition } from "./types";
import { todayDateOnly } from "./dateOnly";

export type CanonicalAccountType = Exclude<AccountType,"debit"|"credit"|"savings"|"investment">;

/** Legacy import choices remain a compatibility adapter; persisted semantics are migrated to baseKind. */
export const ACCOUNT_TYPE_GROUPS:Array<{id:string;label:string;description:string;options:Array<{value:CanonicalAccountType;label:string;description:string;subtype?:AccountSubtype;purpose?:AccountPurpose}>}>=[
  {id:"asset",label:"Дебетовые счета",description:"Доступные средства",options:[{value:"cash",label:"Наличные",description:"Кошелёк или касса"},{value:"debit_card",label:"Дебетовая карта",description:"Карта в пределах остатка"},{value:"bank_account",label:"Банковский счёт",description:"Счёт без обязательной карты"}]},
  {id:"savings",label:"Накопления",description:"Сбережения",options:[{value:"savings_account",label:"Накопительный счёт",description:"Свободные накопления"},{value:"deposit",label:"Вклад",description:"Срочное размещение"}]},
  {id:"credit",label:"Кредиты",description:"Обязательства",options:[{value:"credit_card",label:"Кредитная карта",description:"Возобновляемый лимит"},{value:"loan",label:"Кредит",description:"Кредитное обязательство"},{value:"loan",label:"Рассрочка",description:"Оплата частями",subtype:"installment"}]},
  {id:"investment",label:"Инвестиции",description:"Инвестиционные активы",options:[{value:"brokerage",label:"Брокерский счёт",description:"Ценные бумаги",purpose:"investment"},{value:"crypto_wallet",label:"Криптокошелёк",description:"Криптоактивы",purpose:"investment"}]},
  {id:"wallet",label:"Электронные кошельки",description:"Платёжные сервисы",options:[{value:"electronic_wallet",label:"Электронный кошелёк",description:"Платёжный сервис"}]},
  {id:"other",label:"Другой",description:"Неизвестный тип",options:[{value:"other",label:"Другой счёт",description:"Без точного типа"}]},
];

const SYSTEM_CREATED_AT = "2026-08-10T00:00:00.000Z";

export const DEFAULT_ACCOUNT_TYPE_DEFINITIONS: AccountTypeDefinition[] = [
  system("system:asset", "Дебетовый счёт", "💳", "asset", 0, "Карта, банковский счёт или доступные деньги"),
  system("system:savings", "Накопительный счёт", "💰", "savings", 1, "Свободные накопления"),
  system("system:credit-card", "Кредитная карта", "💳", "credit_card", 2, "Возобновляемый кредитный счёт"),
  system("system:loan", "Кредит", "🏦", "loan", 3, "Кредитное обязательство"),
  system("system:installment", "Рассрочка", "🗓️", "installment", 4, "Оплата частями"),
  system("system:deposit", "Вклад", "🏛️", "deposit", 5, "Срочное размещение средств"),
  system("system:investment", "Инвестиционный счёт", "📈", "investment", 6, "Брокерский счёт или портфель"),
  system("system:wallet", "Электронный кошелёк", "👛", "wallet", 7),
  system("system:other", "Другой тип", "◌", "other", 8, "Выберите пользовательский тип или создайте новый"),
];

const OLD_DEFINITION_IDS: Record<string,string> = {
  "builtin:debit":"system:asset", "builtin:savings":"system:savings",
  "builtin:credit-card":"system:credit-card", "builtin:installment":"system:installment",
  "builtin:investment":"system:investment", "builtin:wallet":"system:wallet",
  "builtin:other":"system:other", "builtin:cash":"system:asset",
};

export function accountBaseKindFromLegacy(type:AccountType|undefined, subtype?:AccountSubtype):AccountBaseKind {
  const value = canonicalAccountType(type);
  if (value === "credit_card") return "credit_card";
  if (value === "loan") return subtype === "installment" ? "installment" : "loan";
  if (value === "savings_account") return "savings";
  if (value === "deposit") return "deposit";
  if (value === "brokerage" || value === "crypto_wallet") return "investment";
  if (value === "electronic_wallet") return "wallet";
  if (value === "other") return "other";
  if (value === "cash" || value === "debit_card" || value === "bank_account") return "asset";
  return "other";
}

export function defaultDefinitionId(type:AccountType|undefined, subtype?:AccountSubtype) {
  const value = canonicalAccountType(type);
  if (value === "cash" || value === "bank_account" || value === "debit_card") return "system:asset";
  const kind = accountBaseKindFromLegacy(type, subtype);
  return `system:${kind === "credit_card" ? "credit-card" : kind}`;
}

export function normalizeAccountTypeDefinitions(value:AccountTypeDefinition[]|undefined):AccountTypeDefinition[] {
  const now = SYSTEM_CREATED_AT;
  const incoming = (value ?? []).map((item,index) => {
    const old = item as unknown as AccountTypeDefinition & {enabled?:boolean;custom?:boolean;order?:number};
    const id = OLD_DEFINITION_IDS[old.id] ?? old.id;
    const legacyKind = (item as unknown as {baseKind?:string}).baseKind;
    const baseKind:AccountBaseKind = legacyKind === "credit" ? (id.includes("installment") ? "installment" : "credit_card") : old.baseKind;
    const fieldSchema=old.fieldSchema?.map((field,fieldIndex)=>{const raw=field as unknown as {id:string;key?:string;label:string;type:string;required?:boolean;defaultValue?:unknown;options?:unknown[];validation?:{min?:number;max?:number;pattern?:string}};const type=raw.type==="recurrence"?"text":raw.type;const key=raw.key??String(raw.id||`field_${fieldIndex}`).replace(/[^a-zA-Z0-9_-]/g,"_");const options=raw.options?.map(option=>typeof option==="string"?{value:option,label:option}:option as {value:string;label:string});return options?{...raw,key,type,options}:{...raw,key,type}}) as AccountTypeDefinition["fieldSchema"];
    return {...old,id,baseKind,fieldSchema,isSystem:old.isSystem ?? !old.custom,isEnabled:old.isEnabled ?? old.enabled ?? true,sortOrder:old.sortOrder ?? old.order ?? index,createdAt:old.createdAt ?? now,updatedAt:old.updatedAt ?? now};
  });
  const byId = new Map(incoming.map(item=>[item.id,item]));
  const systemDefinitions = DEFAULT_ACCOUNT_TYPE_DEFINITIONS.map(item=>({...item,...byId.get(item.id),id:item.id,isSystem:true,baseKind:item.baseKind}));
  const custom = incoming.filter(item=>!item.isSystem&&!DEFAULT_ACCOUNT_TYPE_DEFINITIONS.some(def=>def.id===item.id));
  return [...systemDefinitions,...custom].sort((a,b)=>a.sortOrder-b.sortOrder || a.id.localeCompare(b.id));
}

export function availableAccountTypeDefinitions(definitions:AccountTypeDefinition[]) {
  return definitions.filter(item=>item.isEnabled).sort((a,b)=>a.sortOrder-b.sortOrder);
}

export function definitionForAccount(account:Pick<Account,"type"|"subtype"|"baseKind"|"accountTypeDefinitionId">,definitions:AccountTypeDefinition[]) {
  const normalizedId = account.accountTypeDefinitionId ? (OLD_DEFINITION_IDS[account.accountTypeDefinitionId] ?? account.accountTypeDefinitionId) : undefined;
  return definitions.find(item=>item.id===normalizedId) ?? definitions.find(item=>item.id===defaultDefinitionId(account.type,account.subtype)) ?? definitions.find(item=>item.baseKind===(account.baseKind??accountBaseKindFromLegacy(account.type,account.subtype)));
}

export function legacyTypeForBaseKind(kind:AccountBaseKind,definitionId?:string):Pick<Account,"type"|"subtype"|"purpose"> {
  if (definitionId === "legacy:cash") return {type:"cash"};
  if (definitionId === "legacy:bank-account") return {type:"bank_account"};
  if (kind === "credit_card") return {type:"credit_card",purpose:"everyday"};
  if (kind === "loan") return {type:"loan"};
  if (kind === "installment") return {type:"loan",subtype:"installment"};
  if (kind === "savings") return {type:"savings_account",purpose:"savings"};
  if (kind === "deposit") return {type:"deposit",purpose:"savings"};
  if (kind === "investment") return {type:"brokerage",purpose:"investment"};
  if (kind === "wallet") return {type:"electronic_wallet"};
  if (kind === "other") return {type:"other"};
  return {type:"debit_card",purpose:"everyday"};
}

export function canonicalAccountType(type:AccountType|undefined):CanonicalAccountType {
  if(type==="debit") return "debit_card";
  if(type==="credit") return "credit_card";
  if(type==="savings") return "savings_account";
  if(type==="investment") return "brokerage";
  return (type as CanonicalAccountType|undefined) ?? "other";
}

export function migrateAccount(account:Account):Account {
  const legacy = account.type;
  const type = canonicalAccountType(legacy);
  const purpose = account.purpose ?? (legacy==="savings"?"savings":legacy==="investment"?"investment":undefined);
  const baseKind = normalizeBaseKind(account.baseKind) ?? accountBaseKindFromLegacy(type,account.subtype);
  const accountTypeDefinitionId = OLD_DEFINITION_IDS[account.accountTypeDefinitionId ?? ""] ?? account.accountTypeDefinitionId ?? defaultDefinitionId(type,account.subtype);
  const rawAccount=account as Account & {annualInterestRate?:number;creditLimit?:number;paymentDate?:string;baseTerms?:AccountTerms;termsChanges?:AccountTermsChange[]};
  const baseTerms=canonicalCreditCardTerms(rawAccount.baseTerms??legacyAccountTerms(rawAccount),baseKind);
  const termsChanges=(rawAccount.termsChanges??[]).map(change=>({...change,patch:canonicalCreditCardTerms(change.patch,baseKind),clear:baseKind==="credit_card"?change.clear?.filter(key=>!["annualRate","creditLimit","minimumPayment","paymentDate"].includes(key)):change.clear,status:change.status??((change as AccountTermsChange & {cancelledAt?:string}).cancelledAt?"cancelled":change.effectiveFrom>todayDateOnly()?"scheduled":"active")}));
  return{...account,type,purpose,baseKind,accountTypeDefinitionId,baseTerms,termsChanges};
}

export function changeAccountType(account:Account,definition:AccountTypeDefinition):Account {
  const legacy = legacyTypeForBaseKind(definition.baseKind,definition.id);
  return {...account,...legacy,baseKind:definition.baseKind,accountTypeDefinitionId:definition.id};
}

export function canDeleteAccountTypeDefinition(definition:AccountTypeDefinition,accounts:Account[]) {
  const usageCount = accounts.filter(account=>account.accountTypeDefinitionId===definition.id).length;
  if(definition.isSystem) return {ok:false as const,usageCount,error:"Системный тип нельзя удалить"};
  if(usageCount) return {ok:false as const,usageCount,error:"Тип используется счетами. Сначала скройте его или переназначьте счета."};
  return {ok:true as const,usageCount:0};
}

export function accountTypeChangePreview(from:AccountBaseKind,to:AccountBaseKind) {
  const changed = from===to ? [] : ["раздел отображения","подпись баланса","участие в доступном балансе","доступные настройки"];
  return {changed,unchanged:["история операций","текущий ledger-баланс","идентификатор счёта","валюта"]};
}

export function accountTypeLabel(type:AccountType){return ({cash:"Наличные",debit_card:"Дебетовая карта",bank_account:"Банковский счёт",credit_card:"Кредитная карта",savings_account:"Накопительный счёт",deposit:"Вклад",loan:"Кредит",brokerage:"Брокерский счёт",crypto_wallet:"Криптокошелёк",electronic_wallet:"Электронный кошелёк",other:"Другой счёт"} as Record<CanonicalAccountType,string>)[canonicalAccountType(type)]}
export function accountTypeIcon(type:AccountType){const value=canonicalAccountType(type);return value==="cash"?"💵":value==="savings_account"?"💰":value==="deposit"?"🏦":value==="brokerage"||value==="crypto_wallet"?"📈":value==="electronic_wallet"?"👛":"💳"}
export function isLiquidAccount(account:Pick<Account,"type"|"subtype"|"baseKind">){const kind=normalizeBaseKind(account.baseKind)??accountBaseKindFromLegacy(account.type,account.subtype);return kind==="asset"||kind==="savings"||kind==="wallet"||kind==="other"}
export function isCreditAccount(account:Pick<Account,"type"|"subtype"|"baseKind">){const kind=normalizeBaseKind(account.baseKind)??accountBaseKindFromLegacy(account.type,account.subtype);return kind==="credit_card"||kind==="loan"||kind==="installment"}
export function creditAccountBalancePresentation(balance:number){if(balance<0)return{amount:Math.abs(balance),kind:"debt" as const,label:"Задолженность"};if(balance>0)return{amount:balance,kind:"positive" as const,label:"Положительный остаток"};return{amount:0,kind:"zero" as const,label:"Нет задолженности"}}

function system(id:string,name:string,icon:string,baseKind:AccountBaseKind,sortOrder:number,description?:string):AccountTypeDefinition{return{id,name,icon,baseKind,description,isSystem:true,isEnabled:true,sortOrder,createdAt:SYSTEM_CREATED_AT,updatedAt:SYSTEM_CREATED_AT}}
function normalizeBaseKind(value:Account["baseKind"]|"credit"|undefined):AccountBaseKind|undefined{return value==="credit"?"credit_card":value}
function legacyAccountTerms(account:{annualInterestRate?:number;creditLimit?:number;paymentDate?:string}):AccountTerms{return{...(account.annualInterestRate!==undefined?{annualRate:account.annualInterestRate}:{}),...(account.creditLimit!==undefined?{creditLimit:account.creditLimit}:{}),...(account.paymentDate?{paymentDate:account.paymentDate}:{})}}

/** One-way, idempotent compatibility migration. Old scalar card fields become the one card model. */
function canonicalCreditCardTerms(terms:AccountTerms,kind:AccountBaseKind):AccountTerms{
  if(kind!=="credit_card")return terms;
  const {annualRate,creditLimit,minimumPayment,paymentDate,...rest}=terms;
  const card={...terms.creditCard,
    ...(terms.creditCard?.annualRate===undefined&&annualRate!==undefined?{annualRate}:{}),
    ...(terms.creditCard?.creditLimit===undefined&&creditLimit!==undefined?{creditLimit}:{}),
    ...(terms.creditCard?.minimumPaymentAmount===undefined&&minimumPayment!==undefined?{minimumPaymentAmount:minimumPayment}:{}),
    ...(terms.creditCard?.paymentDueDay===undefined&&paymentDate?{paymentDueDay:Number(paymentDate.slice(-2))}:{}),
  };
  return {...rest,...(Object.keys(card).length?{creditCard:card}:{})};
}
