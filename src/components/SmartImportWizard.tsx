"use client";

import { ChangeEvent, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, FileSpreadsheet, LoaderCircle, RotateCcw, ShieldCheck, Upload, X } from "lucide-react";
import type { FinanceState, ImportBatchRecord } from "@/lib/types";
import { prepareSmartImport } from "@/services/importPipeline";
import type { ImportAnswers, ImportColumnMapping, ImportCommitResult, ImportField, ImportFileInput, ImportRollbackResult, SmartImportPreview } from "@/types/import";

const FIELD_LABELS:Record<ImportField,string>={
  entity:"Сущность",date:"Дата",amount:"Сумма",currency:"Валюта",account:"Счёт / источник",destinationAccount:"Счёт назначения",category:"Категория",icon:"Иконка",type:"Тип операции",title:"Название",comment:"Комментарий",accountType:"Тип счёта",balance:"Начальный баланс",productType:"Тип продукта",interestRate:"Годовая ставка",interestFrequency:"Начисление процентов",capitalization:"Капитализация",startDate:"Дата начала",endDate:"Дата окончания",assetType:"Тип актива",assetName:"Название актива",quantity:"Количество",unitPrice:"Цена единицы",commission:"Комиссия",rateToRub:"Курс к RUB",allocations:"Распределение по категориям",payments:"Источники оплаты"
};
const FIELDS=Object.entries(FIELD_LABELS) as Array<[ImportField,string]>;
const KIND_LABELS:Record<string,string>={account:"Счета",transaction:"Операции",transfer:"Переводы",category:"Категории",loan:"Кредиты",deposit:"Вклады",investment:"Инвестиции",exchangeRate:"Курсы"};
type Step="upload"|"mapping"|"questions"|"preview"|"result";

export function SmartImportWizard({state,onCommit,onRollback}:{state:FinanceState;onCommit:(preview:SmartImportPreview)=>ImportCommitResult;onRollback:(batchId:string)=>ImportRollbackResult}){
  const input=useRef<HTMLInputElement>(null);
  const [source,setSource]=useState<ImportFileInput|null>(null);
  const [preview,setPreview]=useState<SmartImportPreview|null>(null);
  const [mapping,setMapping]=useState<ImportColumnMapping>({});
  const [answers,setAnswers]=useState<ImportAnswers>({});
  const [answer,setAnswer]=useState("");
  const [step,setStep]=useState<Step>("upload");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const history=state.importBatches??[];
  const counts=useMemo(()=>preview?preview.candidates.reduce<Record<string,number>>((result,item)=>{result[item.kind]=(result[item.kind]??0)+1;return result},{}):{},[preview]);
  const currentQuestion=preview?.questions[0];

  async function readFile(event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0];event.target.value="";if(!file)return;
    setBusy(true);setMessage("");
    try{
      const nextSource={name:file.name,mimeType:file.type,text:await file.text()};
      const next=await prepareSmartImport(nextSource,state);
      setSource(nextSource);setPreview(next);setMapping(next.mapping);setAnswers({});setAnswer("");setStep(next.errors.length?"preview":"mapping");
    }finally{setBusy(false)}
  }

  function reset(){setSource(null);setPreview(null);setMapping({});setAnswers({});setAnswer("");setMessage("");setStep("upload")}
  function assign(header:string,field:string){setMapping(current=>{const next={...current};for(const key of Object.keys(next) as ImportField[])if(next[key]===header)delete next[key];if(field)next[field as ImportField]=header;return next})}
  async function rebuild(nextAnswers=answers,nextStep?:Step){
    if(!source||!preview)return;setBusy(true);
    try{const next=await prepareSmartImport(source,state,{mapping,answers:nextAnswers,batchId:preview.batchId});setPreview(next);setStep(nextStep??(next.questions.length?"questions":"preview"))}finally{setBusy(false)}
  }
  async function saveAnswer(){
    if(!currentQuestion||!answer.trim())return;
    const nextAnswers={...answers,[currentQuestion.id]:answer.trim()};setAnswers(nextAnswers);setAnswer("");await rebuild(nextAnswers);
  }
  function commit(){
    if(!preview)return;const result=onCommit(preview);if(!result.ok){setMessage(result.errors.join(" "));return}
    const created=Object.values(result.report.created).reduce((sum,value)=>sum+value,0);setMessage(`Импорт завершён: создано ${created}, пропущено дубликатов ${result.report.duplicates}.`);setStep("result");
  }
  function rollback(batch:ImportBatchRecord){
    if(!window.confirm(`Откатить импорт «${batch.fileName}»? Все сущности этого импорта будут удалены.`))return;
    const result=onRollback(batch.id);setMessage(result.ok?`Импорт «${batch.fileName}» отменён.`:result.error);
  }

  return <section className="panel smart-import-panel" data-testid="smart-import-wizard">
    <div className="panel-title"><div><h2><FileSpreadsheet size={19}/> Умный импорт</h2><small>CSV и JSON · распознавание не меняет данные до подтверждения</small></div>{step!=="upload"&&<button className="icon-button" aria-label="Закрыть импорт" onClick={reset}><X size={18}/></button>}</div>
    {step==="upload"&&<div className="smart-import-upload"><div><ShieldCheck size={26}/><strong>Сначала проверка, потом запись</strong><small>FinOK найдёт счета, операции, переводы и продукты, покажет неоднозначности и создаст резервную копию.</small></div><button className="primary-button" onClick={()=>input.current?.click()} disabled={busy}>{busy?<LoaderCircle className="spin" size={18}/>:<Upload size={18}/>} Выбрать файл</button><input ref={input} hidden type="file" accept=".csv,.tsv,.json,.xlsx,text/csv,text/tab-separated-values,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={readFile}/><small>Для XLSX сохраните книгу как CSV: библиотека чтения Excel в проект не добавлялась.</small></div>}

    {step==="mapping"&&preview&&<div className="smart-import-workspace"><ImportSteps active={1}/><FileHead preview={preview}/><div className="smart-import-mapping"><div><strong>Сопоставьте колонки</strong><small>Мы уже выбрали очевидные значения. Проверьте обязательные поля.</small></div>{preview.headers.filter(header=>header!=="_entity").map(header=>{const selected=Object.entries(mapping).find(([,column])=>column===header)?.[0]??"";return <label key={header}><span title={header}>{header}</span><select aria-label={`Поле для колонки ${header}`} value={selected} onChange={event=>assign(header,event.target.value)}><option value="">Не импортировать</option>{FIELDS.map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label>})}</div><div className="smart-import-actions"><button className="small-button" onClick={reset}>Отмена</button><button className="primary-button" onClick={()=>rebuild(answers)} disabled={busy}>{busy?<LoaderCircle className="spin" size={18}/>:<ChevronRight size={18}/>} Продолжить</button></div></div>}

    {step==="questions"&&preview&&currentQuestion&&<div className="smart-import-workspace"><ImportSteps active={2}/><FileHead preview={preview}/><div className="import-question-card"><span>Уточнение 1 из {preview.questions.length}</span><h3>{currentQuestion.prompt}</h3><p>{currentQuestion.explanation}</p>{currentQuestion.options?<select autoFocus aria-label={currentQuestion.prompt} value={answer} onChange={event=>setAnswer(event.target.value)}><option value="">Выберите значение</option>{currentQuestion.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>:<input autoFocus inputMode={currentQuestion.field.toLocaleLowerCase().includes("rate")?"decimal":"text"} aria-label={currentQuestion.prompt} value={answer} onChange={event=>setAnswer(event.target.value)} placeholder="Введите значение"/>}</div><div className="smart-import-actions"><button className="small-button" onClick={()=>setStep("mapping")}>Назад</button><button className="primary-button" onClick={saveAnswer} disabled={!answer.trim()||busy}>Сохранить ответ <ChevronRight size={18}/></button></div></div>}

    {(step==="preview"||step==="result")&&preview&&<div className="smart-import-workspace"><ImportSteps active={step==="result"?4:3}/><FileHead preview={preview}/>{preview.errors.length>0&&<div className="import-blocking-error"><AlertTriangle size={19}/><div><b>Файл не прошёл проверку</b>{preview.errors.map(error=><p key={error}>{error}</p>)}</div></div>}{step==="preview"&&<><div className="smart-import-summary">{Object.entries(KIND_LABELS).map(([kind,label])=><div key={kind}><b>{counts[kind]??0}</b><small>{label}</small></div>)}<div className="duplicate"><b>{preview.candidates.filter(item=>item.status==="duplicate").length}</b><small>Дубликаты</small></div><div className="review"><b>{preview.candidates.filter(item=>item.status==="needsReview").length}</b><small>Нужно проверить</small></div><div className="error"><b>{preview.candidates.filter(item=>item.status==="error").length+preview.errors.length}</b><small>Ошибки</small></div></div>{preview.candidates.some(item=>item.status!=="ready")&&<details className="smart-import-issues"><summary>Что будет пропущено</summary>{preview.candidates.filter(item=>item.status!=="ready").slice(0,40).map(item=><p key={item.id}><b>Строка {item.rowIndex}</b> · {item.status==="duplicate"?"уже импортирована":item.issues.join(" ")||"требует проверки"}</p>)}</details>}<div className="import-confirmation"><ShieldCheck size={22}/><span><b>Будут записаны только проверенные элементы</b><small>Перед записью FinOK создаст полную резервную копию. Весь batch можно откатить из истории.</small></span></div><div className="smart-import-actions"><button className="small-button" onClick={()=>setStep("mapping")}>Назад</button><button className="primary-button" onClick={commit} disabled={!preview.canCommit||busy}>Подтвердить импорт</button></div></>}{step==="result"&&<div className="smart-import-result"><CheckCircle2 size={30}/><h3>Готово</h3><p>{message}</p><button className="small-button" onClick={reset}>Импортировать другой файл</button></div>}</div>}
    {message&&step!=="result"&&<div className="import-message" role="status">{message}</div>}
    <ImportHistory history={history} onRollback={rollback}/>
  </section>
}

function ImportSteps({active}:{active:number}){return <ol className="import-steps" aria-label="Этапы импорта"><li className={active>=1?"active":""}>Колонки</li><li className={active>=2?"active":""}>Уточнения</li><li className={active>=3?"active":""}>Проверка</li><li className={active>=4?"active":""}>Готово</li></ol>}
function FileHead({preview}:{preview:SmartImportPreview}){return <div className="smart-import-file"><FileSpreadsheet size={18}/><span><b>{preview.fileName}</b><small>{preview.sourceRows} строк · {preview.format.toUpperCase()}</small></span></div>}
function ImportHistory({history,onRollback}:{history:ImportBatchRecord[];onRollback:(batch:ImportBatchRecord)=>void}){
  if(!history.length)return null;const latestActive=history.find(item=>item.status==="completed")?.id;
  return <details className="import-history"><summary>История импортов ({history.length})</summary><div>{history.map(batch=>{const created=Object.values(batch.counts).reduce((sum,value)=>sum+(value??0),0);return <article key={batch.id}><span><b>{batch.fileName}</b><small>{new Date(batch.createdAt).toLocaleString("ru-RU")} · создано {created} · дубликатов {batch.duplicateCount}</small></span><em className={batch.status}>{batch.status==="completed"?"Импортирован":batch.status==="rolled_back"?"Отменён":"Ошибка"}</em>{batch.status==="completed"&&batch.id===latestActive&&<button className="small-button" onClick={()=>onRollback(batch)}><RotateCcw size={16}/> Откатить</button>}</article>})}</div></details>
}
