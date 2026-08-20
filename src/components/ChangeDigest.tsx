"use client";

import {useEffect,useMemo,useState} from "react";
import {ChevronRight, X} from "lucide-react";
import {generateChangeDigest,unreadChangeDigest} from "@/lib/changeDigest";
import type {ChangeDigestItem,ChangeDigestPreferences,FinanceState} from "@/lib/types";
import {MobileSheet} from "@/components/MobileSheet";

type Props={state:FinanceState;balances:Record<string,number>;sinceAt?:string;onMarkSeen:(ids:string[])=>void;onMarkViewed:(ids:string[])=>void;onPreferences:(patch:Partial<ChangeDigestPreferences>)=>void;onNavigate:(url:string)=>void;hideCard?:boolean;open?:boolean;onOpenChange?:(open:boolean)=>void};

export function ChangeDigest({state,balances,sinceAt,onMarkSeen,onMarkViewed,onPreferences,onNavigate,hideCard=false,open:controlledOpen,onOpenChange}:Props){
  const today=new Date().toISOString().slice(0,10);const items=useMemo(()=>generateChangeDigest(state,{since:sinceAt,today,balances,preferences:state.changeDigestPreferences}),[state,sinceAt,today,balances]);const unread=useMemo(()=>unreadChangeDigest(items,state.seenDigestItemIds),[items,state.seenDigestItemIds]);
  const [localOpen,setLocalOpen]=useState(false),[snapshot,setSnapshot]=useState<ChangeDigestItem[]>([]),[filter,setFilter]=useState("all");
  const open=controlledOpen??localOpen;
  const setOpen=(value:boolean)=>{if(controlledOpen===undefined)setLocalOpen(value);onOpenChange?.(value)};
  const openReport=()=>{setSnapshot(unread);setFilter("all");setOpen(true)};
  useEffect(()=>{if(open&&snapshot.length===0){setSnapshot(unread);setFilter("all")}},[open,unread,snapshot.length]);
  const finishReport=()=>{onMarkViewed(snapshot.map(item=>item.id));setOpen(false)};
  const dismiss=()=>onMarkViewed(unread.map(item=>item.id));
  const navigate=(item:ChangeDigestItem)=>{if(open)onMarkViewed(snapshot.map(value=>value.id));else onMarkSeen([item.id]);if(item.actionUrl)onNavigate(item.actionUrl);setOpen(false)};
  const filtered=filter==="all"?snapshot:snapshot.filter(item=>item.type===filter);const groups=groupItems(filtered,today);const preferences=state.changeDigestPreferences!;
  return <>
    {!hideCard&&unread.length>0&&<section className="change-digest-card" data-testid="change-digest-card"><div className="panel-title"><div><h2>Что изменилось</h2><small>После прошлого визита</small></div><div className="change-digest-head-actions"><span>{unread.length}</span><button type="button" className="change-digest-dismiss" aria-label="Закрыть изменения" title="Закрыть" onClick={dismiss}><X size={16}/></button></div></div><strong>{unread.length} {plural(unread.length,"новое событие","новых события","новых событий")}</strong><div className="change-digest-preview">{unread.slice(0,3).map(item=><button key={item.id} onClick={()=>navigate(item)}><i className={item.severity}/><span><b>{item.title}</b><small>{item.description}</small></span><ChevronRight size={18}/></button>)}</div><button className="small-button change-digest-open" onClick={openReport}>Показать всё</button></section>}
    <MobileSheet open={open} title="Что изменилось" description="Значимые изменения после прошлого просмотра" onClose={finishReport} className="change-digest-sheet" initialFocus="sheet" footer={<button className="primary" onClick={finishReport}>Готово</button>}>
      <div className="change-digest-toolbar"><label>Фильтр<select aria-label="Фильтр изменений" value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">Все типы</option>{[...new Set(snapshot.map(item=>item.type))].map(type=><option value={type} key={type}>{typeLabel(type)}</option>)}</select></label><button className="small-button" onClick={finishReport}>Отметить всё прочитанным</button></div>
      <details className="change-digest-settings"><summary>Настройки значимости</summary><div><label>Минимальная сумма<input inputMode="decimal" type="number" min="0" defaultValue={preferences.minimumAmount} onBlur={event=>onPreferences({minimumAmount:Math.max(0,Number(event.target.value)||0)})}/></label><label className="switch-line"><input type="checkbox" checked={preferences.showRegularOperations} onChange={event=>onPreferences({showRegularOperations:event.target.checked})}/>Показывать обычные операции</label><label className="switch-line"><input type="checkbox" checked={preferences.importantOnly} onChange={event=>onPreferences({importantOnly:event.target.checked})}/>Показывать только важное</label><fieldset><legend>Скрыть изменения счетов</legend>{state.accounts.map(account=><label className="switch-line" key={account.id}><input type="checkbox" checked={preferences.hiddenAccountIds.includes(account.id)} onChange={event=>onPreferences({hiddenAccountIds:event.target.checked?[...preferences.hiddenAccountIds,account.id]:preferences.hiddenAccountIds.filter(id=>id!==account.id)})}/>{account.icon} {account.name}</label>)}</fieldset></div></details>
      <div className="change-digest-groups" aria-live="polite">{groups.map(group=><section key={group.label}><h3>{group.label}</h3>{group.items.map(item=><DigestRow item={item} key={item.id} onNavigate={()=>navigate(item)}/>)}</section>)}{!filtered.length&&<div className="empty">По выбранному фильтру изменений нет.</div>}</div>
    </MobileSheet>
  </>;
}

function DigestRow({item,onNavigate}:{item:ChangeDigestItem;onNavigate:()=>void}){const content=<><i className={item.severity}/><span><b>{item.title}</b><small>{item.description}</small></span>{item.actionUrl&&<ChevronRight size={18}/>}</>;if(item.type==="new_operations")return <details className="change-digest-row grouped"><summary><i className={item.severity}/><span><b>{item.title}</b></span><ChevronRight size={18}/></summary><div><p>{item.description}</p><button className="small-button" onClick={onNavigate}>Открыть операции</button></div></details>;return <button className="change-digest-row" onClick={onNavigate}>{content}</button>}
function groupItems(items:ChangeDigestItem[],today:string){const yesterday=new Date(`${today}T00:00:00Z`);yesterday.setUTCDate(yesterday.getUTCDate()-1);const previous=yesterday.toISOString().slice(0,10);return[{label:"Сегодня",items:items.filter(item=>item.occurredAt.slice(0,10)===today)},{label:"Вчера",items:items.filter(item=>item.occurredAt.slice(0,10)===previous)},{label:"Ранее",items:items.filter(item=>item.occurredAt.slice(0,10)<previous)}].filter(group=>group.items.length)}
function typeLabel(type:ChangeDigestItem["type"]){return({new_operations:"Операции",balance_change:"Баланс",account_change:"Счета",rate_change:"Ставки",payment_due:"Платежи",payment_overdue:"Просрочки",grace_period:"Льготный период",import_completed:"Импорт",drafts_pending:"Черновики",review_required:"Проверка",budget_deviation:"Бюджет",subscription_detected:"Подписки",forecast_risk:"Прогноз"})[type]}
function plural(value:number,one:string,few:string,many:string){const mod10=value%10,mod100=value%100;return mod10===1&&mod100!==11?one:mod10>=2&&mod10<=4&&(mod100<12||mod100>14)?few:many}
