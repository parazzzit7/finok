"use client";

import { FormEvent, useState } from "react";
import type { Account, AccountPurpose, AccountSubtype, AccountType } from "@/lib/types";
import { ACCOUNT_TYPE_GROUPS, accountTypeIcon, accountTypeLabel, canonicalAccountType } from "@/lib/accountTypes";
import { useUnsavedForm } from "@/hooks/useUnsavedForm";
import {MobileSheet} from "@/components/MobileSheet";

export const ACCOUNT_TYPES:Array<{value:AccountType;label:string;icon:string}>=[...new Map(ACCOUNT_TYPE_GROUPS.flatMap(group=>group.options).map(option=>[option.value,{value:option.value,label:accountTypeLabel(option.value),icon:accountTypeIcon(option.value)}])).values()];
const CURRENCIES=["RUB","USD","EUR","KZT","CNY"];

type Selection={type:AccountType;purpose?:AccountPurpose;subtype?:AccountSubtype;label:string;description:string};
type Props={initialAccount?:Account;onSubmit:(account:{name:string;type:AccountType;purpose?:AccountPurpose;subtype?:AccountSubtype;currency:string;initialBalance:number;icon:string})=>void|string|{ok:boolean;error?:string};onClose:()=>void};

export function AccountForm({initialAccount,onSubmit,onClose}:Props){
  const matchedSelection=ACCOUNT_TYPE_GROUPS.flatMap(group=>group.options).find(option=>option.value===canonicalAccountType(initialAccount?.type)&&option.subtype===initialAccount?.subtype);
  const initialSelection:Selection=matchedSelection?{type:matchedSelection.value,purpose:matchedSelection.purpose,subtype:matchedSelection.subtype,label:matchedSelection.label,description:matchedSelection.description}:{type:"debit_card",purpose:"everyday",label:"Дебетовая карта",description:"Покупки и переводы в пределах остатка"};
  const [selection,setSelection]=useState<Selection>(initialSelection);
  const [name,setName]=useState(initialAccount?.name??"");const [currency,setCurrency]=useState(initialAccount?.currency??"RUB");const [icon,setIcon]=useState(initialAccount?.icon??accountTypeIcon(initialSelection.type));const [initialBalance,setInitialBalance]=useState(initialAccount?String(initialAccount.initialBalance):"");const [showMore,setShowMore]=useState(Boolean(initialAccount&&! ["debit_card","cash","savings_account"].includes(canonicalAccountType(initialAccount.type))));
  const dirty=name!==(initialAccount?.name??"")||currency!==(initialAccount?.currency??"RUB")||icon!==(initialAccount?.icon??accountTypeIcon(initialSelection.type))||selection.type!==canonicalAccountType(initialAccount?.type)||selection.subtype!==initialAccount?.subtype||(!initialAccount&&initialBalance!=="");
  const requestClose=useUnsavedForm(dirty,onClose);
  const choose=(next:Selection)=>setSelection(next);
  function submit(event:FormEvent){event.preventDefault();const balance=Number(initialBalance.replace(/\s/g,"").replace(",","."));const trimmedName=name.trim();if(!trimmedName||Number.isNaN(balance))return;const result=onSubmit({name:trimmedName,type:selection.type,purpose:selection.purpose,subtype:selection.subtype,currency,initialBalance:balance,icon:icon.trim()||accountTypeIcon(selection.type)});if(typeof result==="object"&&!result.ok){alert(result.error??"Не удалось сохранить изменения");return}onClose()}

  const primary:Array<Selection>=[
    {type:"debit_card",purpose:"everyday",label:"Карта или счёт",description:"Деньги, которыми можно пользоваться сейчас"},
    {type:"cash",label:"Наличные",description:"Кошелёк или касса"},
    {type:"savings_account",purpose:"savings",label:"Накопления",description:"Деньги, отложенные на будущее"}
  ];
  const formId="account-form";
  return <MobileSheet open title={initialAccount?"Редактировать счёт":"Новый счёт"} onClose={requestClose} formId={formId} onSubmit={submit} className="form-sheet" footer={<button className="primary" type="submit" form={formId} disabled={!name.trim()||Number.isNaN(Number(initialBalance.replace(/\s/g,"").replace(",",".")))||Boolean(initialAccount&&!dirty)}>{initialAccount?"Сохранить изменения":"Создать счёт"}</button>}>
    <div className="account-type-grid primary-account-types">{primary.map(item=><button type="button" className={selection.type===item.type&&!showMore?"account-type active":"account-type"} onClick={()=>{choose(item);setShowMore(false)}} key={item.type}><span>{accountTypeIcon(item.type)}</span>{item.label}</button>)}<button type="button" className={showMore?"account-type active":"account-type"} onClick={()=>setShowMore(value=>!value)}><span>•••</span>Другой тип</button></div>
    {showMore&&<div className="account-type-groups">{ACCOUNT_TYPE_GROUPS.filter(group=>group.id!=="cash").map(group=><details key={group.id} open={group.options.some(item=>item.value===selection.type&&item.subtype===selection.subtype)}><summary><b>{group.label}</b><small>{group.description}</small></summary><div>{group.options.map(item=><button type="button" className={selection.type===item.value&&selection.subtype===item.subtype?"account-type-option active":"account-type-option"} onClick={()=>choose({type:item.value,purpose:item.purpose,subtype:item.subtype,label:item.label,description:item.description})} key={`${item.value}:${item.subtype??item.label}`}><span><b>{item.label}</b><small>{item.description}</small></span></button>)}</div></details>)}</div>}
    <small className="account-type-help"><b>{selection.label}.</b> {selection.description}. Тип влияет на группировку, назначение можно изменить позже.</small>
    <div className="form-grid"><label>Название <span className="required-mark">Обязательно</span><input autoFocus value={name} onChange={event=>setName(event.target.value)} placeholder={selection.label}/></label><label>Иконка<input value={icon} onChange={event=>setIcon(event.target.value)} maxLength={4} aria-label="Иконка" placeholder={accountTypeIcon(selection.type)}/></label></div>
    <div className="form-grid"><label>Валюта<select value={currency} onChange={event=>setCurrency(event.target.value)}>{CURRENCIES.map(value=><option key={value}>{value}</option>)}</select>{initialAccount&&<small className="field-hint">При наличии операций валюту нельзя менять автоматически.</small>}</label><label>Начальный баланс <span className="field-hint">Можно изменить сверкой</span><input inputMode="decimal" disabled={Boolean(initialAccount)} value={initialBalance} onChange={event=>setInitialBalance(event.target.value)} placeholder="0,00"/></label></div>
  </MobileSheet>;
}
