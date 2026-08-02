import type { Account, AccountPurpose, AccountSubtype, AccountType } from "./types";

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
  return{...account,type,purpose};
}

export function accountTypeLabel(type:AccountType){return LABELS[canonicalAccountType(type)]}
export function accountTypeIcon(type:AccountType){const value=canonicalAccountType(type);return value==="cash"?"💵":value==="savings_account"?"💰":value==="deposit"?"🏦":value==="brokerage"||value==="crypto_wallet"?"📈":value==="electronic_wallet"?"👛":"💳"}
export function isLiquidAccount(account:Pick<Account,"type">){return ["cash","debit_card","bank_account","savings_account"].includes(canonicalAccountType(account.type))}
export function isCreditAccount(account:Pick<Account,"type">){return ["credit_card","loan"].includes(canonicalAccountType(account.type))}
export function creditAccountBalancePresentation(balance:number){
  if(balance<0)return{amount:Math.abs(balance),kind:"debt" as const,label:"Задолженность"};
  if(balance>0)return{amount:balance,kind:"positive" as const,label:"Положительный остаток"};
  return{amount:0,kind:"zero" as const,label:"Нет задолженности"};
}
