"use client";

import { ReactNode, useEffect, useMemo, useState } from "react";
import { Archive, ChevronRight, Info, RotateCcw, Trash2 } from "lucide-react";
import { Account, AuditEvent, Category, Transaction } from "@/lib/types";
import { formatMoney } from "@/lib/money";
import { MobileSheet } from "@/components/MobileSheet";

type EditorView="main"|"account"|"destination"|"category"|"amount"|"date"|"comment"|"details"|"scope";
type RecurringEditor={onSave:(next:Omit<Transaction,"id"|"revisions">,scope:"one"|"following")=>void};
type Props={transaction:Transaction;accounts:Account[];categories:Category[];auditEvents:AuditEvent[];onSave:(next:Omit<Transaction,"id"|"revisions">)=>void;onArchive:()=>void;onRestore?:()=>void;onDelete:()=>void;onClose:()=>void;recurring?:RecurringEditor};

export function TransactionEditor({transaction,accounts,categories,auditEvents,onSave,onArchive,onRestore,onDelete,onClose,recurring}:Props){
  const [draft,setDraft]=useState<Transaction>(()=>structuredClone(transaction));
  const [view,setView]=useState<EditorView>("main");
  const [amountInput,setAmountInput]=useState("");
  useEffect(()=>{setDraft(structuredClone(transaction));setView("main")},[transaction]);
  const primaryPart=draft.parts?.find(part=>draft.type==="transfer"?part.direction==="out":true)??draft.parts?.[0];
  const destinationPart=draft.parts?.find(part=>part.direction==="in");
  const primaryAccount=accounts.find(item=>item.id===(primaryPart?.accountId??draft.accountId));
  const destinationAccount=accounts.find(item=>item.id===(destinationPart?.accountId??draft.destinationAccountId));
  const category=categories.find(item=>item.id===draft.categoryId);
  const archived=draft.recordStatus==="archived";
  const editable=!archived&&draft.recordStatus!=="cancelled"&&draft.recordStatus!=="refunded";
  const dirty=JSON.stringify(draft)!==JSON.stringify(transaction);
  const compatibleAccounts=(part:typeof primaryPart)=>accounts.filter(account=>!account.archived&&(!part||account.currency===part.currency));
  const activeCategories=useMemo(()=>categories.filter(item=>!item.archived&&item.type===(draft.type==="income"?"income":"expense")).sort((left,right)=>(left.order??0)-(right.order??0)||left.name.localeCompare(right.name,"ru")),[categories,draft.type]);
  const updateAccount=(id:string,destination=false)=>setDraft(current=>{const account=accounts.find(item=>item.id===id);if(!account)return current;const target=current.parts?.find(part=>destination?part.direction==="in":current.type==="transfer"?part.direction==="out":true)??current.parts?.[0];const parts=current.parts?.map(part=>part.id===target?.id?{...part,accountId:id,currency:account.currency}:part);if(destination)return {...current,destinationAccountId:id,parts};return {...current,accountId:id,parts,relatedAccountIds:current.relatedAccountIds?.map(value=>value===target?.accountId?id:value)};});
  const saveAmount=()=>{const value=Number(amountInput.replace(/\s/g,"").replace(",","."));if(!Number.isFinite(value)||value<=0)return;setDraft(current=>{const target=current.parts?.find(part=>current.type==="transfer"?part.direction==="out":true)??current.parts?.[0];const previousAmount=target?.amount??current.amount;if(!previousAmount)return current;const ratio=value/previousAmount;return {...current,amount:current.amount*ratio,baseAmount:(current.baseAmount??current.amount)*ratio,parts:current.parts?.map(part=>({...part,amount:part.amount*ratio,inputAmount:part.inputAmount===undefined?undefined:part.inputAmount*ratio,baseAmount:part.baseAmount*ratio})),allocations:current.allocations?.map(allocation=>({...allocation,amount:allocation.amount*ratio,baseAmount:allocation.baseAmount*ratio}))}});setView("main")};
  const nextDraft=()=>{const {id,revisions,...next}=draft;return next};
  const commit=()=>{if(recurring){setView("scope");return}onSave(nextDraft());onClose()};
  const commitRecurring=(scope:"one"|"following")=>{recurring?.onSave(nextDraft(),scope);onClose()};
  const title=draft.type==="income"?"Доход":draft.type==="expense"?"Расход":draft.type==="transfer"?"Перевод":"Операция";
  const headerAction=<button type="button" className="sheet-icon-action" aria-label="Подробнее" onClick={()=>setView("details")}><Info size={20}/></button>;
  const footer=view==="main"?(archived?<div className="transaction-editor-actions"><button type="button" className="small-button" onClick={onRestore}><RotateCcw size={16}/> Восстановить</button><button type="button" className="danger" onClick={onDelete}><Trash2 size={16}/> Удалить</button></div>:recurring?<button type="button" className="primary-button" disabled={!dirty} onClick={commit}>Сохранить изменения</button>:<div className="transaction-editor-actions"><button type="button" className="small-button" onClick={onArchive}><Archive size={16}/> Архивировать</button><button type="button" className="primary-button" disabled={!dirty||!editable} onClick={commit}>Сохранить изменения</button></div>):undefined;
  return <MobileSheet open draggable={false} title={view==="details"?"Подробнее":"Редактирование операции"} headerAction={headerAction} onClose={onClose} className="transaction-editor-sheet" footer={footer}>
    {view==="main"&&<div className="transaction-editor">
      <div className="transaction-editor-summary"><span>{title}</span><strong>{formatMoney(primaryPart?.amount??draft.amount,primaryAccount?.currency)}</strong></div>
      <PropertyRow label={draft.type==="transfer"?"Счёт списания":"Счёт"} value={primaryAccount?`${primaryAccount.icon} ${primaryAccount.name}`:"Не выбран"} onClick={editable?()=>setView("account"):undefined}/>
      {draft.type==="transfer"&&<PropertyRow label="Счёт получения" value={destinationAccount?`${destinationAccount.icon} ${destinationAccount.name}`:"Не выбран"} onClick={editable?()=>setView("destination"):undefined}/>}
      {(draft.type==="income"||draft.type==="expense")&&<PropertyRow label="Категория" value={category?`${category.icon} ${category.name}`:"Без категории"} onClick={editable?()=>setView("category"):undefined}/>}
      <PropertyRow label="Сумма" value={formatMoney(primaryPart?.amount??draft.amount,primaryAccount?.currency)} onClick={editable?()=>{setAmountInput(String(primaryPart?.amount??draft.amount));setView("amount")}:undefined}/>
      <PropertyRow label="Дата" value={formatOperationDate(draft.date)} onClick={editable?()=>setView("date"):undefined}/>
      <PropertyRow label="Комментарий" value={draft.comment||"Добавить"} muted={!draft.comment} onClick={editable?()=>setView("comment"):undefined}/>
      {draft.type==="transfer"&&<PropertyRow label="Валюта" value={primaryPart?.currency??primaryAccount?.currency??"RUB"}/>}
      {archived&&<p className="transaction-editor-notice">В архиве: операция сохранена в ленте, но исключена из аналитики.</p>}
      {!editable&&!archived&&<p className="transaction-editor-notice">Эта операция уже закрыта и доступна только для просмотра.</p>}
    </div>}
    {view==="account"&&<AccountSelector title={draft.type==="transfer"?"Счёт списания":"Счёт"} accounts={compatibleAccounts(primaryPart)} onPick={id=>{updateAccount(id);setView("main")}} onBack={()=>setView("main")}/>}
    {view==="destination"&&<AccountSelector title="Счёт получения" accounts={compatibleAccounts(destinationPart)} onPick={id=>{updateAccount(id,true);setView("main")}} onBack={()=>setView("main")}/>}
    {view==="category"&&<CategorySelector categories={activeCategories} onPick={id=>{setDraft(current=>({...current,categoryId:id}));setView("main")}} onBack={()=>setView("main")}/>}
    {view==="amount"&&<FocusedField title="Сумма" onBack={()=>setView("main")}><label>Новая сумма<input autoFocus inputMode="decimal" value={amountInput} onChange={event=>setAmountInput(event.target.value)} placeholder="0"/></label><button type="button" className="primary-button" onClick={saveAmount}>Готово</button></FocusedField>}
    {view==="date"&&<FocusedField title="Дата" onBack={()=>setView("main")}><label>Дата операции<input autoFocus type="date" value={draft.date} onChange={event=>setDraft(current=>({...current,date:event.target.value}))}/></label><button type="button" className="primary-button" onClick={()=>setView("main")}>Готово</button></FocusedField>}
    {view==="comment"&&<FocusedField title="Комментарий" onBack={()=>setView("main")}><label>Комментарий<textarea autoFocus rows={5} value={draft.comment??""} onChange={event=>setDraft(current=>({...current,comment:event.target.value||undefined}))} placeholder="Добавьте комментарий"/></label><button type="button" className="primary-button" onClick={()=>setView("main")}>Готово</button></FocusedField>}
    {view==="details"&&<OperationDetails transaction={draft} auditEvents={auditEvents} onBack={()=>setView("main")}/>}
    {view==="scope"&&<section className="transaction-focused-field transaction-recurring-scope"><button type="button" className="back-inline" onClick={()=>setView("main")}>← К редактированию</button><h3>Применить изменения к будущим операциям?</h3><p>Граница серии — дата выбранной операции. Более ранние occurrences останутся прежними.</p><button type="button" className="small-button" onClick={()=>commitRecurring("one")}>Только к этой</button><button type="button" className="primary-button" onClick={()=>commitRecurring("following")}>К этой и всем последующим</button></section>}
  </MobileSheet>;
}

function PropertyRow({label,value,onClick,muted=false}:{label:string;value:string;onClick?:()=>void;muted?:boolean}){const content=<><span>{label}</span><b className={muted?"muted":""}>{value}</b>{onClick&&<ChevronRight size={18}/>}</>;return onClick?<button type="button" className="transaction-property-row" onClick={onClick}>{content}</button>:<div className="transaction-property-row">{content}</div>}
function FocusedField({title,onBack,children}:{title:string;onBack:()=>void;children:ReactNode}){return <section className="transaction-focused-field"><button type="button" className="back-inline" onClick={onBack}>← К операции</button><h3>{title}</h3>{children}</section>}
function AccountSelector({title,accounts,onPick,onBack}:{title:string;accounts:Account[];onPick:(id:string)=>void;onBack:()=>void}){return <section className="transaction-focused-field"><button type="button" className="back-inline" onClick={onBack}>← К операции</button><h3>{title}</h3><div className="transaction-selector-list">{accounts.map(account=><button type="button" key={account.id} onClick={()=>onPick(account.id)}><span>{account.icon}</span><span><b>{account.name}</b><small>{account.currency}</small></span><ChevronRight size={18}/></button>)}{!accounts.length&&<div className="empty">Нет подходящих активных счетов в валюте операции.</div>}</div></section>}
function CategorySelector({categories,onPick,onBack}:{categories:Category[];onPick:(id:string)=>void;onBack:()=>void}){return <section className="transaction-focused-field"><button type="button" className="back-inline" onClick={onBack}>← К операции</button><h3>Категория</h3><div className="transaction-selector-list">{categories.map(category=><button type="button" key={category.id} onClick={()=>onPick(category.id)}><span>{category.icon}</span><span><b>{category.name}</b><small>{category.type==="income"?"Доход":"Расход"}</small></span><ChevronRight size={18}/></button>)}{!categories.length&&<div className="empty">Нет активных категорий этого типа.</div>}</div></section>}
function OperationDetails({transaction,auditEvents,onBack}:{transaction:Transaction;auditEvents:AuditEvent[];onBack:()=>void}){const parts=transaction.parts??[];return <section className="transaction-focused-field transaction-technical-details"><button type="button" className="back-inline" onClick={onBack}>← К редактированию</button><h3>Подробнее</h3><PropertyRow label="Создана" value={auditEvents.at(-1)?.createdAt?new Date(auditEvents.at(-1)!.createdAt).toLocaleString("ru-RU"):"Нет данных"}/><PropertyRow label="ID операции" value={transaction.id}/>{parts.some(part=>part.operationGroupId)&&<PropertyRow label="ID группы" value={[...new Set(parts.map(part=>part.operationGroupId).filter(Boolean))].join(", ")}/>} {transaction.importSource&&<PropertyRow label="Источник" value={transaction.importSource}/>}<h4>История изменений</h4>{auditEvents.length?<div className="transaction-audit-list">{auditEvents.slice().reverse().map(event=><div key={event.id}><b>{event.action}</b><small>{new Date(event.createdAt).toLocaleString("ru-RU")}</small>{event.details&&<small>{event.details}</small>}</div>)}</div>:<p className="muted">История изменений пока пуста.</p>}</section>}
function formatOperationDate(value:string){return new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"long",year:"numeric"}).format(new Date(`${value}T12:00:00`))}
