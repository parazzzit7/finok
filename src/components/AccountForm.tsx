"use client";

import { FormEvent, useState } from "react";
import type { AccountPurpose, AccountSubtype, AccountType } from "@/lib/types";
import { ACCOUNT_TYPE_GROUPS, accountTypeIcon, accountTypeLabel } from "@/lib/accountTypes";
import { useUnsavedForm } from "@/hooks/useUnsavedForm";

export const ACCOUNT_TYPES:Array<{value:AccountType;label:string;icon:string}>=[...new Map(ACCOUNT_TYPE_GROUPS.flatMap(group=>group.options).map(option=>[option.value,{value:option.value,label:accountTypeLabel(option.value),icon:accountTypeIcon(option.value)}])).values()];
const CURRENCIES=["RUB","USD","EUR","KZT","CNY"];

type Selection={type:AccountType;purpose?:AccountPurpose;subtype?:AccountSubtype;label:string;description:string};
type Props={onSubmit:(account:{name:string;type:AccountType;purpose?:AccountPurpose;subtype?:AccountSubtype;currency:string;initialBalance:number;icon:string})=>void;onClose:()=>void};

export function AccountForm({onSubmit,onClose}:Props){
  const [selection,setSelection]=useState<Selection>({type:"debit_card",purpose:"everyday",label:"Дебетовая карта",description:"Покупки и переводы в пределах остатка"});
  const [name,setName]=useState("");const [currency,setCurrency]=useState("RUB");const [initialBalance,setInitialBalance]=useState("");const [showMore,setShowMore]=useState(false);
  const requestClose=useUnsavedForm(Boolean(name||initialBalance||currency!=="RUB"||selection.type!=="debit_card"),onClose);
  const choose=(next:Selection)=>setSelection(next);
  function submit(event:FormEvent){event.preventDefault();const balance=Number(initialBalance.replace(/\s/g,"").replace(",","."));const trimmedName=name.trim();if(!trimmedName||Number.isNaN(balance))return;onSubmit({name:trimmedName,type:selection.type,purpose:selection.purpose,subtype:selection.subtype,currency,initialBalance:balance,icon:accountTypeIcon(selection.type)});onClose()}

  const primary:Array<Selection>=[
    {type:"debit_card",purpose:"everyday",label:"Карта или счёт",description:"Деньги, которыми можно пользоваться сейчас"},
    {type:"cash",label:"Наличные",description:"Кошелёк или касса"},
    {type:"savings_account",purpose:"savings",label:"Накопления",description:"Деньги, отложенные на будущее"}
  ];
  return <div className="modal-backdrop" onMouseDown={requestClose}><form className="modal" onSubmit={submit} onMouseDown={event=>event.stopPropagation()}><div className="modal-head"><h2>Новый счёт</h2><button type="button" className="icon-button" aria-label="Закрыть форму" onClick={requestClose}>×</button></div>
    <div className="account-type-grid primary-account-types">{primary.map(item=><button type="button" className={selection.type===item.type&&!showMore?"account-type active":"account-type"} onClick={()=>{choose(item);setShowMore(false)}} key={item.type}><span>{accountTypeIcon(item.type)}</span>{item.label}</button>)}<button type="button" className={showMore?"account-type active":"account-type"} onClick={()=>setShowMore(value=>!value)}><span>•••</span>Другой тип</button></div>
    {showMore&&<div className="account-type-groups">{ACCOUNT_TYPE_GROUPS.filter(group=>group.id!=="cash").map(group=><details key={group.id} open={group.options.some(item=>item.value===selection.type&&item.subtype===selection.subtype)}><summary><b>{group.label}</b><small>{group.description}</small></summary><div>{group.options.map(item=><button type="button" className={selection.type===item.value&&selection.subtype===item.subtype?"account-type-option active":"account-type-option"} onClick={()=>choose({type:item.value,purpose:item.purpose,subtype:item.subtype,label:item.label,description:item.description})} key={`${item.value}:${item.subtype??item.label}`}><span><b>{item.label}</b><small>{item.description}</small></span></button>)}</div></details>)}</div>}
    <small className="account-type-help"><b>{selection.label}.</b> {selection.description}. Тип влияет на группировку, назначение можно изменить позже.</small>
    <label>Название <span className="required-mark">Обязательно</span><input autoFocus value={name} onChange={event=>setName(event.target.value)} placeholder={selection.label}/></label>
    <div className="form-grid"><label>Валюта<select value={currency} onChange={event=>setCurrency(event.target.value)}>{CURRENCIES.map(value=><option key={value}>{value}</option>)}</select></label><label>Начальный баланс <span className="field-hint">Можно изменить сверкой</span><input inputMode="decimal" value={initialBalance} onChange={event=>setInitialBalance(event.target.value)} placeholder="0,00"/></label></div>
    <div className="modal-save-dock"><button className="primary" type="submit" disabled={!name.trim()||Number.isNaN(Number(initialBalance.replace(/\s/g,"").replace(",",".")))}>Создать счёт</button></div>
  </form></div>;
}
