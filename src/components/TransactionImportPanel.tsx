"use client";

import { ChangeEvent, useMemo, useRef, useState } from "react";
import { FileSpreadsheet, Upload, X } from "lucide-react";
import { AccountType, Category, FinanceState, ImportReconciliationReport } from "@/lib/types";
import { ImportField, ImportMapping, parseDelimited, prepareTransactionImport, suggestImportMapping, TransactionImportPlan, UnknownCategoryMode } from "@/lib/transactionImport";
import { isMoneyOkCsv, MoneyOkAccountOverride, MoneyOkCategoryOverride, MoneyOkImportModel, MoneyOkImportPlan, normalizeMoneyOkImport, parseMoneyOkCsv } from "@/lib/moneyOkImport";
import { EXPENSE_CATEGORY_ICONS, INCOME_CATEGORY_ICONS } from "@/lib/categoryAppearance";

const FIELDS:Array<{id:ImportField;label:string}>=[
  {id:"ignore",label:"Не импортировать"},{id:"date",label:"Дата *"},{id:"amount",label:"Сумма *"},{id:"account",label:"Счёт *"},{id:"category",label:"Категория"},{id:"group",label:"Группа категории / счёт назначения"},{id:"type",label:"Тип операции"},{id:"currency",label:"Валюта"},{id:"title",label:"Название"},{id:"comment",label:"Комментарий"},{id:"event",label:"Событие"}
];
const ACCOUNT_TYPES:Array<{value:AccountType;label:string}>=[
  {value:"bank_account",label:"Банковский счёт"},{value:"cash",label:"Наличные"},{value:"debit_card",label:"Дебетовая карта"},{value:"credit_card",label:"Кредитная карта"},{value:"loan",label:"Кредит или рассрочка"},{value:"savings_account",label:"Накопительный счёт"},{value:"deposit",label:"Вклад"},{value:"brokerage",label:"Брокерский счёт"},{value:"crypto_wallet",label:"Криптокошелёк"},{value:"electronic_wallet",label:"Электронный кошелёк"},{value:"other",label:"Другой"}
];

export function MoneyOkImportReview({state,model,fileName,onImport,onCancel,onImported}:{state:FinanceState;model:MoneyOkImportModel;fileName:string;onImport:(plan:TransactionImportPlan)=>void;onCancel?:()=>void;onImported?:()=>void}){
  const [accountOverrides,setAccountOverrides]=useState<Record<string,MoneyOkAccountOverride>>({});
  const [categoryOverrides,setCategoryOverrides]=useState<Record<string,MoneyOkCategoryOverride>>({});
  const [done,setDone]=useState("");
  const batchId=useRef(`moneyok-${model.fileHash}-${Date.now().toString(36)}`);
  const plan=useMemo(()=>{const started=performance.now();const base=normalizeMoneyOkImport(model,state,"create",accountOverrides,categoryOverrides);const modelMs=performance.now()-started;const reconciliationStarted=performance.now();const reconciliation=moneyOkReport(base);const reconciliationMs=performance.now()-reconciliationStarted;const fileReadMs=model.fileReadMs??0,parseMs=model.parseMs??0;return{...base,importMeta:{batchId:batchId.current,fileName,fileHash:model.fileHash,source:"moneyok" as const,mergedCategoryCount:base.moneyOk.categoryStats.merged,reviewCount:base.moneyOk.categoryStats.needsReview,reconciliation,performance:{fileReadMs,parseMs,modelMs,reconciliationMs,writeMs:0,totalMs:fileReadMs+parseMs+modelMs+reconciliationMs,maxUiDelayMs:model.maxUiDelayMs}}}},[model,state,accountOverrides,categoryOverrides,fileName]);
  const reconciliationOk=plan.moneyOk.reconciliation.every(item=>item.ok);
  const canImport=reconciliationOk&&Boolean(plan.transactions.length||plan.adjustments.length||plan.accounts.length||(plan.accountUpdates?.length??0)||plan.categories.length||(plan.categoryUpdates?.length??0));

  function commit(){
    onImport(plan);
    setDone(`Распознано: ${plan.recognizedRows}. Операций: ${plan.transactions.length}. Категорий создано: ${plan.moneyOk.categoryStats.created}, объединено: ${plan.moneyOk.categoryStats.merged}, требуют проверки: ${plan.moneyOk.categoryStats.needsReview}. Snapshot reconciliation: успешно.`);
    onImported?.();
  }

  return <section className="panel transaction-import-panel moneyok-import-review">
    <div className="panel-title"><div><h2><FileSpreadsheet size={19}/> Импорт Money OK</h2><small>Специальный перенос snapshot, операций и связанных переводов</small></div>{onCancel&&<button className="icon-button" aria-label="Закрыть импорт Money OK" onClick={onCancel}><X size={18}/></button>}</div>
    <div className="import-file-head"><b>{fileName}</b></div>
    <div className="moneyok-summary"><b>Формат Money OK распознан</b><span>Snapshot-счетов: {plan.moneyOk.snapshotAccounts}</span><span>Валюты: {plan.moneyOk.currencies.join(", ")}</span>{plan.moneyOk.ignoredRows>0&&<span>Технических строк пропущено: {plan.moneyOk.ignoredRows}</span>}</div>
    <div className="import-warning-list">{plan.moneyOk.warnings.map(item=><p key={item}>⚠ {item}</p>)}</div>
    <details className="moneyok-account-preview" open><summary>Проверить счета ({plan.moneyOk.accounts.length})</summary>{plan.moneyOk.accounts.map(account=><div className="moneyok-account-row" key={account.key}>
      <div><b>{account.name}</b><small>{account.snapshotBalance===undefined?"Без snapshot":`${account.snapshotBalance} ${account.currency} · ${account.snapshotDate}`}</small><small>{account.existing?"Существующий счёт":"Новый счёт"} · {account.typeReason} · уверенность {Math.round((account.confidence?.score??0)*100)}%{account.confidence?.requiresReview?" · требует проверки":""}</small></div>
      <select aria-label={`Тип счета ${account.name}`} value={account.suggestedType} onChange={event=>setAccountOverrides(value=>({...value,[account.key]:{...value[account.key],type:event.target.value as AccountType}}))}>{ACCOUNT_TYPES.map(type=><option key={type.value} value={type.value}>{type.label}</option>)}</select>
      <label title="Money OK не передаёт признак архива"><input type="checkbox" checked={account.archived} onChange={event=>setAccountOverrides(value=>({...value,[account.key]:{...value[account.key],archived:event.target.checked}}))}/> Архивный (уточнить)</label>
    </div>)}</details>
    <CategoryImportPreview state={state} plan={plan} onOverride={(key,override)=>setCategoryOverrides(value=>({...value,[key]:{...value[key],...override}}))}/>
    <details className="import-issues"><summary>Уверенность решений ({plan.moneyOk.decisions.filter(item=>item.confidence.requiresReview).length} требуют проверки)</summary>{plan.moneyOk.decisions.map(item=><div key={item.id}><p className={item.confidence.requiresReview?"warning":"ok"}>{item.confidence.requiresReview?"⚠":"✓"} {item.label}: {item.value} · {Math.round(item.confidence.score*100)}%</p>{item.confidence.factors.map(factor=><small key={factor.id}>{factor.label}: {factor.reason}</small>)}</div>)}</details>
    <details className="import-issues"><summary>Reconciliation: {plan.moneyOk.reconciliation.filter(item=>item.ok).length}/{plan.moneyOk.reconciliation.length}</summary>{plan.moneyOk.reconciliation.map(item=><p key={`${item.recordIndex}-${item.accountId}`} className={item.ok?"ok":"error"}>{item.ok?"✓":"✕"} {item.accountName}: ожидается {item.expected} {item.currency}, рассчитано {item.actual}</p>)}</details>
    {plan.importMeta?.reconciliation&&<section className={`import-reconciliation ${plan.importMeta.reconciliation.status}`}><h3>Итоговая сверка</h3>{plan.importMeta.reconciliation.checks.map(item=><p key={item.id}>{item.status==="passed"?"✓":item.status==="warning"?"⚠":"✕"} {item.label}: {item.value}</p>)}</section>}
    {plan.moneyOk.unresolvedReferences.length>0&&<details className="import-issues"><summary>Несвязанные переводы: {plan.moneyOk.unresolvedReferences.length}</summary>{plan.moneyOk.unresolvedReferences.slice(0,30).map(item=><p key={`${item.recordIndex}-${item.value}`}>Строка {item.recordIndex+1}: {item.value}. Денежное движение сохранится без вымышленного счёта назначения.</p>)}</details>}
    <div className="import-preview-grid"><span><b>{plan.recognizedRows}</b><small>финансовых строк</small></span><span><b>{plan.moneyOk.ignoredRows}</b><small>технических строк</small></span><span><b>{plan.issues.length}</b><small>ошибочных</small></span><span><b>{plan.adjustments.length}</b><small>корректировок</small></span><span><b>{plan.transactions.length}</b><small>операций</small></span><span><b>{plan.accounts.length}</b><small>новых счетов</small></span><span><b>{plan.accountUpdates?.length??0}</b><small>обновлений счетов</small></span><span><b>{plan.categories.length}</b><small>новых категорий</small></span><span><b>{plan.duplicates}</b><small>дубликатов</small></span></div>
    {plan.issues.length>0&&<details className="import-issues"><summary>Ошибочные строки: {plan.issues.length}</summary>{plan.issues.slice(0,30).map(issue=><p key={`${issue.row}-${issue.reason}`}>Строка {issue.row}: {issue.reason}</p>)}</details>}
    <div className="backup-confirm">{onCancel&&<button className="small-button" onClick={onCancel}>Отмена</button>}<button className="primary-button" disabled={!canImport} onClick={commit}>Импортировать атомарно</button></div>
    {done&&<div className="backup-success">{done}</div>}
  </section>;
}

function CategoryImportPreview({state,plan,onOverride}:{state:FinanceState;plan:MoneyOkImportPlan;onOverride:(key:string,override:MoneyOkCategoryOverride)=>void}){
  const stats=plan.moneyOk.categoryStats;
  const targetCategories=uniqueCategories([...state.categories,...plan.categories]);
  const statusLabel:Record<MoneyOkImportPlan["moneyOk"]["categories"][number]["status"],string>={exact:"Совпало",matched:"Сопоставлено",created:"Будет создано",needs_review:"Требует проверки"};
  return <details className="moneyok-category-preview" open>
    <summary>Проверить категории ({stats.found})</summary>
    <div className="category-import-stats">
      <span><b>{stats.merged}</b><small>объединено</small></span><span><b>{stats.created}</b><small>создано</small></span><span><b>{stats.iconsAutomatic}</b><small>иконок автоматически</small></span><span className={stats.needsReview?"warning":""}><b>{stats.needsReview}</b><small>требуют проверки</small></span>
    </div>
    {stats.lowConfidence.length>0&&<div className="category-review-warning"><b>Низкая уверенность:</b> {stats.lowConfidence.join(", ")}. Назначена нейтральная иконка — решение можно изменить ниже.</div>}
    <div className="moneyok-category-table" role="table" aria-label="Предпросмотр категорий Money OK">
      <div className="moneyok-category-head" role="row"><span>Категория Money OK</span><span>Категория FinOK</span><span>Иконка</span><span>Статус</span></div>
      {plan.moneyOk.categories.map(item=>{
        const options=targetCategories.filter(category=>category.type===item.type);
        const icons=uniqueStrings([item.icon,...(item.type==="income"?INCOME_CATEGORY_ICONS:EXPENSE_CATEGORY_ICONS)]);
        return <div className={`moneyok-category-row ${item.status}`} role="row" key={item.key}>
          <div><b>{item.sourceName}</b><small>{item.sourceParentName?`Родитель: ${item.sourceParentName} · `:""}{item.type==="income"?"Доход":"Расход"}</small></div>
          <label><span className="mobile-field-label">Категория FinOK</span><select aria-label={`Категория FinOK для ${item.sourceName}`} value={item.createdForSource?"__create__":item.targetCategoryId} onChange={event=>event.target.value==="__create__"?onOverride(item.key,{createNew:true,targetId:undefined,icon:undefined}):onOverride(item.key,{createNew:false,targetId:event.target.value,icon:undefined})}><option value="__create__">Создать «{item.sourceName}»</option>{options.map(category=><option key={category.id} value={category.id}>{category.icon} {category.name}{category.parentId?" · подкатегория":""}</option>)}</select></label>
          <label className="moneyok-icon-select"><span className="mobile-field-label">Иконка</span><select aria-label={`Иконка категории ${item.sourceName}`} value={item.icon} onChange={event=>onOverride(item.key,{icon:event.target.value})}>{icons.map(icon=><option key={icon} value={icon}>{icon}</option>)}</select></label>
          <div className="category-match-status"><span className={`category-status ${item.status}`}>{item.icon} {statusLabel[item.status]}</span><small>{Math.round((item.status==="created"||item.status==="needs_review"?item.iconConfidence:item.confidence)*100)}% · {item.reason}</small>{item.explanation&&<details><summary>Почему выбрано</summary>{item.explanation.factors.map(factor=><p key={factor.id}>{factor.label}: {Math.round(factor.score*100)}% · {factor.reason}</p>)}</details>}</div>
        </div>})}
    </div>
  </details>;
}

function uniqueCategories(categories:Category[]){return[...new Map(categories.map(item=>[item.id,item])).values()]}
function uniqueStrings(values:string[]){return[...new Set(values)]}
function moneyOkReport(plan:MoneyOkImportPlan):ImportReconciliationReport{const balancesOk=plan.moneyOk.reconciliation.filter(item=>item.ok).length;const operationsFound=plan.transactions.length+plan.duplicates;const reviews=plan.moneyOk.categoryStats.needsReview;const warnings=plan.moneyOk.warnings.length;const checks:ImportReconciliationReport["checks"]=[{id:"accounts",label:"Счета",status:"passed",value:`${plan.moneyOk.accounts.length}/${plan.moneyOk.accounts.length}`},{id:"balances",label:"Балансы",status:balancesOk===plan.moneyOk.reconciliation.length?"passed":"failed",value:`${balancesOk}/${plan.moneyOk.reconciliation.length}`},{id:"operations",label:"Операции",status:plan.issues.length?"warning":"passed",value:`${plan.transactions.length}/${operationsFound}`,details:plan.issues.map(item=>`Строка ${item.row}: ${item.reason}`).slice(0,20)},{id:"categories",label:"Категории",status:reviews?"warning":"passed",value:reviews?`${reviews} требуют проверки`:"Все сопоставлены"},{id:"archive",label:"Архивность",status:"warning",value:"Нет данных в Money OK"},{id:"transfers",label:"Связи переводов",status:plan.moneyOk.unresolvedReferences.length?"warning":"passed",value:plan.moneyOk.unresolvedReferences.length?`${plan.moneyOk.unresolvedReferences.length} без связи`:"Все связи корректны"}];const errors=checks.filter(item=>item.status==="failed").length+plan.issues.length;return{status:checks.some(item=>item.status==="failed")?"failed":checks.some(item=>item.status==="warning")?"warning":"passed",checks,quality:{accountsImported:plan.moneyOk.accounts.length,accountsFound:plan.moneyOk.accounts.length,operationsImported:plan.transactions.length,operationsFound,balanceMatchPercent:plan.moneyOk.reconciliation.length?Math.round(balancesOk/plan.moneyOk.reconciliation.length*100):100,currencyMatchPercent:plan.moneyOk.warnings.some(item=>/курс|баланс/i.test(item))?0:100,categoryAutoMatchPercent:plan.moneyOk.categoryStats.found?Math.round((plan.moneyOk.categoryStats.found-reviews)/plan.moneyOk.categoryStats.found*100):100,reviewPercent:plan.moneyOk.categoryStats.found?Math.round(reviews/plan.moneyOk.categoryStats.found*100):0,errors,warnings,lostData:plan.issues.length}}}

export function TransactionImportPanel({state,onImport}:{state:FinanceState;onImport:(plan:TransactionImportPlan)=>void}){
  const input=useRef<HTMLInputElement>(null);
  const [fileName,setFileName]=useState("");
  const [headers,setHeaders]=useState<string[]>([]);
  const [rows,setRows]=useState<Record<string,string>[]>([]);
  const [mapping,setMapping]=useState<ImportMapping>({});
  const [categoryMode,setCategoryMode]=useState<UnknownCategoryMode>("create");
  const [done,setDone]=useState("");
  const [moneyOk,setMoneyOk]=useState<MoneyOkImportModel|null>(null);
  const plan=useMemo<TransactionImportPlan|null>(()=>rows.length?prepareTransactionImport(rows,mapping,state,categoryMode):null,[rows,mapping,state,categoryMode]);

  function read(event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0];event.target.value="";if(!file)return;
    setFileName(file.name);setDone("");
    const readStarted=performance.now();const reader=new FileReader();reader.onload=()=>{const fileReadMs=performance.now()-readStarted;const text=String(reader.result);const parsed=parseDelimited(text);if(isMoneyOkCsv(parsed.headers)){const parseStarted=performance.now();const model=parseMoneyOkCsv(text);setMoneyOk({...model,fileReadMs,parseMs:performance.now()-parseStarted});setHeaders([]);setRows([]);return}setMoneyOk(null);setHeaders(parsed.headers);setRows(parsed.rows);setMapping(suggestImportMapping(parsed.headers))};reader.readAsText(file);
  }
  function assign(header:string,field:ImportField){setMapping(current=>{const next={...current};for(const key of Object.keys(next) as Array<keyof ImportMapping>)if(next[key]===header)delete next[key];if(field!=="ignore")next[field]=header;return next})}
  function reset(){setHeaders([]);setRows([]);setFileName("");setMoneyOk(null)}

  if(moneyOk)return <MoneyOkImportReview state={state} model={moneyOk} fileName={fileName} onImport={onImport} onCancel={reset}/>;
  const canImport=Boolean(plan&&mapping.date&&mapping.amount&&mapping.account&&(plan.transactions.length||plan.adjustments.length||plan.accounts.length));
  return <section className="panel transaction-import-panel"><div className="panel-title"><div><h2><FileSpreadsheet size={19}/> Импорт CSV/TSV</h2><small>Сначала предпросмотр, затем атомарное сохранение</small></div></div><button className="small-button" onClick={()=>input.current?.click()}><Upload size={17}/> Выбрать файл</button><input ref={input} hidden type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values,text/plain" onChange={read}/>{headers.length>0&&<div className="import-workspace"><div className="import-file-head"><b>{fileName}</b><button className="delete" onClick={reset}><X size={16}/></button></div>
    <div className="column-mapping"><strong>Сопоставление колонок</strong>{headers.map(header=>{const selected=(Object.entries(mapping).find(([,column])=>column===header)?.[0]??"ignore") as ImportField;return <label key={header}><span>{header}</span><select value={selected} onChange={event=>assign(header,event.target.value as ImportField)}>{FIELDS.map(field=><option value={field.id} key={field.id}>{field.label}</option>)}</select></label>})}</div>
    <label className="import-category-mode"><span>Неизвестные категории</span><select value={categoryMode} onChange={event=>setCategoryMode(event.target.value as UnknownCategoryMode)}><option value="create">Создавать автоматически</option><option value="empty">Оставлять без категории</option></select></label>
    {plan&&<><div className="import-preview-grid"><span><b>{plan.recognizedRows}</b><small>распознано</small></span><span><b>{plan.issues.length+plan.duplicates}</b><small>пропущено</small></span><span><b>{plan.issues.length}</b><small>ошибочных</small></span><span><b>{plan.adjustments.length}</b><small>корректировок</small></span><span><b>{plan.transactions.length}</b><small>операций</small></span><span><b>{plan.accounts.length}</b><small>новых счетов</small></span><span><b>{plan.categories.length}</b><small>новых категорий</small></span><span><b>{plan.duplicates}</b><small>из этого файла уже есть</small></span></div>{plan.issues.length>0&&<details className="import-issues"><summary>Ошибочные строки: {plan.issues.length}</summary>{plan.issues.slice(0,30).map(issue=><p key={`${issue.row}-${issue.reason}`}>Строка {issue.row}: {issue.reason}</p>)}</details>}<div className="backup-confirm"><button className="small-button" onClick={reset}>Отмена</button><button className="primary-button" disabled={!canImport} onClick={()=>{onImport({...plan,importMeta:{batchId:`finok-csv-${Date.now().toString(36)}`,fileName,fileHash:fileName,source:"finok_csv"}});setDone(`Распознано: ${plan.recognizedRows}. Создано операций: ${plan.transactions.length}.`);reset()}}>Импортировать атомарно</button></div></>}</div>}{done&&<div className="backup-success">{done}</div>}</section>;
}
