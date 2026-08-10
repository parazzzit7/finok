import type { Account, AccountKind, AccountPurpose, AccountSubtype, AccountType, AccountTypeDefinition } from "./types";

export type CanonicalAccountType = Exclude<AccountType,"debit"|"credit"|"savings"|"investment">;

export const ACCOUNT_TYPE_GROUPS:Array<{id:string;label:string;description:string;options:Array<{value:CanonicalAccountType;label:string;description:string;subtype?:AccountSubtype;purpose?:AccountPurpose}>}>=[
  {id:"cash",label:"Наличные",description:"Бумажные деньги без банковского счёта",options:[{value:"cash",label:"Наличные",description:"Кошелёк или касса"}]},
  {id:"bank",label:"Банковский счёт или карта",description:"Деньги, которыми можно пользоваться сейчас",options:[
    {value:"debit_card",label:"Дебетовая карта",description:"Покупки и переводы в пределах остатка",purpose:"everyday"},
    {value:"bank_account",label:"Расчётный счёт",description:"Банковский счёт без обязательной карты"},
    {value:"bank_account",label:"Зарплатный счёт",description:"Счёт для регулярных поступлений",subtype:"salary_account",purpose:"salary"},
    {value:"debit_card",label:"Виртуальная карта",description:"Карта без физического носителя",subtype:"virtual_card"}
  ]},
  {id:"savings",label:"Накопления",description:"Деньги, отложенные на будущее",options:[
    {value:"savings_account",label:"Накопительный счёт",description:"Свободные пополнения и снятия",purpose:"savings"},
    {value:"deposit",label:"Вклад",description:"Ставка и срок размещения",purpose:"savings"},
    {value:"savings_account",label:"Целевой накопительный счёт",description:"Накопления на конкретную цель",subtype:"goal_savings",purpose:"savings"}
  ]},
  {id:"credit",label:"Кредитные средства",description:"Деньги банка и обязательства",options:[
    {value:"credit_card",label:"Кредитная карта",description:"Возобновляемый кредитный лимит",purpose:"everyday"},
    {value:"loan",label:"Потребительский кредит",description:"Долг с графиком платежей",subtype:"consumer_loan"},
    {value:"loan",label:"Ипотека",description:"Долг на недвижимость",subtype:"mortgage"},
    {value:"loan",label:"Рассрочка",description:"Платежи частями",subtype:"installment"},
    {value:"loan",label:"Другой долг",description:"Иное обязательство",subtype:"other_debt"}
  ]},
  {id:"investment",label:"Инвестиции",description:"Счета для активов и сделок",options:[
    {value:"brokerage",label:"Брокерский счёт",description:"Акции, облигации и фонды",purpose:"investment"},
    {value:"brokerage",label:"ИИС",description:"Индивидуальный инвестиционный счёт",subtype:"iis",purpose:"investment"},
    {value:"crypto_wallet",label:"Криптокошелёк",description:"Криптовалюты и токены",purpose:"investment"},
    {value:"brokerage",label:"Инвестиционный портфель",description:"Общий портфель без точного подтипа",subtype:"investment_portfolio",purpose:"investment"},
    {value:"brokerage",label:"Другой инвестиционный счёт",description:"Тип можно уточнить позже",subtype:"other_investment",purpose:"investment"}
  ]},
  {id:"wallet",label:"Электронный кошелёк",description:"Счёт платёжного сервиса",options:[
    {value:"electronic_wallet",label:"ЮMoney",description:"Электронный кошелёк ЮMoney",subtype:"yoomoney"},
    {value:"electronic_wallet",label:"PayPal",description:"Электронный кошелёк PayPal",subtype:"paypal"},
    {value:"electronic_wallet",label:"Иной кошелёк",description:"Другой платёжный сервис",subtype:"other_wallet"}
  ]},
  {id:"other",label:"Другой",description:"Тип можно уточнить позже",options:[{value:"other",label:"Другой счёт",description:"Без точного подтипа"}]}
];

const LABELS:Record<CanonicalAccountType,string>={cash:"Наличные",debit_card:"Дебетовая карта",bank_account:"Банковский счёт",credit_card:"Кредитная карта",savings_account:"Накопительный счёт",deposit:"Вклад",loan:"Кредит",brokerage:"Брокерский счёт",crypto_wallet:"Криптокошелёк",electronic_wallet:"Электронный кошелёк",other:"Другой счёт"};

export const DEFAULT_ACCOUNT_TYPE_DEFINITIONS:AccountTypeDefinition[]=[
  {id:"builtin:debit",name:"Дебетовый счёт",icon:"💳",baseKind:"asset",description:"Карта, банковский счёт или доступные деньги",enabled:true,custom:false,order:0},
  {id:"builtin:savings",name:"Накопительный счёт",icon:"💰",baseKind:"savings",description:"Накопления с процентами и свободным доступом",enabled:true,custom:false,order:1},
  {id:"builtin:credit-card",name:"Кредитная карта",icon:"💳",baseKind:"credit",description:"Возобновляемый кредитный лимит",enabled:true,custom:false,order:2},
  {id:"builtin:installment",name:"Рассрочка",icon:"🗓️",baseKind:"installment",description:"Платежи частями по графику",enabled:true,custom:false,order:3},
  {id:"builtin:investment",name:"Инвестиционный",icon:"📈",baseKind:"investment",description:"Брокерский счёт или портфель",enabled:true,custom:false,order:4},
  {id:"builtin:cash",name:"Наличные",icon:"💵",baseKind:"asset",description:"Кошелёк или касса без банковских полей",enabled:true,custom:false,order:5},
  {id:"builtin:wallet",name:"Электронный кошелёк",icon:"👛",baseKind:"wallet",enabled:true,custom:false,order:6},
  {id:"builtin:other",name:"Другой тип",icon:"◌",baseKind:"other",description:"Выберите пользовательский тип или создайте новый",enabled:true,custom:false,order:7}
];

export function accountKindFromLegacy(type:AccountType|undefined,subtype?:AccountSubtype):AccountKind{
  const value=canonicalAccountType(type);
  if(value==="credit_card")return"credit";
  if(value==="loan")return subtype==="installment"?"installment":"credit";
  if(value==="savings_account"||value==="deposit")return"savings";
  if(value==="brokerage"||value==="crypto_wallet")return"investment";
  if(value==="electronic_wallet")return"wallet";
  if(value==="other")return"other";
  return"asset";
}

export function defaultDefinitionId(type:AccountType|undefined,subtype?:AccountSubtype){
  const kind=accountKindFromLegacy(type,subtype);
  if(kind==="credit"&&canonicalAccountType(type)==="credit_card")return"builtin:credit-card";
  if(kind==="installment")return"builtin:installment";
  if(kind==="savings")return"builtin:savings";
  if(kind==="investment")return"builtin:investment";
  if(kind==="wallet")return"builtin:wallet";
  if(kind==="other")return"builtin:other";
  if(canonicalAccountType(type)==="cash")return"builtin:cash";
  return"builtin:debit";
}

export function normalizeAccountTypeDefinitions(value:AccountTypeDefinition[]|undefined){
  const byId=new Map((value??[]).map(item=>[item.id,item]));
  return DEFAULT_ACCOUNT_TYPE_DEFINITIONS.map(item=>({...item,...byId.get(item.id),custom:false})).concat((value??[]).filter(item=>item.custom&&!DEFAULT_ACCOUNT_TYPE_DEFINITIONS.some(builtIn=>builtIn.id===item.id))).map((item,index)=>({...item,order:item.order??index}));
}

export function definitionForAccount(account:Pick<Account,"type"|"subtype"|"baseKind"|"accountTypeDefinitionId">,definitions:AccountTypeDefinition[]){
  return definitions.find(item=>item.id===account.accountTypeDefinitionId)??definitions.find(item=>item.id===defaultDefinitionId(account.type,account.subtype));
}

export function legacyTypeForKind(kind:AccountKind,definitionId?:string):Pick<Account,"type"|"subtype"|"purpose">{
  if(definitionId==="builtin:cash")return{type:"cash"};
  if(kind==="credit")return{type:"credit_card",purpose:"everyday"};
  if(kind==="installment")return{type:"loan",subtype:"installment"};
  if(kind==="savings")return{type:"savings_account",purpose:"savings"};
  if(kind==="investment")return{type:"brokerage",purpose:"investment"};
  if(kind==="wallet")return{type:"electronic_wallet"};
  if(kind==="other")return{type:"other"};
  return{type:"debit_card",purpose:"everyday"};
}

export function canonicalAccountType(type:AccountType|undefined):CanonicalAccountType{
  if(type==="debit")return"debit_card";
  if(type==="credit")return"credit_card";
  if(type==="savings")return"savings_account";
  if(type==="investment")return"brokerage";
  return type??"other";
}

export function migrateAccount(account:Account):Account{
  const legacy=account.type;
  const type=canonicalAccountType(legacy);
  const purpose=account.purpose??(legacy==="savings"?"savings":legacy==="investment"?"investment":undefined);
  const baseKind=account.baseKind??accountKindFromLegacy(type,account.subtype);
  const accountTypeDefinitionId=account.accountTypeDefinitionId??defaultDefinitionId(type,account.subtype);
  const legacyTerms={creditLimit:account.creditLimit,annualInterestRate:account.annualInterestRate,gracePeriodDays:account.gracePeriodDays,comment:account.comment};
  const hasLegacyTerms=Object.values(legacyTerms).some(value=>value!==undefined);
  return{...account,type,purpose,baseKind,accountTypeDefinitionId,baseTerms:account.baseTerms??(hasLegacyTerms?legacyTerms:undefined),termsChanges:account.termsChanges??[]};
}

export function accountTypeLabel(type:AccountType){return LABELS[canonicalAccountType(type)]}
export function accountTypeIcon(type:AccountType){const value=canonicalAccountType(type);return value==="cash"?"💵":value==="savings_account"?"💰":value==="deposit"?"🏦":value==="brokerage"||value==="crypto_wallet"?"📈":value==="electronic_wallet"?"👛":"💳"}
export function isLiquidAccount(account:Pick<Account,"type"|"subtype"|"baseKind">){const kind=account.baseKind??accountKindFromLegacy(account.type,account.subtype);return kind==="asset"||kind==="savings"||kind==="wallet"}
export function isCreditAccount(account:Pick<Account,"type"|"subtype"|"baseKind">){const kind=account.baseKind??accountKindFromLegacy(account.type,account.subtype);return kind==="credit"||kind==="installment"}
export function creditAccountBalancePresentation(balance:number){
  if(balance<0)return{amount:Math.abs(balance),kind:"debt" as const,label:"Задолженность"};
  if(balance>0)return{amount:balance,kind:"positive" as const,label:"Положительный остаток"};
  return{amount:0,kind:"zero" as const,label:"Нет задолженности"};
}
