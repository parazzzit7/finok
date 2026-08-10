"use client";

import { FormEvent, RefObject, useRef, useState } from "react";
import type { Account, AccountPurpose, AccountSubtype, AccountType } from "@/lib/types";
import { ACCOUNT_TYPE_GROUPS, accountTypeIcon, accountTypeLabel, canonicalAccountType } from "@/lib/accountTypes";
import { useUnsavedForm } from "@/hooks/useUnsavedForm";
import { MobileFormSection, MobileSheet } from "@/components/MobileSheet";

export const ACCOUNT_TYPES:Array<{value:AccountType;label:string;icon:string}>=[...new Map(ACCOUNT_TYPE_GROUPS.flatMap(group=>group.options).map(option=>[option.value,{value:option.value,label:accountTypeLabel(option.value),icon:accountTypeIcon(option.value)}])).values()];
const CURRENCIES=["RUB","USD","EUR","KZT","CNY"];

type Selection={type:AccountType;purpose?:AccountPurpose;subtype?:AccountSubtype;label:string;description:string};
type AccountInput={name:string;type:AccountType;purpose?:AccountPurpose;subtype?:AccountSubtype;currency:string;initialBalance:number;icon:string;creditLimit?:number;annualInterestRate?:number;gracePeriodDays?:number;paymentDate?:string;comment?:string};
type Props={initialAccount?:Account;onSubmit:(account:AccountInput)=>void|string|{ok:boolean;error?:string};onClose:()=>void};

const numberValue=(value:string)=>Number(value.replace(/\s/g,"").replace(",","."));
const optionalNumber=(value:string)=>value.trim()===""?undefined:numberValue(value);

export function AccountForm({initialAccount,onSubmit,onClose}:Props){
  const matchedSelection=initialAccount?ACCOUNT_TYPE_GROUPS.flatMap(group=>group.options).find(option=>option.value===canonicalAccountType(initialAccount.type)&&option.subtype===initialAccount.subtype):undefined;
  const initialSelection:Selection=matchedSelection?{type:matchedSelection.value,purpose:matchedSelection.purpose,subtype:matchedSelection.subtype,label:matchedSelection.label,description:matchedSelection.description}:{type:"debit_card",purpose:"everyday",label:"Дебетовая карта",description:"Покупки и переводы в пределах остатка"};
  const [selection,setSelection]=useState<Selection>(initialSelection);
  const [name,setName]=useState(initialAccount?.name??"");
  const [currency,setCurrency]=useState(initialAccount?.currency??"RUB");
  const [icon,setIcon]=useState(initialAccount?.icon??accountTypeIcon(initialSelection.type));
  const [initialBalance,setInitialBalance]=useState(initialAccount?String(initialAccount.initialBalance):"");
  const [creditLimit,setCreditLimit]=useState(initialAccount?.creditLimit===undefined?"":String(initialAccount.creditLimit));
  const [annualInterestRate,setAnnualInterestRate]=useState(initialAccount?.annualInterestRate===undefined?"":String(initialAccount.annualInterestRate));
  const [gracePeriodDays,setGracePeriodDays]=useState(initialAccount?.gracePeriodDays===undefined?"":String(initialAccount.gracePeriodDays));
  const [paymentDate,setPaymentDate]=useState(initialAccount?.paymentDate??"");
  const [comment,setComment]=useState(initialAccount?.comment??"");
  const [showMore,setShowMore]=useState(Boolean(initialAccount&&! ["debit_card","cash","savings_account"].includes(canonicalAccountType(initialAccount.type))));
  const nameRef=useRef<HTMLInputElement>(null),balanceRef=useRef<HTMLInputElement>(null),creditLimitRef=useRef<HTMLInputElement>(null),rateRef=useRef<HTMLInputElement>(null),graceRef=useRef<HTMLInputElement>(null);
  const isCreditCard=canonicalAccountType(selection.type)==="credit_card";
  const dirty=name!==(initialAccount?.name??"")||currency!==(initialAccount?.currency??"RUB")||icon!==(initialAccount?.icon??accountTypeIcon(initialSelection.type))||selection.type!==canonicalAccountType(initialAccount?.type)||selection.subtype!==initialAccount?.subtype||initialBalance!==(initialAccount?String(initialAccount.initialBalance):"")||creditLimit!==(initialAccount?.creditLimit===undefined?"":String(initialAccount.creditLimit))||annualInterestRate!==(initialAccount?.annualInterestRate===undefined?"":String(initialAccount.annualInterestRate))||gracePeriodDays!==(initialAccount?.gracePeriodDays===undefined?"":String(initialAccount.gracePeriodDays))||paymentDate!==(initialAccount?.paymentDate??"")||comment!==(initialAccount?.comment??"");
  const requestClose=useUnsavedForm(dirty,onClose);
  const balance=numberValue(initialBalance||"0"),limit=optionalNumber(creditLimit),rate=optionalNumber(annualInterestRate),grace=optionalNumber(gracePeriodDays);
  const valid=name.trim().length>0&&Number.isFinite(balance)&&(!isCreditCard||[limit,rate,grace].every(value=>value===undefined||(Number.isFinite(value)&&value>=0)));
  const reveal=(ref:RefObject<HTMLInputElement|null>)=>{ref.current?.focus();ref.current?.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})};
  const choose=(next:Selection)=>{setSelection(next);if(!initialAccount)setIcon(accountTypeIcon(next.type))};
  function submit(event:FormEvent){
    event.preventDefault();
    if(!name.trim()){reveal(nameRef);return}
    if(!Number.isFinite(balance)){reveal(balanceRef);return}
    if(isCreditCard&&limit!==undefined&&(!Number.isFinite(limit)||limit<0)){reveal(creditLimitRef);return}
    if(isCreditCard&&rate!==undefined&&(!Number.isFinite(rate)||rate<0)){reveal(rateRef);return}
    if(isCreditCard&&grace!==undefined&&(!Number.isFinite(grace)||grace<0)){reveal(graceRef);return}
    const result=onSubmit({name:name.trim(),type:selection.type,purpose:selection.purpose,subtype:selection.subtype,currency,initialBalance:balance,icon:icon.trim()||accountTypeIcon(selection.type),creditLimit:isCreditCard?limit:undefined,annualInterestRate:isCreditCard?rate:undefined,gracePeriodDays:isCreditCard?grace:undefined,paymentDate:isCreditCard&&paymentDate?paymentDate:undefined,comment:comment.trim()||undefined});
    if(typeof result==="object"&&!result.ok){alert(result.error??"Не удалось сохранить изменения");return}
    onClose();
  }

  const primary:Array<Selection>=[
    {type:"debit_card",purpose:"everyday",label:"Карта или счёт",description:"Деньги, которыми можно пользоваться сейчас"},
    {type:"cash",label:"Наличные",description:"Кошелёк или касса"},
    {type:"savings_account",purpose:"savings",label:"Накопления",description:"Деньги, отложенные на будущее"}
  ];
  const formId="account-form";
  return <MobileSheet open title={initialAccount?"Редактировать счёт":"Новый счёт"} onClose={requestClose} formId={formId} onSubmit={submit} initialFocus="sheet" className="form-sheet account-form-sheet" footer={<button className="primary" type="submit" form={formId} disabled={!valid||Boolean(initialAccount&&!dirty)}>{initialAccount?"Сохранить изменения":"Создать счёт"}</button>}>
    <MobileFormSection title="Основные данные">
      <label>Название <span className="required-mark">Обязательно</span><input ref={nameRef} type="text" inputMode="text" autoComplete="off" value={name} onChange={event=>setName(event.target.value)} placeholder={selection.label}/></label>
      <div className="account-type-grid primary-account-types">{primary.map(item=><button type="button" className={selection.type===item.type&&!showMore?"account-type active":"account-type"} onClick={()=>{choose(item);setShowMore(false)}} key={item.type}><span>{accountTypeIcon(item.type)}</span>{item.label}</button>)}<button type="button" className={showMore?"account-type active":"account-type"} onClick={()=>setShowMore(value=>!value)}><span>•••</span>Другой тип</button></div>
      {showMore&&<div className="account-type-groups">{ACCOUNT_TYPE_GROUPS.filter(group=>group.id!=="cash").map(group=><details key={group.id} open={group.options.some(item=>item.value===selection.type&&item.subtype===selection.subtype)}><summary><b>{group.label}</b><small>{group.description}</small></summary><div>{group.options.map(item=><button type="button" className={selection.type===item.value&&selection.subtype===item.subtype?"account-type-option active":"account-type-option"} onClick={()=>choose({type:item.value,purpose:item.purpose,subtype:item.subtype,label:item.label,description:item.description})} key={`${item.value}:${item.subtype??item.label}`}><span><b>{item.label}</b><small>{item.description}</small></span></button>)}</div></details>)}</div>}
      <small className="account-type-help"><b>{selection.label}.</b> {selection.description}. Тип влияет на группировку и финансовую семантику.</small>
      <div className="form-grid"><label>Валюта<select value={currency} onChange={event=>setCurrency(event.target.value)}>{CURRENCIES.map(value=><option key={value}>{value}</option>)}</select>{initialAccount&&<small className="field-hint">При наличии операций валюту нельзя менять автоматически.</small>}</label><label>Начальный баланс<input ref={balanceRef} type="text" inputMode="decimal" disabled={Boolean(initialAccount)} value={initialBalance} onChange={event=>setInitialBalance(event.target.value)} placeholder="0,00"/></label></div>
      <label>Иконка<input type="text" inputMode="text" value={icon} onChange={event=>setIcon(event.target.value)} maxLength={4} aria-label="Иконка" placeholder={accountTypeIcon(selection.type)}/></label>
    </MobileFormSection>
    {isCreditCard&&<MobileFormSection title="Условия кредитной карты" description="Поля относятся только к кредитной карте">
      <div className="form-grid"><label>Кредитный лимит<input ref={creditLimitRef} type="text" inputMode="decimal" value={creditLimit} onChange={event=>setCreditLimit(event.target.value)} placeholder="0,00"/></label><label>Процентная ставка, %<input ref={rateRef} type="text" inputMode="decimal" value={annualInterestRate} onChange={event=>setAnnualInterestRate(event.target.value)} placeholder="0"/></label></div>
      <div className="form-grid"><label>Льготный период, дней<input ref={graceRef} type="text" inputMode="numeric" value={gracePeriodDays} onChange={event=>setGracePeriodDays(event.target.value)} placeholder="Например, 55"/></label><label>Дата платежа<input type="date" value={paymentDate} onChange={event=>setPaymentDate(event.target.value)}/></label></div>
    </MobileFormSection>}
    <MobileFormSection title="Комментарий"><label>Комментарий<textarea inputMode="text" value={comment} onChange={event=>setComment(event.target.value)} placeholder="Необязательно"/></label></MobileFormSection>
  </MobileSheet>;
}
