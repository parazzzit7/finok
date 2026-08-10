"use client";

import { FormEvent, RefObject, useMemo, useRef, useState } from "react";
import type { Account, AccountFieldDefinition, AccountKind, AccountTerms, AccountTermsPatch, AccountType, AccountTypeDefinition } from "@/lib/types";
import { accountTypeIcon, accountTypeLabel, definitionForAccount, legacyTypeForKind, normalizeAccountTypeDefinitions } from "@/lib/accountTypes";
import { hasAccountTermsPatch, nonEmptyAccountTermsPatch, resolveAccountTermsAtDate, validateAccountTermsPatch } from "@/lib/accountTerms";
import { useUnsavedForm } from "@/hooks/useUnsavedForm";
import { MobileFormSection, MobileSheet } from "@/components/MobileSheet";

export const ACCOUNT_TYPES:Array<{value:AccountType;label:string;icon:string}>=(['cash','debit_card','bank_account','credit_card','savings_account','deposit','loan','brokerage','crypto_wallet','electronic_wallet','other'] as AccountType[]).map(value=>({value,label:accountTypeLabel(value),icon:accountTypeIcon(value)}));
const CURRENCIES=["RUB","USD","EUR","KZT","CNY"];
const PRIMARY_IDS=["builtin:debit","builtin:savings","builtin:credit-card","builtin:installment","builtin:investment","builtin:other"];
const TODAY=()=>new Date().toISOString().slice(0,10);
type Scalar=string|number|boolean;
type AccountInput=Omit<Account,"id">;
type Props={
  initialAccount?:Account;
  accounts?:Account[];
  typeDefinitions?:AccountTypeDefinition[];
  simplifiedAccountTypes?:boolean;
  onCreateTypeDefinition?:(definition:Omit<AccountTypeDefinition,"id"|"custom"|"order">)=>string;
  onTermsSubmit?:(effectiveFrom:string,patch:AccountTermsPatch,baseKind:AccountKind)=>void|{ok:boolean;error?:string};
  onSubmit:(account:AccountInput)=>void|string|{ok:boolean;error?:string};
  onClose:()=>void;
};

const numberValue=(value:string)=>Number(value.replace(/\s/g,"").replace(",","."));
const optionalNumber=(value:unknown)=>typeof value==="string"&&value.trim()!==""?numberValue(value):typeof value==="number"?value:undefined;
const displayValue=(value:unknown)=>value===undefined||value===""?"не задано":typeof value==="boolean"?(value?"Да":"Нет"):String(value);

export function AccountForm({initialAccount,accounts=[],typeDefinitions,simplifiedAccountTypes=false,onCreateTypeDefinition,onTermsSubmit,onSubmit,onClose}:Props){
  const definitions=useMemo(()=>normalizeAccountTypeDefinitions(typeDefinitions),[typeDefinitions]);
  const initialDefinition=initialAccount?definitionForAccount(initialAccount,definitions):definitions.find(item=>item.id==="builtin:debit");
  const [localDefinition,setLocalDefinition]=useState<AccountTypeDefinition>();
  const [definitionId,setDefinitionId]=useState(initialDefinition?.id??"builtin:debit");
  const selectedDefinition=localDefinition?.id===definitionId?localDefinition:definitions.find(item=>item.id===definitionId)??definitions[0];
  const [otherOpen,setOtherOpen]=useState(definitionId==="builtin:other"||Boolean(selectedDefinition?.custom));
  const [creatingType,setCreatingType]=useState(false);
  const [customName,setCustomName]=useState("");
  const [customIcon,setCustomIcon]=useState("◌");
  const [customKind,setCustomKind]=useState<AccountKind>("other");
  const [name,setName]=useState(initialAccount?.name??"");
  const [currency,setCurrency]=useState(initialAccount?.currency??"RUB");
  const [icon,setIcon]=useState(initialAccount?.icon??initialDefinition?.icon??"💳");
  const [initialBalance,setInitialBalance]=useState(initialAccount?String(initialAccount.initialBalance):"");
  const [comment,setComment]=useState(initialAccount?.comment??"");
  const [termsDraft,setTermsDraft]=useState<Record<string,Scalar>>({});
  const [customValues,setCustomValues]=useState<Record<string,Scalar>>(initialAccount?.customFieldValues??{});
  const [effectiveFrom,setEffectiveFrom]=useState(TODAY());
  const nameRef=useRef<HTMLInputElement>(null),balanceRef=useRef<HTMLInputElement>(null);
  const today=TODAY();
  const currentTerms=initialAccount?resolveAccountTermsAtDate(initialAccount,initialAccount.termsChanges,today):{};
  const termsAtEffective=initialAccount?resolveAccountTermsAtDate(initialAccount,initialAccount.termsChanges,effectiveFrom):{};
  const effectiveDateConflict=Boolean(initialAccount?.termsChanges?.some(change=>!change.cancelledAt&&change.effectiveFrom===effectiveFrom));
  const baseKind=selectedDefinition?.baseKind??"other";
  const legacy=legacyTypeForKind(baseKind,selectedDefinition?.id);
  const termPatch=buildTermsPatch(baseKind,termsDraft,initialAccount&&comment===(initialAccount.comment??"")?"":comment);
  const identityDirty=name!==(initialAccount?.name??"")||currency!==(initialAccount?.currency??"RUB")||icon!==(initialAccount?.icon??initialDefinition?.icon??"💳")||definitionId!==(initialDefinition?.id??"builtin:debit")||comment!==(initialAccount?.comment??"")||JSON.stringify(customValues)!==JSON.stringify(initialAccount?.customFieldValues??{});
  const termsDirty=hasAccountTermsPatch(termPatch);
  const dirty=identityDirty||termsDirty;
  const requestClose=useUnsavedForm(dirty,onClose);
  const balance=numberValue(initialBalance||"0");
  const resolvedCustomValues=Object.fromEntries((selectedDefinition?.fieldSchema??[]).flatMap(field=>{const value=customValues[field.id]??field.defaultValue;return value===undefined||value===""?[]:[[field.id,value]]})) as Record<string,Scalar>;
  const requiredCustomValid=(selectedDefinition?.fieldSchema??[]).every(field=>!field.required||resolvedCustomValues[field.id]!==undefined&&resolvedCustomValues[field.id]!=="");
  const termsValidation=validateAccountTermsPatch(baseKind,termPatch);
  const valid=name.trim().length>0&&Number.isFinite(balance)&&requiredCustomValid&&termsValidation.ok;
  const reveal=(ref:RefObject<HTMLInputElement|null>)=>{ref.current?.focus();ref.current?.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})};
  const choose=(definition:AccountTypeDefinition)=>{setDefinitionId(definition.id);setOtherOpen(definition.custom||definition.id==="builtin:other");setTermsDraft({});if(!initialAccount)setIcon(definition.icon)};
  const createCustomType=()=>{
    if(!customName.trim())return;
    const input={name:customName.trim(),icon:customIcon.trim()||"◌",baseKind:customKind,description:"Пользовательский тип",enabled:true,fieldSchema:[]};
    const id=onCreateTypeDefinition?.(input)??`custom:local-${Date.now()}`;
    const definition:AccountTypeDefinition={...input,id,custom:true};setLocalDefinition(definition);choose(definition);setCreatingType(false);
  };
  function submit(event:FormEvent){
    event.preventDefault();
    if(!name.trim()){reveal(nameRef);return}
    if(!Number.isFinite(balance)){reveal(balanceRef);return}
    if(!termsValidation.ok){alert(termsValidation.error);return}
    const terms=nonEmptyAccountTermsPatch(termPatch);
    const result=onSubmit({name:name.trim(),...legacy,baseKind,accountTypeDefinitionId:selectedDefinition.id,currency,initialBalance:balance,icon:icon.trim()||selectedDefinition.icon,creditLimit:!initialAccount&&baseKind==="credit"?terms.creditLimit:initialAccount?.creditLimit,annualInterestRate:!initialAccount?terms.annualInterestRate:initialAccount?.annualInterestRate,gracePeriodDays:!initialAccount&&baseKind==="credit"?terms.gracePeriodDays:initialAccount?.gracePeriodDays,paymentDate:initialAccount?.paymentDate,comment:comment.trim()||undefined,baseTerms:initialAccount?.baseTerms??(termsDirty?terms:undefined),termsChanges:initialAccount?.termsChanges??[],customFieldValues:resolvedCustomValues,archived:initialAccount?.archived,archivedAt:initialAccount?.archivedAt,importBatchId:initialAccount?.importBatchId});
    if(typeof result==="object"&&!result.ok){alert(result.error??"Не удалось сохранить изменения");return}
    if(initialAccount&&termsDirty&&onTermsSubmit){const termsResult=onTermsSubmit(effectiveFrom,terms,baseKind);if(typeof termsResult==="object"&&!termsResult.ok){alert(termsResult.error??"Не удалось сохранить условия");return}}
    onClose();
  }

  const primary=PRIMARY_IDS.map(id=>definitions.find(item=>item.id===id)).filter(item=>Boolean(item?.enabled)) as AccountTypeDefinition[];
  const customDefinitions=definitions.filter(item=>item.custom&&item.enabled).sort((a,b)=>(a.order??0)-(b.order??0));
  const installmentTotal=optionalNumber(termsDraft.installmentPayment)!==undefined&&optionalNumber(termsDraft.installmentTerm)!==undefined?optionalNumber(termsDraft.installmentPayment)!*optionalNumber(termsDraft.installmentTerm)!:undefined;
  const installmentAmount=optionalNumber(termsDraft.installmentAmount);
  const formId="account-form";
  return <MobileSheet open title={initialAccount?"Редактировать данные":"Новый счёт"} onClose={requestClose} formId={formId} onSubmit={submit} initialFocus="sheet" className="form-sheet account-form-sheet" footer={<button className="primary" type="submit" form={formId} disabled={!valid||Boolean(initialAccount&&!dirty)}>{initialAccount?"Сохранить изменения":"Создать счёт"}</button>}>
    <MobileFormSection title="Основные данные">
      <label>Название <span className="required-mark">Обязательно</span><input ref={nameRef} type="text" inputMode="text" autoComplete="off" value={name} onChange={event=>setName(event.target.value)} placeholder={selectedDefinition.name}/></label>
      <div className="account-type-grid primary-account-types">{primary.map(item=><button type="button" aria-pressed={definitionId===item.id||(item.id==="builtin:other"&&otherOpen)} className={definitionId===item.id||(item.id==="builtin:other"&&otherOpen)?"account-type active":"account-type"} onClick={()=>item.id==="builtin:other"?(setOtherOpen(true),setDefinitionId(item.id)):choose(item)} key={item.id}><span>{item.icon}</span>{item.name}</button>)}</div>
      {otherOpen&&<div className="custom-type-picker" data-testid="custom-type-picker"><p>Пользовательские типы</p>{customDefinitions.length>0&&<div className="account-type-grid">{customDefinitions.map(item=><button type="button" aria-pressed={definitionId===item.id} className={definitionId===item.id?"account-type active":"account-type"} onClick={()=>choose(item)} key={item.id}><span>{item.icon}</span>{item.name}</button>)}</div>}{!creatingType?<button type="button" className="secondary" onClick={()=>setCreatingType(true)}>Создать новый тип</button>:<div className="custom-type-create"><label>Название типа<input type="text" inputMode="text" value={customName} onChange={event=>setCustomName(event.target.value)} placeholder="Например, Семейный счёт"/></label><div className="form-grid"><label>Иконка<input type="text" inputMode="text" maxLength={4} value={customIcon} onChange={event=>setCustomIcon(event.target.value)}/></label><label>Финансовая логика<select value={customKind} onChange={event=>setCustomKind(event.target.value as AccountKind)}>{kindOptions().map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label></div><button type="button" className="secondary" disabled={!customName.trim()} onClick={createCustomType}>Добавить тип</button></div>}</div>}
      <small className="account-type-help"><b>{selectedDefinition.name}.</b> {selectedDefinition.description}{simplifiedAccountTypes&&baseKind==="asset"?" Упрощённое отображение включено.":""}</small>
      <div className="form-grid"><label>Валюта<select value={currency} onChange={event=>setCurrency(event.target.value)}>{CURRENCIES.map(value=><option key={value}>{value}</option>)}</select>{initialAccount&&<small className="field-hint">При наличии операций валюту нельзя менять автоматически.</small>}</label><label>Начальный баланс<input ref={balanceRef} type="text" inputMode="decimal" disabled={Boolean(initialAccount)} value={initialBalance} onChange={event=>setInitialBalance(event.target.value)} placeholder="0,00"/></label></div>
      <label>Иконка<input type="text" inputMode="text" value={icon} onChange={event=>setIcon(event.target.value)} maxLength={4} aria-label="Иконка" placeholder={selectedDefinition.icon}/></label>
    </MobileFormSection>
    {baseKind==="credit"&&<CreditFields values={termsDraft} current={currentTerms} accounts={accounts} set={setTermsDraft}/>}
    {baseKind==="installment"&&<><InstallmentFields values={termsDraft} current={currentTerms} accounts={accounts} set={setTermsDraft}/>{installmentTotal!==undefined&&<p className={installmentAmount!==undefined&&Math.abs(installmentTotal-installmentAmount)>0.01?"form-warning":"field-hint"}>Контрольная сумма выплат: {installmentTotal.toLocaleString("ru-RU")} {currency}.{installmentAmount!==undefined&&Math.abs(installmentTotal-installmentAmount)>0.01?" Она не совпадает с суммой рассрочки — введённые значения сохранены без изменения.":""}</p>}</>}
    {baseKind==="savings"&&<SavingsFields values={termsDraft} current={currentTerms} accounts={accounts} set={setTermsDraft}/>}
    {(selectedDefinition.fieldSchema?.length??0)>0&&<MobileFormSection title="Дополнительные поля" description="Поля настроены для пользовательского типа">{selectedDefinition.fieldSchema!.map(field=><CustomField key={field.id} field={field} values={customValues} set={setCustomValues}/>)}</MobileFormSection>}
    <MobileFormSection title="Комментарий"><label>Комментарий<textarea inputMode="text" value={comment} onChange={event=>setComment(event.target.value)} placeholder={initialAccount?displayValue(currentTerms.comment):"Необязательно"}/></label></MobileFormSection>
    {initialAccount&&<MobileFormSection title="Дата применения изменений" description="Условия сохраняются отдельной версией; реальные операции не переписываются."><label>Дата применения<input type="date" value={effectiveFrom} onChange={event=>setEffectiveFrom(event.target.value)} required/></label>{termsDirty&&<div className="terms-summary"><b>С {new Date(`${effectiveFrom}T00:00:00`).toLocaleDateString("ru-RU")}:</b>{Object.entries(termPatch).map(([key,value])=><span key={key}>• {termLabel(key)}: {displayValue(termsAtEffective[key as keyof AccountTerms])} → {displayValue(value)}</span>)}</div>}{termsDirty&&effectiveDateConflict&&<p className="form-warning">На эту дату уже есть изменение. Обе версии сохранятся; более поздняя по времени создания получит приоритет.</p>}{termsDirty&&effectiveFrom<today&&<p className="form-warning">Изменение будет применено задним числом и пересчитает прогноз с выбранной даты. Реальные операции изменены не будут.</p>}</MobileFormSection>}
  </MobileSheet>;
}

type TermsProps={values:Record<string,Scalar>;current:AccountTerms;accounts:Account[];set:React.Dispatch<React.SetStateAction<Record<string,Scalar>>>};
const change=(set:TermsProps["set"],key:string,value:Scalar)=>set(old=>({...old,[key]:value}));
function Num({label,name,props,inputMode="decimal"}:{label:string;name:keyof AccountTerms;props:TermsProps;inputMode?:"decimal"|"numeric"}){return <label>{label}<input type="text" inputMode={inputMode} value={String(props.values[name]??"")} onChange={event=>change(props.set,name,event.target.value)} placeholder={displayValue(props.current[name])}/></label>}
function DateField({label,name,props}:{label:string;name:keyof AccountTerms;props:TermsProps}){return <label>{label}<input type="date" value={String(props.values[name]??"")} onChange={event=>change(props.set,name,event.target.value)}/>{props.current[name]!==undefined&&<small>Сейчас: {displayValue(props.current[name])}</small>}</label>}
function Check({label,name,props}:{label:string;name:keyof AccountTerms;props:TermsProps}){return <label className="setting-row compact-check"><span>{label}</span><input type="checkbox" checked={Boolean(props.values[name]??props.current[name]??false)} onChange={event=>change(props.set,name,event.target.checked)}/><i aria-hidden="true"/></label>}
function AccountSelect({label,name,props}:{label:string;name:keyof AccountTerms;props:TermsProps}){return <label>{label}<select value={String(props.values[name]??"")} onChange={event=>change(props.set,name,event.target.value)}><option value="">Не изменять{props.current[name]?` · сейчас ${props.accounts.find(item=>item.id===props.current[name])?.name??"выбран"}`:""}</option>{props.accounts.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
function CreditFields(props:TermsProps){return <><MobileFormSection title="Условия кредитной карты" description="Плановый расчёт по введённым условиям, не банковская выписка"><div className="form-grid"><Num label="Кредитный лимит" name="creditLimit" props={props}/><Num label="Текущая ставка, %" name="annualInterestRate" props={props}/><Num label="День расчётного периода" name="statementDay" props={props} inputMode="numeric"/><DateField label="Ближайшая дата расчёта" name="statementDate" props={props}/><Num label="День обязательного платежа" name="mandatoryPaymentDay" props={props} inputMode="numeric"/><DateField label="Ближайшая дата платежа" name="mandatoryPaymentDate" props={props}/><Num label="Минимальный платёж" name="minimumPayment" props={props}/><AccountSelect label="Платёжный счёт" name="paymentAccountId" props={props}/><Num label="Напомнить о платеже за N дней" name="notifyBeforePaymentDays" props={props} inputMode="numeric"/></div></MobileFormSection><MobileFormSection title="Льготный период"><Check label="Льготный период включён" name="graceEnabled" props={props}/><div className="form-grid"><Num label="Количество дней" name="gracePeriodDays" props={props} inputMode="numeric"/><DateField label="Начало" name="graceStartDate" props={props}/><DateField label="Окончание" name="graceEndDate" props={props}/><Num label="Уведомить за N дней" name="notifyBeforeGraceDays" props={props} inputMode="numeric"/></div><Check label="Покупки" name="gracePurchases" props={props}/><Check label="Снятие наличных" name="graceCashWithdrawals" props={props}/><Check label="Переводы" name="graceTransfers" props={props}/><Check label="Уведомить в дату окончания" name="notifyOnGraceEnd" props={props}/></MobileFormSection><MobileFormSection title="Снятие наличных без процентов"><div className="form-grid"><Num label="Лимит суммы" name="cashFreeLimit" props={props}/><label>Период<select value={String(props.values.cashFreeLimitPeriod??"")} onChange={event=>change(props.set,"cashFreeLimitPeriod",event.target.value)}><option value="">Не изменять</option><option value="day">День</option><option value="month">Месяц</option><option value="billing_period">Расчётный период</option></select></label><DateField label="Начало правила" name="cashRuleStartDate" props={props}/><DateField label="Окончание правила" name="cashRuleEndDate" props={props}/><Num label="Ставка сверх лимита, %" name="cashOverLimitRate" props={props}/><Num label="Комиссия сверх лимита" name="cashOverLimitFee" props={props}/></div><Check label="Уведомить при достижении порога" name="cashThresholdNotification" props={props}/></MobileFormSection></>}
function InstallmentFields(props:TermsProps){return <MobileFormSection title="Условия рассрочки"><div className="form-grid"><Num label="Сумма рассрочки" name="installmentAmount" props={props}/><Num label="Срок" name="installmentTerm" props={props} inputMode="numeric"/><label>Единица срока<select value={String(props.values.installmentTermUnit??"")} onChange={event=>change(props.set,"installmentTermUnit",event.target.value)}><option value="">Не изменять</option><option value="months">Месяцы</option><option value="years">Годы</option></select></label><Num label="Платёж" name="installmentPayment" props={props}/><label>Периодичность платежа<select value={String(props.values.paymentFrequency??"")} onChange={event=>change(props.set,"paymentFrequency",event.target.value)}><option value="">Не изменять</option><option value="weekly">Еженедельно</option><option value="monthly">Ежемесячно</option><option value="quarterly">Ежеквартально</option><option value="yearly">Ежегодно</option></select></label><DateField label="Дата начала" name="installmentStartDate" props={props}/><DateField label="Дата окончания" name="installmentEndDate" props={props}/><Num label="Комиссия" name="commission" props={props}/><Num label="Ставка годовых, %" name="annualInterestRate" props={props}/><label>Начисление процентов<select value={String(props.values.interestAccrualPeriod??"")} onChange={event=>change(props.set,"interestAccrualPeriod",event.target.value)}><option value="">Не изменять</option><option value="daily">Ежедневно</option><option value="monthly">Ежемесячно</option><option value="yearly">Ежегодно</option></select></label><AccountSelect label="Счёт оплаты" name="paymentAccountId" props={props}/><DateField label="Следующий платёж" name="nextPaymentDate" props={props}/></div></MobileFormSection>}
function SavingsFields(props:TermsProps){return <MobileFormSection title="Условия накопительного счёта"><div className="form-grid"><Num label="Ставка, %" name="annualInterestRate" props={props}/><DateField label="Начало действия ставки" name="savingsRateEffectiveFrom" props={props}/><label>Начисление<select value={String(props.values.savingsAccrualFrequency??"")} onChange={event=>change(props.set,"savingsAccrualFrequency",event.target.value)}><option value="">Не изменять</option><option value="daily">Ежедневно</option><option value="monthly">Ежемесячно</option><option value="yearly">Ежегодно</option></select></label><label>Выплата<select value={String(props.values.savingsPayoutFrequency??"")} onChange={event=>change(props.set,"savingsPayoutFrequency",event.target.value)}><option value="">Не изменять</option><option value="monthly">Ежемесячно</option><option value="quarterly">Ежеквартально</option><option value="yearly">Ежегодно</option></select></label><Num label="Минимальный остаток" name="minimumBalance" props={props}/><AccountSelect label="Счёт выплаты процентов" name="interestPayoutAccountId" props={props}/><DateField label="Следующее начисление" name="nextAccrualDate" props={props}/></div><Check label="Капитализация" name="savingsCapitalization" props={props}/></MobileFormSection>}
function CustomField({field,values,set}:{field:AccountFieldDefinition;values:Record<string,Scalar>;set:React.Dispatch<React.SetStateAction<Record<string,Scalar>>>}){if(field.showWhen&&values[field.showWhen.fieldId]!==field.showWhen.equals)return null;const value=values[field.id]??field.defaultValue??"";if(field.type==="boolean")return <Check label={field.label} name={field.id as keyof AccountTerms} props={{values,current:{},accounts:[],set}}/>;if(field.type==="select")return <label>{field.label}<select required={field.required} value={String(value)} onChange={event=>change(set,field.id,event.target.value)}><option value="">Выберите</option>{field.options?.map(option=><option key={option}>{option}</option>)}</select></label>;return <label>{field.label}<input required={field.required} type={field.type==="date"?"date":"text"} inputMode={field.type==="number"||field.type==="money"||field.type==="percentage"?"decimal":"text"} value={String(value)} onChange={event=>change(set,field.id,event.target.value)} min={field.validation?.min} max={field.validation?.max} pattern={field.validation?.pattern}/></label>}
function buildTermsPatch(kind:AccountKind,values:Record<string,Scalar>,comment:string):AccountTermsPatch{const numeric=new Set(["creditLimit","annualInterestRate","statementDay","mandatoryPaymentDay","minimumPayment","gracePeriodDays","notifyBeforeGraceDays","notifyBeforePaymentDays","cashFreeLimit","cashOverLimitRate","cashOverLimitFee","installmentAmount","installmentTerm","installmentPayment","commission","minimumBalance"]);const patch:Record<string,unknown>={};Object.entries(values).forEach(([key,value])=>{patch[key]=numeric.has(key)?optionalNumber(value):value});if(comment.trim())patch.comment=comment.trim();return nonEmptyAccountTermsPatch(patch as AccountTermsPatch)}
function kindOptions(){return [{value:"asset",label:"Актив"},{value:"credit",label:"Кредит"},{value:"installment",label:"Рассрочка"},{value:"savings",label:"Накопления"},{value:"investment",label:"Инвестиции"},{value:"wallet",label:"Кошелёк"},{value:"other",label:"Другое"}] as Array<{value:AccountKind;label:string}>}
const TERM_LABELS:Record<string,string>={creditLimit:"кредитный лимит",annualInterestRate:"ставка",gracePeriodDays:"льготный период",installmentAmount:"сумма рассрочки",installmentTerm:"срок",installmentPayment:"платёж",minimumBalance:"минимальный остаток",savingsCapitalization:"капитализация"};
const termLabel=(key:string)=>TERM_LABELS[key]??key;
