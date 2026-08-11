"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, FilePenLine, Search, Trash2 } from "lucide-react";
import type { Account, Category, OperationDraft, Transaction } from "@/lib/types";
import { findPossibleDraftDuplicates, visibleOperationDrafts } from "@/lib/operationDrafts";
import { MobileFormSection, MobileSheet } from "@/components/MobileSheet";
import { formatMoney } from "@/lib/money";

type Props={drafts:OperationDraft[];accounts:Account[];categories:Category[];transactions:Transaction[];baseCurrency:string;reminderDays:1|3|null;onUpdate:(id:string,patch:Partial<OperationDraft>)=>void;onDiscard:(id:string)=>void;onConvert:(id:string)=>string|undefined;onMerge:(targetId:string,sourceId:string)=>void;onReminder:(value:1|3|null)=>void};

export function OperationDrafts({drafts,accounts,categories,transactions,baseCurrency,reminderDays,onUpdate,onDiscard,onConvert,onMerge,onReminder}:Props){
  const visible=visibleOperationDrafts(drafts);const [selectedId,setSelectedId]=useState<string|null>(null);const selected=visible.find(item=>item.id===selectedId);const [showDuplicates,setShowDuplicates]=useState(false);const duplicates=useMemo(()=>selected?findPossibleDraftDuplicates(selected,transactions):[],[selected,transactions]);
  if(!visible.length)return null;
  return <>
    <section className="panel operation-drafts" data-testid="operation-drafts" aria-live="polite">
      <header><div><span><AlertTriangle size={18}/><b>Требует уточнения</b></span><small>{visible.length} {draftWord(visible.length)} {visible.length===1?"не влияет":"не влияют"} на баланс и аналитику</small></div><em>{visible.length}</em></header>
      <div className="operation-draft-list">{visible.map(draft=><article key={draft.id}>
        <div><b>{draftTitle(draft)}</b><small>{draft.missingFields.length?`Не хватает: ${draft.missingFields.map(missingLabel).join(", ")}`:"Готово к проверке"}</small><small>Источник: {sourceLabel(draft.source)}{confidenceLabel(draft)}</small></div>
        <button className="small-button" onClick={()=>{setSelectedId(draft.id);setShowDuplicates(false)}}><FilePenLine size={16}/>{draft.missingFields.length===1?"Быстро заполнить":"Продолжить"}</button>
      </article>)}</div>
      <label className="draft-reminder">Напоминать о черновиках<select value={reminderDays??"never"} onChange={event=>onReminder(event.target.value==="never"?null:Number(event.target.value) as 1|3)}><option value="1">через 1 день</option><option value="3">через 3 дня</option><option value="never">не напоминать</option></select></label>
    </section>
    {selected&&<DraftSheet draft={selected} accounts={accounts} categories={categories} baseCurrency={baseCurrency} duplicates={duplicates} showDuplicates={showDuplicates} otherDrafts={visible.filter(item=>item.id!==selected.id)} onShowDuplicates={()=>setShowDuplicates(true)} onUpdate={patch=>onUpdate(selected.id,patch)} onDiscard={()=>{onDiscard(selected.id);setSelectedId(null)}} onConvert={()=>{onConvert(selected.id);setSelectedId(null)}} onMerge={sourceId=>onMerge(selected.id,sourceId)} onClose={()=>setSelectedId(null)}/>}
  </>;
}

function DraftSheet({draft,accounts,categories,baseCurrency,duplicates,showDuplicates,otherDrafts,onShowDuplicates,onUpdate,onDiscard,onConvert,onMerge,onClose}:{draft:OperationDraft;accounts:Account[];categories:Category[];baseCurrency:string;duplicates:Transaction[];showDuplicates:boolean;otherDrafts:OperationDraft[];onShowDuplicates:()=>void;onUpdate:(patch:Partial<OperationDraft>)=>void;onDiscard:()=>void;onConvert:()=>void;onMerge:(sourceId:string)=>void;onClose:()=>void}){
  const missing=new Set(draft.missingFields);const [quickFields]=useState(()=>new Set(draft.missingFields));const compact=quickFields.size===1;const show=(field:string)=>!compact||quickFields.has(field as never);const [mergeId,setMergeId]=useState("");
  const footer=<div className="draft-sheet-footer"><button type="button" className="delete" onClick={onDiscard}><Trash2 size={17}/>Отклонить</button><button type="button" className="primary" disabled={draft.status!=="ready"||duplicates.length>0} onClick={onConvert}>Создать операцию</button></div>;
  return <MobileSheet open title={compact?"Быстрое заполнение":"Черновик операции"} description="Черновик не влияет на ledger до подтверждения" onClose={onClose} footer={footer} className="operation-draft-sheet">
    <MobileFormSection title="Данные операции">
      {show("operationType")&&<label>Тип<select value={draft.operationType??""} onChange={event=>onUpdate({operationType:event.target.value as OperationDraft["operationType"]})}><option value="">Выберите тип</option><option value="expense">Расход</option><option value="income">Доход</option><option value="transfer">Перевод</option><option value="reimbursement">Возмещение</option><option value="investment">Инвестиция</option><option value="debt_payment">Платёж по долгу</option></select></label>}
      {show("amount")&&draft.operationType!=="investment"&&<label>Сумма<input autoFocus={compact} inputMode="decimal" value={draft.amount??""} onChange={event=>onUpdate({amount:numberOrUndefined(event.target.value)})} placeholder="0,00"/></label>}
      {show("currency")&&<label>Валюта<input autoFocus={compact} value={draft.currency??""} onChange={event=>onUpdate({currency:event.target.value.toUpperCase()})} placeholder={baseCurrency}/></label>}
      {show("date")&&<label>Дата<input autoFocus={compact} type="date" value={draft.date??""} onChange={event=>onUpdate({date:event.target.value})}/></label>}
      {show("sourceAccountId")&&!["income","reimbursement"].includes(draft.operationType??"")&&<label>Счёт списания<select autoFocus={compact} value={draft.sourceAccountId??""} onChange={event=>onUpdate({sourceAccountId:event.target.value||undefined})}><option value="">Выберите счёт</option>{accounts.filter(item=>!item.archived).map(item=><option key={item.id} value={item.id}>{item.icon} {item.name}</option>)}</select></label>}
      {show("destinationAccountId")&&["income","reimbursement","transfer"].includes(draft.operationType??"")&&<label>{draft.operationType==="transfer"?"Счёт зачисления":"Счёт поступления"}<select autoFocus={compact} value={draft.destinationAccountId??""} onChange={event=>onUpdate({destinationAccountId:event.target.value||undefined})}><option value="">Выберите счёт</option>{accounts.filter(item=>!item.archived&&item.id!==draft.sourceAccountId).map(item=><option key={item.id} value={item.id}>{item.icon} {item.name}</option>)}</select></label>}
      {show("destinationAmount")&&draft.operationType==="transfer"&&accounts.find(item=>item.id===draft.sourceAccountId)?.currency!==accounts.find(item=>item.id===draft.destinationAccountId)?.currency&&<label>Сумма зачисления<input autoFocus={compact} inputMode="decimal" value={draft.destinationAmount??""} onChange={event=>onUpdate({destinationAmount:numberOrUndefined(event.target.value)})} placeholder="0,00"/></label>}
      {show("exchangeRate")&&(missing.has("exchangeRate")||Boolean(draft.currency&&draft.currency!==baseCurrency))&&<label>Курс к {baseCurrency}<input autoFocus={compact} inputMode="decimal" value={draft.baseExchangeRate??""} onChange={event=>onUpdate({baseExchangeRate:numberOrUndefined(event.target.value),destinationBaseExchangeRate:numberOrUndefined(event.target.value)})} placeholder="Например, 92,5"/></label>}
      {show("assetType")&&draft.operationType==="investment"&&<label>Тип актива<select value={draft.assetType??""} onChange={event=>onUpdate({assetType:event.target.value as OperationDraft["assetType"]})}><option value="">Выберите</option><option value="stock">Акция</option><option value="bond">Облигация</option><option value="fund">Фонд</option><option value="crypto">Криптовалюта</option><option value="other">Другой</option></select></label>}
      {show("quantity")&&draft.operationType==="investment"&&<label>Количество<input inputMode="decimal" value={draft.quantity??""} onChange={event=>onUpdate({quantity:numberOrUndefined(event.target.value)})}/></label>}
      {show("unitPrice")&&draft.operationType==="investment"&&<label>Цена за единицу<input inputMode="decimal" value={draft.unitPrice??""} onChange={event=>onUpdate({unitPrice:numberOrUndefined(event.target.value)})}/></label>}
      {!compact&&draft.operationType!=="transfer"&&<label>Категория (необязательно)<select value={draft.categoryId??""} onChange={event=>onUpdate({categoryId:event.target.value||undefined})}><option value="">Без категории</option>{categories.filter(item=>!item.archived).map(item=><option key={item.id} value={item.id}>{item.icon} {item.name}</option>)}</select></label>}
      {!compact&&<label>Комментарий<textarea value={draft.description??""} onChange={event=>onUpdate({description:event.target.value})} placeholder="Необязательно"/></label>}
    </MobileFormSection>
    <MobileFormSection title="Проверка" description={draft.status==="ready"?"Все обязательные данные заполнены":"Заполните отмеченные поля"}>
      <div className={`draft-readiness ${draft.status}`}>{draft.status==="ready"?"Готово к созданию обычной операции":`Не хватает: ${draft.missingFields.map(missingLabel).join(", ")}`}</div>
      {draft.warnings.length>0&&<div className="draft-duplicates">{draft.warnings.map(item=><div key={`${item.code}:${item.message}`}><b>{item.severity==="critical"?"Требуется подтверждение":"Предупреждение"}</b><small>{item.message}</small></div>)}<button type="button" className="small-button" onClick={()=>onUpdate({warnings:draft.warnings.filter(item=>item.severity!=="critical")})}>Подтвердить проверенные данные</button></div>}
      <button type="button" className="small-button" onClick={onShowDuplicates}><Search size={16}/>Найти возможный дубль</button>
      {showDuplicates&&<div className="draft-duplicates">{duplicates.length?duplicates.map(item=><div key={item.id}><b>{item.title??item.comment??"Операция"}</b><small>{item.date} · {formatMoney(item.amount)}</small></div>):<small>Совпадений по сумме, дате, счёту и источнику нет.</small>}</div>}
      {otherDrafts.length>0&&<label>Объединить с другим черновиком<select value={mergeId} onChange={event=>setMergeId(event.target.value)}><option value="">Выберите черновик</option>{otherDrafts.map(item=><option key={item.id} value={item.id}>{draftTitle(item)}</option>)}</select><button type="button" className="small-button" disabled={!mergeId} onClick={()=>{onMerge(mergeId);setMergeId("")}}>Объединить данные</button></label>}
    </MobileFormSection>
  </MobileSheet>;
}

function numberOrUndefined(value:string){const number=Number(value.replace(",","."));return value.trim()&&Number.isFinite(number)?number:undefined;}
function draftTitle(draft:OperationDraft){const label=draft.operationType==="income"?"Доход":draft.operationType==="transfer"?"Перевод":draft.operationType==="investment"?"Инвестиция":draft.operationType==="reimbursement"?"Возмещение":draft.operationType==="debt_payment"?"Платёж по долгу":"Расход";return `${label}${draft.amount?` ${formatMoney(draft.amount,draft.currency)}`:""}`;}
function sourceLabel(source:OperationDraft["source"]){return source==="cash_chat"?"Кэш":source==="receipt"?"Чек":source==="screenshot"?"Скриншот":source==="import"?"Импорт":source==="manual"?"Ручной ввод":"Система";}
function missingLabel(field:OperationDraft["missingFields"][number]){return({operationType:"тип",amount:"сумма",currency:"валюта",date:"дата",sourceAccountId:"счёт списания",destinationAccountId:"счёт зачисления",destinationAmount:"сумма зачисления",exchangeRate:"валютный курс",assetType:"тип актива",quantity:"количество",unitPrice:"цена"})[field];}
function confidenceLabel(draft:OperationDraft){const values=Object.values(draft.confidence??{}).filter((item):item is number=>typeof item==="number");return values.length?` · уверенность ${Math.round(values.reduce((sum,item)=>sum+item,0)/values.length*100)}%`:"";}
function draftWord(count:number){return count%10===1&&count%100!==11?"операция":count%10>=2&&count%10<=4&&(count%100<10||count%100>=20)?"операции":"операций";}
