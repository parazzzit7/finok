"use client";

import {FormEvent,HTMLAttributes,ReactNode,useEffect,useId,useMemo,useState} from "react";
import {createPortal} from "react-dom";
import {Calculator,Check,RefreshCw,Scale,SlidersHorizontal} from "lucide-react";
import type {FinancialScenario,ScenarioInput,ScenarioResult} from "@/lib/types";
import {calculateFinancialScenario} from "@/lib/financialScenarios";
import {MobileFormSection,MobileSheet} from "@/components/MobileSheet";
import {FinokDateField} from "@/components/FinokDateWheelPicker";

type Props={scenario:FinancialScenario;onSave:()=>void;onUpdate:(input:Partial<ScenarioInput>)=>void;onRecalculate:()=>void;onCreateProduct?:()=>void};
type ComparisonDimension="term"|"upfront"|"rate"|"amount"|"extra_payment"|"start_delay";

export function FinancialScenarioCard({scenario,onSave,onUpdate,onRecalculate,onCreateProduct}:Props){
  const [details,setDetails]=useState(false);
  const [editing,setEditing]=useState(false);
  const [createPreview,setCreatePreview]=useState(false);
  const [comparison,setComparison]=useState(false);
  const result=scenario.result;
  if(!result)return null;
  const missingData=scenarioMissingData(scenario);
  const loanPrincipal=Math.max(0,(scenario.input.amount??0)-(scenario.input.upfrontPayment??0));
  const loanInputErrors=scenario.type==="new_loan"?scenarioInputErrors(scenario.input,true):[];
  const canCreateLoan=scenario.status!=="draft"&&loanPrincipal>0&&!loanInputErrors.length;
  return <article className="financial-scenario-card" data-testid="financial-scenario-card" aria-label="Расчёт финансового сценария">
    <header className="scenario-card-header">
      <div><span className={`scenario-quality ${scenario.baselineSnapshot.quality.level}`}>{qualityLabel(scenario.baselineSnapshot.quality.level)}</span><h3>{scenarioTitle(scenario)}</h3><small>Snapshot от {formatDateTime(scenario.baselineSnapshot.capturedAt)} · горизонт {scenario.input.horizonMonths??scenario.baselineSnapshot.horizonMonths} мес.</small></div>
      <Calculator size={22} aria-hidden="true"/>
    </header>
    <div className={`scenario-quality-note ${scenario.baselineSnapshot.quality.level}`}><b>{qualityLead(scenario)}</b><span>{qualityDescription(scenario)}</span></div>
    {result.monthlyPayment!==undefined&&<div className="scenario-primary-metric"><span>Плановый платёж в месяц</span><strong>{money(result.monthlyPayment,result.currency)}</strong>{scenario.input.paymentType==="differentiated"&&<small>Первый {money(result.firstPayment??0,result.currency)}, последний {money(result.lastPayment??0,result.currency)}</small>}</div>}
    <div className="scenario-metrics">
      {result.totalPayments!==undefined&&<Metric label="Всего выплат" value={money(result.totalPayments,result.currency)}/>}
      {result.overpayment!==undefined&&<Metric label="Переплата" value={money(result.overpayment,result.currency)}/>}
      <Metric label="Свободно в месяц" value={money(result.freeCashAfter,result.currency)}/>
      <Metric label="Безопасная сумма расходов" value={money(result.safeSpendingAfter,result.currency)}/>
      <Metric label="Минимальный баланс" value={money(result.minimumForecastBalance,result.currency)}/>
      {result.debtLoadAfter!==undefined&&<Metric label="Долговая нагрузка" value={`${percent(result.debtLoadBefore)} → ${percent(result.debtLoadAfter)}`}/>}
    </div>
    <div className={`scenario-risk ${result.firstCashGapDate?"critical":"neutral"}`}><b>{result.firstCashGapDate?"Возможен кассовый разрыв":"Кассовый разрыв не найден"}</b><span>{result.firstCashGapDate?`${formatDate(result.firstCashGapDate)} · около ${money(result.cashGapAmount,result.currency)}`:"В пределах snapshot, горизонта и указанных предположений"}</span></div>
    <section className="scenario-answer" aria-label="Финансовый взгляд со стороны">
      <AnswerPart index="1" title="Что произойдёт"><p>{outcomeText(scenario)}</p></AnswerPart>
      <AnswerPart index="2" title="Что изменится в бюджете"><p>Свободный остаток после плановых обязательств: {money(result.freeCashBefore,result.currency)} → {money(result.freeCashAfter,result.currency)} в месяц. Сумма расходов без ухода в минус по месячному плану: {money(result.safeSpendingBefore,result.currency)} → {money(result.safeSpendingAfter,result.currency)}.</p></AnswerPart>
      <AnswerPart index="3" title="Основные риски"><BulletList items={result.risks.slice(0,3)} fallback="Дополнительные риски по snapshot не выделены; фактические расходы и условия продукта могут отличаться."/></AnswerPart>
      <AnswerPart index="4" title="При каких условиях устойчивее"><BulletList items={result.saferConditions.slice(0,3)} fallback="Измените параметры и сравните варианты на том же snapshot."/></AnswerPart>
      <AnswerPart index="5" title="Какие данные неполные"><BulletList items={missingData} fallback="Критичных пробелов в snapshot не найдено. Расчёт всё равно остаётся плановым, а не гарантированным."/></AnswerPart>
    </section>
    <div className="scenario-actions">
      <button type="button" className="small-button" aria-haspopup="dialog" onClick={()=>setDetails(true)}>Показать детали</button>
      <button type="button" className="small-button" aria-expanded={comparison} onClick={()=>setComparison(value=>!value)}><Scale size={16} aria-hidden="true"/>{comparison?"Скрыть сравнение":"Сравнить"}</button>
      <button type="button" className="small-button" aria-haspopup="dialog" onClick={()=>setEditing(true)}><SlidersHorizontal size={16} aria-hidden="true"/>Изменить параметры</button>
    </div>
    {comparison&&<ScenarioComparison scenario={scenario}/>}
    <div className="scenario-actions scenario-save-actions">
      <button type="button" className="primary-button" disabled={scenario.status==="saved"} onClick={onSave}>{scenario.status==="saved"?<><Check size={17} aria-hidden="true"/>Сценарий сохранён</>:"Сохранить сценарий"}</button>
      <button type="button" className="small-button" onClick={onRecalculate}><RefreshCw size={16} aria-hidden="true"/>Пересчитать по актуальным данным</button>
      {scenario.type==="new_loan"&&onCreateProduct&&<button type="button" className="small-button" aria-haspopup="dialog" disabled={!canCreateLoan} onClick={()=>setCreatePreview(true)}>Создать реальный продукт</button>}
    </div>
    <ScenarioPortal>
      {details&&<ScenarioDetails scenario={scenario} onClose={()=>setDetails(false)}/>}
      {editing&&<ScenarioEdit scenario={scenario} onSubmit={input=>{onUpdate(input);setEditing(false)}} onClose={()=>setEditing(false)}/>}
      {createPreview&&<CreateProductPreview scenario={scenario} onClose={()=>setCreatePreview(false)} onContinue={()=>{setCreatePreview(false);onCreateProduct?.()}}/>}
    </ScenarioPortal>
  </article>;
}

function AnswerPart({index,title,children}:{index:string;title:string;children:ReactNode}){return <div className="scenario-answer-section"><h4><span className="scenario-answer-index" aria-hidden="true">{index}</span>{title}</h4>{children}</div>}

function ScenarioDetails({scenario,onClose}:{scenario:FinancialScenario;onClose:()=>void}){
  const result=scenario.result!;
  const baseline=scenario.baselineSnapshot;
  const missingData=scenarioMissingData(scenario);
  return <MobileSheet open title="Детали сценария" description="Расчёт на зафиксированном snapshot" className="scenario-details-sheet" surfaceProps={{"data-testid":"financial-scenario-details"} as HTMLAttributes<HTMLElement>} onClose={onClose} footer={<button type="button" className="primary" onClick={onClose}>Готово</button>}>
    <MobileFormSection title="Финансовый взгляд" description="Выводы действуют только для показанного горизонта и предположений">
      <div className="scenario-detailed-answer">
        <AnswerPart index="1" title="Что произойдёт"><p>{outcomeText(scenario)}</p></AnswerPart>
        <AnswerPart index="2" title="Что изменится в бюджете"><p>Долговая нагрузка: {percent(result.debtLoadBefore)} → {percent(result.debtLoadAfter)}. Свободный остаток: {money(result.freeCashBefore,result.currency)} → {money(result.freeCashAfter,result.currency)}. Минимальный прогнозный баланс: {money(result.minimumForecastBalance,result.currency)}.</p></AnswerPart>
        <AnswerPart index="3" title="Основные риски"><BulletList items={result.risks} fallback="Дополнительные риски по snapshot не выделены."/></AnswerPart>
        <AnswerPart index="4" title="При каких условиях устойчивее"><BulletList items={result.saferConditions} fallback="Измените параметры и повторите сравнение."/></AnswerPart>
        <AnswerPart index="5" title="Какие данные неполные"><BulletList items={missingData} fallback="Критичных пробелов в snapshot не найдено. Фактические расходы и условия продукта могут отличаться."/></AnswerPart>
      </div>
    </MobileFormSection>
    <MobileFormSection title="Параметры и горизонт">
      <dl className="scenario-definition-list">
        <Definition label="Тип сценария" value={scenarioTypeLabel(scenario.type)}/>
        {scenario.input.amount!==undefined&&<Definition label="Сумма" value={money(scenario.input.amount,scenario.input.currency??result.currency)}/>}
        <Definition label="Валюта расчёта" value={baseline.baseCurrency}/>
        {scenario.input.termMonths!==undefined&&<Definition label="Срок" value={`${scenario.input.termMonths} мес.`}/>}
        {scenario.input.annualRate!==undefined&&<Definition label="Ставка" value={`${decimal(scenario.input.annualRate)}% годовых`}/>}
        <Definition label="Тип платежа" value={paymentTypeLabel(scenario.input.paymentType)}/>
        <Definition label="Дата начала" value={scenario.input.startDate?formatDate(scenario.input.startDate):"Не указана"}/>
        <Definition label="Комиссия" value={formatCommission(scenario.input,result.currency)}/>
        {scenario.input.upfrontPayment!==undefined&&<Definition label="Первый взнос" value={inputMoney(scenario,scenario.input.upfrontPayment)}/>}
        {scenario.input.monthlyPayment!==undefined&&<Definition label="Заданный платёж" value={`${inputMoney(scenario,scenario.input.monthlyPayment)} / мес.`}/>}
        {scenario.input.extraMonthlyPayment!==undefined&&<Definition label="Доплата в месяц" value={inputMoney(scenario,scenario.input.extraMonthlyPayment)}/>}
        {scenario.input.monthlyChange!==undefined&&<Definition label="Изменение в месяц" value={inputMoney(scenario,scenario.input.monthlyChange)}/>}
        <Definition label={scenario.type==="early_repayment"?"Погашаемый кредит":"Источник денег"} value={sourceAccountLabel(scenario)}/>
        <Definition label="Горизонт расчёта" value={`${scenario.input.horizonMonths??baseline.horizonMonths} мес.`}/>
        <Definition label="Дата данных baseline" value={formatDate(baseline.asOfDate)}/>
        <Definition label="Snapshot создан" value={formatDateTime(baseline.capturedAt)}/>
      </dl>
    </MobileFormSection>
    <MobileFormSection title="Использованные данные">
      <dl className="scenario-definition-list">
        <Definition label="Доступные остатки" value={money(baseline.availableBalance,result.currency)}/>
        <Definition label="Доступно без резерва" value={money(baseline.spendableBalance,result.currency)}/>
        <Definition label="Резерв" value={money(baseline.reserveBalance,result.currency)}/>
        <Definition label="Плановые доходы" value={`${money(baseline.monthlyPlannedIncome,result.currency)} / мес.`}/>
        <Definition label="Обязательные расходы" value={`${money(baseline.monthlyMandatoryExpenses,result.currency)} / мес.`}/>
        <Definition label="Платежи по долгам" value={`${money(baseline.monthlyCreditPayments,result.currency)} / мес.`}/>
        <Definition label="Подписки" value={`${money(baseline.monthlySubscriptions,result.currency)} / мес.`}/>
        <Definition label="Существующие долги" value={money(baseline.existingDebt,result.currency)}/>
        <Definition label="Плановые денежные события" value={`${baseline.cashFlows.length}`}/>
      </dl>
      <details className="scenario-disclosure"><summary>Остатки по счетам ({baseline.balances.length})</summary>{baseline.balances.length?<ul className="scenario-data-list">{baseline.balances.map(row=><li key={row.accountId}><div><b>{row.name}</b><span>{money(row.amount,row.currency)}</span></div><small>{row.included?row.baseAmount!==undefined?`В baseline: ${money(row.baseAmount,baseline.baseCurrency)}`:"Включён без пересчёта":row.reason??"Не включён в доступные остатки"}</small></li>)}</ul>:<p>Счета в snapshot отсутствуют.</p>}</details>
      <details className="scenario-disclosure"><summary>Долги ({baseline.debts?.length??0})</summary>{baseline.debts?.length?<ul className="scenario-data-list">{baseline.debts.map(debt=><li key={`${debt.sourceType}-${debt.id}`}><div><b>{debt.name}</b><span>{money(debt.outstandingPrincipal,debt.currency)}</span></div><small>{debt.monthlyPayment!==undefined?`Платёж ${money(debt.monthlyPayment,debt.currency)} / мес.`:"Платёж не указан"}{debt.annualRate!==undefined?` · ${decimal(debt.annualRate)}% годовых`:""}{!debt.dataComplete?" · данные неполные":""}</small></li>)}</ul>:<p>Долги в snapshot отсутствуют.</p>}</details>
      <details className="scenario-disclosure"><summary>Курсы валют ({baseline.exchangeRates.length})</summary>{baseline.exchangeRates.length?<ul className="scenario-data-list">{baseline.exchangeRates.map((rate,index)=><li key={`${rate.currency}-${rate.date}-${index}`}><div><b>{rate.currency}</b><span>{decimal(rate.rateToRub)} ₽</span></div><small>Дата курса: {formatDate(rate.date)}</small></li>)}</ul>:<p>Курсы не использовались или отсутствуют.</p>}</details>
      <details className="scenario-disclosure"><summary>Прогноз до выбранного горизонта ({result.projection.length})</summary>{result.projection.length?<ul className="scenario-data-list">{result.projection.map(point=><li key={point.date}><div><b>{formatDate(point.date)}</b><span>{money(point.scenarioBalance,result.currency)}</span></div><small>Без сценария: {money(point.baselineBalance,result.currency)}</small></li>)}</ul>:<p>Точки прогноза отсутствуют.</p>}</details>
    </MobileFormSection>
    <MobileFormSection title="Предположения" description="Каждое допущение явно отделено от фактов">
      {scenario.assumptions.length?scenario.assumptions.map(item=><div className="scenario-assumption" key={item.id}><b>Предположение: {item.label}</b><span>{String(item.value)}</span><small>{item.reason} · источник: {assumptionSourceLabel(item.source)}</small></div>):<p>Дополнительные предположения не зафиксированы.</p>}
    </MobileFormSection>
    <MobileFormSection title="Качество данных">
      <div className={`scenario-quality-panel ${baseline.quality.level}`}><b>{qualityLead(scenario)} · {baseline.quality.score}/100</b><p>{qualityDescription(scenario)}</p>{baseline.quality.estimated&&<p>Часть сумм оценена по истории, а не взята из явного плана.</p>}</div>
      <h4 className="scenario-subheading">Отсутствующие данные</h4><BulletList items={missingData} fallback="Критичных пробелов не найдено."/>
      <h4 className="scenario-subheading">Предупреждения</h4><BulletList items={baseline.quality.warnings} fallback="Отдельных предупреждений baseline нет."/>
    </MobileFormSection>
    <MobileFormSection title="Формула и точность">
      <code className="scenario-formula">{result.formula}</code>
      <p>{result.precisionNote}</p>
      <div className="scenario-notice">Сценарий ничего не записывает в ledger, счета, операции или реальные продукты.</div>
    </MobileFormSection>
  </MobileSheet>;
}

function ScenarioComparison({scenario}:{scenario:FinancialScenario}){
  const loan=scenario.type==="new_loan";
  const earlyRepayment=scenario.type==="early_repayment";
  const initialDimension:ComparisonDimension=loan?"term":earlyRepayment?"extra_payment":"start_delay";
  const [dimension,setDimension]=useState<ComparisonDimension>(initialDimension);
  const [value,setValue]=useState(()=>String(defaultComparisonValue(scenario,initialDimension)));
  useEffect(()=>{const next:ComparisonDimension=scenario.type==="new_loan"?"term":scenario.type==="early_repayment"?"extra_payment":"start_delay";setDimension(next);setValue(String(defaultComparisonValue(scenario,next)))},[scenario.id,scenario.updatedAt,scenario.type]);
  const parsed=number(value);
  const comparisonError=parsed===undefined||parsed<0||(dimension==="term"&&(!Number.isInteger(parsed)||parsed<1))||(dimension==="amount"&&parsed<=0)?"Введите допустимое значение для сравнения.":dimension==="upfront"&&scenario.input.amount!==undefined&&parsed>=scenario.input.amount?"Первый взнос должен быть меньше суммы сценария.":dimension==="rate"&&parsed>100?"Ставка должна быть от 0 до 100%.":dimension==="start_delay"&&parsed>120?"Сдвиг старта ограничен 120 месяцами.":undefined;
  const alternativeInput=useMemo(()=>comparisonError?undefined:{...scenario.input,...comparisonPatch(scenario,dimension,parsed!)},[comparisonError,dimension,parsed,scenario]);
  const alternativeResult=useMemo(()=>alternativeInput?calculateFinancialScenario(scenario.type,alternativeInput,scenario.baselineSnapshot):undefined,[alternativeInput,scenario]);
  const result=scenario.result!;
  const dimensions:ComparisonDimension[]=loan?["term","upfront","rate","start_delay"]:earlyRepayment?["amount","extra_payment","start_delay"]:["start_delay"];
  function choose(next:ComparisonDimension){setDimension(next);setValue(String(defaultComparisonValue(scenario,next)))}
  return <section className="scenario-comparison-config" data-testid="financial-scenario-comparison" aria-label="Сравнение вариантов">
    <div className="scenario-comparison-heading"><div><h4>Сравнение на одном snapshot</h4><p>Реальные данные и сохранённый сценарий не меняются.</p></div><Scale size={18} aria-hidden="true"/></div>
    <div className="scenario-compare-kind" role="group" aria-label="Параметр сравнения">{dimensions.map(item=><button key={item} type="button" aria-pressed={dimension===item} onClick={()=>choose(item)}>{comparisonDimensionLabel(item)}</button>)}</div>
    <label className="scenario-comparison-input"><span>{comparisonInputLabel(dimension)}</span><input type="number" inputMode="decimal" min={dimension==="term"?1:0} step={dimension==="rate"?0.1:1} value={value} onChange={event=>setValue(event.target.value)} aria-invalid={Boolean(comparisonError)}/>{comparisonError&&<small role="alert">{comparisonError}</small>}</label>
    {alternativeResult&&alternativeInput&&<><div className="scenario-comparison-cards"><ComparisonCard title="Текущий вариант" input={scenario.input} result={result} highlight/><ComparisonCard title="Альтернативный вариант" input={alternativeInput} result={alternativeResult}/></div><p className="scenario-comparison-note">{comparisonSummary(result,alternativeResult)}</p></>}
  </section>;
}

function ComparisonCard({title,input,result,highlight=false}:{title:string;input:ScenarioInput;result:ScenarioResult;highlight?:boolean}){return <article className={`scenario-comparison-card ${highlight?"current":""}`}><div><b>{title}</b><small>{inputSummary(input,result.currency)}</small></div><dl><Definition label="Платёж" value={result.monthlyPayment!==undefined?`${money(result.monthlyPayment,result.currency)} / мес.`:"Не применяется"}/>{result.overpayment!==undefined&&<Definition label="Переплата" value={money(result.overpayment,result.currency)}/>}<Definition label="Свободный остаток" value={`${money(result.freeCashAfter,result.currency)} / мес.`}/><Definition label="Минимальный баланс" value={money(result.minimumForecastBalance,result.currency)}/><Definition label="Кассовый разрыв" value={result.firstCashGapDate?`${formatDate(result.firstCashGapDate)} · ${money(result.cashGapAmount,result.currency)}`:"Не найден"}/></dl></article>}

function ScenarioEdit({scenario,onSubmit,onClose}:{scenario:FinancialScenario;onSubmit:(input:Partial<ScenarioInput>)=>void;onClose:()=>void}){
  const formId=`scenario-edit-${useId().replace(/:/g,"")}`;
  const [values,setValues]=useState(()=>editorValues(scenario));
  useEffect(()=>setValues(editorValues(scenario)),[scenario.id,scenario.updatedAt]);
  const update=(key:keyof typeof values,value:string)=>setValues(current=>({...current,[key]:value}));
  const loan=scenario.type==="new_loan";
  const amountVisible=["new_loan","large_purchase","deposit_withdrawal","early_repayment"].includes(scenario.type);
  const amountRequired=["new_loan","large_purchase","deposit_withdrawal"].includes(scenario.type);
  const monthlyChangeVisible=["income_change","expense_change","subscription_cancel","savings_change"].includes(scenario.type);
  const monthlyChangeRequired=["income_change","expense_change","savings_change"].includes(scenario.type);
  const amount=number(values.amount),term=number(values.term),rate=number(values.rate),upfront=number(values.upfront),commission=number(values.commission),horizon=number(values.horizon),extraMonthly=number(values.extraMonthlyPayment);
  const amountError=amountRequired&&(amount??0)<=0?"Укажите сумму больше нуля.":undefined;
  const termError=loan&&(term===undefined||term<1||!Number.isInteger(term))?"Срок должен быть целым числом месяцев больше нуля.":undefined;
  const rateError=loan&&(rate===undefined||rate<0||rate>100)?"Ставка должна быть от 0 до 100%.":undefined;
  const upfrontError=loan&&(upfront??0)<0?"Первый взнос не может быть отрицательным.":loan&&amount!==undefined&&(upfront??0)>=amount?"Первый взнос должен быть меньше суммы кредита.":undefined;
  const commissionError=loan&&((commission??0)<0||(values.commissionType==="percent"&&(commission??0)>100))?values.commissionType==="percent"?"Комиссия должна быть от 0 до 100%.":"Комиссия не может быть отрицательной.":undefined;
  const earlyRepaymentError=scenario.type==="early_repayment"&&(amount??0)<=0&&(extraMonthly??0)<=0?"Укажите разовую сумму или доплату в месяц.":undefined;
  const monthlyChangeError=monthlyChangeRequired&&number(values.monthlyChange)===undefined?"Укажите изменение в месяц.":undefined;
  const horizonError=horizon===undefined||horizon<1||horizon>120||!Number.isInteger(horizon)?"Горизонт должен быть целым числом от 1 до 120 месяцев.":undefined;
  const startDateError=loan&&!/^\d{4}-\d{2}-\d{2}$/.test(values.startDate)?"Укажите дату начала кредита.":undefined;
  const validationErrors=[amountError,termError,rateError,upfrontError,commissionError,earlyRepaymentError,monthlyChangeError,horizonError,startDateError].filter((item):item is string=>Boolean(item));
  const invalid=validationErrors.length>0;
  function submit(event:FormEvent){event.preventDefault();if(invalid)return;const input:Partial<ScenarioInput>={startDate:values.startDate||undefined,sourceAccountId:values.sourceAccountId||undefined,horizonMonths:horizon};if(amountVisible)input.amount=amount;if(loan){input.termMonths=term;input.annualRate=rate;input.paymentType=values.paymentType as "annuity"|"differentiated";input.upfrontPayment=upfront;input.commission=commission;input.commissionType=values.commissionType as "fixed"|"percent"}if(scenario.input.monthlyPayment!==undefined)input.monthlyPayment=number(values.monthlyPayment);if(scenario.type==="early_repayment")input.extraMonthlyPayment=extraMonthly;if(monthlyChangeVisible)input.monthlyChange=number(values.monthlyChange);onSubmit(changedScenarioInput(definedInput(input),scenario.input))}
  return <MobileSheet open title="Изменить параметры" description="Изменения пересчитают только черновик сценария" className="scenario-edit-sheet" surfaceProps={{"data-testid":"financial-scenario-edit"} as HTMLAttributes<HTMLElement>} onClose={onClose} formId={formId} onSubmit={submit} footer={<button className="primary" type="submit" form={formId} disabled={invalid}>Применить и пересчитать</button>}>
    <MobileFormSection title="Параметры сценария" description="Сохранение сценария останется отдельным действием">
      <div className="scenario-editor-fields">
        {amountVisible&&<label>Сумма<input type="number" min="0" inputMode="decimal" value={values.amount} onChange={event=>update("amount",event.target.value)} aria-invalid={Boolean(amountError||earlyRepaymentError)}/></label>}
        {loan&&<><div className="form-grid"><label>Срок, мес.<input type="number" min="1" step="1" inputMode="numeric" value={values.term} onChange={event=>update("term",event.target.value)} aria-invalid={Boolean(termError)}/></label><label>Ставка, % годовых<input type="number" min="0" max="100" step="0.1" inputMode="decimal" value={values.rate} onChange={event=>update("rate",event.target.value)} aria-invalid={Boolean(rateError)}/></label></div><label>Тип платежа<select value={values.paymentType} onChange={event=>update("paymentType",event.target.value)}><option value="annuity">Аннуитетный</option><option value="differentiated">Дифференцированный</option></select></label><div className="form-grid"><label>Первый взнос<input type="number" min="0" inputMode="decimal" value={values.upfront} onChange={event=>update("upfront",event.target.value)} aria-invalid={Boolean(upfrontError)}/></label><label>Тип комиссии<select value={values.commissionType} onChange={event=>update("commissionType",event.target.value)}><option value="fixed">Фиксированная</option><option value="percent">Процент от суммы</option></select></label></div><label>Комиссия {values.commissionType==="percent"?"в %":`в ${scenario.input.currency??scenario.result?.inputCurrency??scenario.result?.currency??"RUB"}`}<input type="number" min="0" max={values.commissionType==="percent"?100:undefined} inputMode="decimal" value={values.commission} onChange={event=>update("commission",event.target.value)} aria-invalid={Boolean(commissionError)}/></label></>}
        {scenario.input.monthlyPayment!==undefined&&<label>Заданный платёж в месяц<input type="number" min="0" inputMode="decimal" value={values.monthlyPayment} onChange={event=>update("monthlyPayment",event.target.value)}/></label>}
        {scenario.type==="early_repayment"&&<label>Доплата в месяц<input type="number" min="0" inputMode="decimal" value={values.extraMonthlyPayment} onChange={event=>update("extraMonthlyPayment",event.target.value)} aria-invalid={Boolean(earlyRepaymentError)}/></label>}
        {monthlyChangeVisible&&<label>{scenario.type==="subscription_cancel"?"Экономия на подписках в месяц":"Изменение в месяц"}<input type="number" inputMode="decimal" value={values.monthlyChange} onChange={event=>update("monthlyChange",event.target.value)}/>{scenario.type==="subscription_cancel"&&!values.monthlyChange&&<small>Если оставить пустым, используется сумма активных подписок из snapshot.</small>}</label>}
        <div className="form-grid"><label>Дата начала<FinokDateField value={values.startDate} onChange={value=>update("startDate",value)} label="Дата начала"/></label><label>Горизонт, мес.<input type="number" min="1" max="120" step="1" inputMode="numeric" value={values.horizon} onChange={event=>update("horizon",event.target.value)} aria-invalid={Boolean(horizonError)}/></label></div>
        <label>{scenario.type==="early_repayment"?"Погашаемый кредит":"Источник денег"}<select value={values.sourceAccountId} onChange={event=>update("sourceAccountId",event.target.value)}><option value="">Не указан</option>{scenario.type==="early_repayment"?(scenario.baselineSnapshot.debts??[]).map(debt=><option value={debt.id} key={`${debt.sourceType}-${debt.id}`}>{debt.name} · {money(debt.outstandingPrincipal,debt.currency)}</option>):scenario.baselineSnapshot.balances.map(account=><option value={account.accountId} key={account.accountId}>{account.name} · {money(account.amount,account.currency)}</option>)}</select><small>Источник фиксируется для объяснимости; прогноз сейчас оценивает суммарные доступные деньги, а не отдельный счёт.</small></label>
      </div>
      {invalid&&<div className="scenario-notice critical" role="alert">{validationErrors.join(" ")}</div>}
    </MobileFormSection>
  </MobileSheet>;
}

function CreateProductPreview({scenario,onClose,onContinue}:{scenario:FinancialScenario;onClose:()=>void;onContinue:()=>void}){
  const result=scenario.result!;
  const principal=Math.max(0,(scenario.input.amount??0)-(scenario.input.upfrontPayment??0));
  const validationErrors=scenarioInputErrors(scenario.input,true);
  const invalid=principal<=0||validationErrors.length>0;
  return <MobileSheet open title="Создать кредитный счёт?" description="Сценарий сам по себе не меняет данные" className="scenario-create-preview" surfaceProps={{"data-testid":"financial-scenario-create-preview"} as HTMLAttributes<HTMLElement>} onClose={onClose} footer={<button type="button" className="primary" disabled={invalid} onClick={onContinue}>Продолжить к форме кредита</button>}>
    <MobileFormSection title="Preview перед созданием" description="Проверьте параметры; это ещё не кредит">
      <dl className="scenario-definition-list"><Definition label="Сумма сценария" value={inputMoney(scenario,scenario.input.amount??0)}/><Definition label="Сумма кредита после взноса" value={inputMoney(scenario,principal)}/>{result.scenarioPrincipal!==undefined&&(scenario.input.currency??result.inputCurrency??result.currency)!==result.currency&&<Definition label="Сумма кредита в базовой валюте" value={money(result.scenarioPrincipal,result.currency)}/>}<Definition label="Валюта расчёта" value={result.currency}/><Definition label="Срок" value={`${scenario.input.termMonths??"—"} мес.`}/><Definition label="Ставка" value={scenario.input.annualRate!==undefined?`${decimal(scenario.input.annualRate)}% годовых`:"Не указана"}/><Definition label="Тип платежа" value={paymentTypeLabel(scenario.input.paymentType)}/><Definition label="Первый взнос" value={inputMoney(scenario,scenario.input.upfrontPayment??0)}/><Definition label="Комиссия" value={formatCommission(scenario.input,result.currency)}/></dl>
      <div className={`scenario-quality-panel ${scenario.baselineSnapshot.quality.level}`}><b>{qualityLead(scenario)}</b><p>{qualityDescription(scenario)}</p></div>
      {invalid&&<div className="scenario-notice critical" role="alert">{validationErrors.length?validationErrors.join(" "):"Сумма кредита после первого взноса должна быть больше нуля."}</div>}
      <div className="scenario-notice">Откроется обычная форма кредитного счёта. Сумма, срок, ставка и тип платежа будут перенесены, но комиссия не создаётся автоматически: её нужно отдельно проверить и учесть в реальной операции. Кредитный счёт появится только после отдельного подтверждения и сохранения формы. До этого ledger, операции и продукты остаются без изменений.</div>
    </MobileFormSection>
  </MobileSheet>;
}

function ScenarioPortal({children}:{children:ReactNode}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?createPortal(children,document.body):null}
function Metric({label,value}:{label:string;value:string}){return <div><span>{label}</span><strong>{value}</strong></div>}
function Definition({label,value}:{label:string;value:string}){return <div><dt>{label}</dt><dd>{value}</dd></div>}
function BulletList({items,fallback}:{items:string[];fallback:string}){return items.length?<ul>{items.map((item,index)=><li key={`${item}-${index}`}>{item}</li>)}</ul>:<p>{fallback}</p>}
function scenarioTitle(scenario:FinancialScenario){return scenario.type==="new_loan"?`Кредит ${money(scenario.input.amount??0,scenario.input.currency??scenario.result?.currency??"RUB")} · ${scenario.input.termMonths} мес.`:scenarioTypeLabel(scenario.type)}
function scenarioTypeLabel(type:FinancialScenario["type"]){return type==="new_loan"?"Новый кредит":type==="large_purchase"?"Крупная покупка":type==="early_repayment"?"Досрочное погашение":type==="income_change"?"Изменение дохода":type==="expense_change"?"Изменение расходов":type==="subscription_cancel"?"Отказ от подписок":type==="deposit_withdrawal"?"Снятие со вклада":type==="savings_change"?"Изменение накоплений":"Пользовательский сценарий"}
function outcomeText(scenario:FinancialScenario){const result=scenario.result!;if(scenario.type==="new_loan")return`Плановый платёж составит около ${money(result.monthlyPayment??0,result.currency)} в месяц, общая сумма выплат — ${money(result.totalPayments??0,result.currency)}, окончание — ${result.endDate?formatDate(result.endDate):"—"}.`;if(scenario.type==="large_purchase"){const inputAmount=inputMoney(scenario,scenario.input.amount??0),converted=result.scenarioAmount!==undefined&&(scenario.input.currency??result.inputCurrency??result.currency)!==result.currency?` (${money(result.scenarioAmount,result.currency)} по курсу snapshot)`:"";return`Покупка уменьшит доступный прогноз на ${inputAmount}${converted} с ${scenario.input.startDate?formatDate(scenario.input.startDate):"даты baseline"}. Реальная операция не создаётся.`}return`Сценарий изменяет только прогноз на зафиксированном snapshot; реальные счета, операции и продукты остаются без изменений.`}
function qualityLabel(level:"high"|"medium"|"low"){return level==="high"?"Данных достаточно":level==="medium"?"Ориентировочно":"Данных мало"}
function qualityLead(scenario:FinancialScenario){const quality=scenario.baselineSnapshot.quality;return quality.level==="high"?"Плановый расчёт на достаточно полном snapshot":quality.level==="medium"?"Результат ориентировочный":"Результат очень приблизительный"}
function qualityDescription(scenario:FinancialScenario){const quality=scenario.baselineSnapshot.quality;if(quality.level==="high")return"Критичных пробелов не найдено, но фактические траты, доходы и условия банка могут отличаться.";if(quality.level==="medium")return"Часть данных оценена или неполна. Перед решением полезно уточнить доходы, обязательные платежи и остатки.";return"Не хватает важных данных FinOK. Уточните доходы, обязательные платежи, остатки и курсы валют перед тем, как опираться на выводы."}
function scenarioMissingData(scenario:FinancialScenario){return[...new Set([...scenario.result!.missingData,...scenario.baselineSnapshot.quality.missing])]}
function paymentTypeLabel(value:ScenarioInput["paymentType"]){return value==="annuity"?"Аннуитетный":value==="differentiated"?"Дифференцированный":"Не указан"}
function sourceAccountLabel(scenario:FinancialScenario){if(!scenario.input.sourceAccountId)return scenario.input.fundingSource??"Не указан";return scenario.baselineSnapshot.balances.find(item=>item.accountId===scenario.input.sourceAccountId)?.name??scenario.baselineSnapshot.debts?.find(item=>item.id===scenario.input.sourceAccountId)?.name??scenario.input.fundingSource??scenario.input.sourceAccountId}
function assumptionSourceLabel(source:FinancialScenario["assumptions"][number]["source"]){return source==="user"?"пользователь":source==="baseline"?"baseline":"значение по умолчанию"}
function comparisonDimensionLabel(value:ComparisonDimension){return value==="term"?"Срок":value==="upfront"?"Первый взнос":value==="rate"?"Ставка":value==="amount"?"Разовая сумма":value==="extra_payment"?"Доплата в месяц":"Отложить старт"}
function comparisonInputLabel(value:ComparisonDimension){return value==="term"?"Альтернативный срок, мес.":value==="upfront"?"Альтернативный первый взнос":value==="rate"?"Альтернативная ставка, %":value==="amount"?"Альтернативная разовая сумма":value==="extra_payment"?"Альтернативная доплата в месяц":"Отложить на, мес."}
function defaultComparisonValue(scenario:FinancialScenario,dimension:ComparisonDimension){if(dimension==="term")return scenario.input.termMonths===60?36:60;if(dimension==="upfront")return(scenario.input.upfrontPayment??0)>0?0:Math.min(Math.max(0,(scenario.input.amount??100000)-1),100000);if(dimension==="rate"){const current=scenario.input.annualRate??0;return current>3?Math.max(0,current-3):current+3}if(dimension==="amount")return(scenario.input.amount??0)>0?(scenario.input.amount??0)*1.5:50000;if(dimension==="extra_payment")return(scenario.input.extraMonthlyPayment??0)>0?(scenario.input.extraMonthlyPayment??0)*2:10000;return 6}
function comparisonPatch(scenario:FinancialScenario,dimension:ComparisonDimension,value:number):Partial<ScenarioInput>{if(dimension==="term")return{termMonths:Math.max(1,Math.round(value))};if(dimension==="upfront")return{upfrontPayment:Math.max(0,value)};if(dimension==="rate")return{annualRate:Math.max(0,value)};if(dimension==="amount")return{amount:Math.max(0,value)};if(dimension==="extra_payment")return{extraMonthlyPayment:Math.max(0,value)};return{startDate:addMonths(scenario.input.startDate??scenario.baselineSnapshot.asOfDate,Math.max(0,Math.round(value)))}}
function inputSummary(input:ScenarioInput,fallbackCurrency:string){const currency=input.currency??fallbackCurrency,parts:string[]=[];if(input.amount!==undefined)parts.push(money(input.amount,currency));if(input.termMonths!==undefined)parts.push(`${input.termMonths} мес.`);if(input.annualRate!==undefined)parts.push(`${decimal(input.annualRate)}%`);if(input.upfrontPayment!==undefined)parts.push(`взнос ${money(input.upfrontPayment,currency)}`);if(input.extraMonthlyPayment!==undefined)parts.push(`+${money(input.extraMonthlyPayment,currency)} / мес.`);if(input.startDate)parts.push(`старт ${formatDate(input.startDate)}`);return parts.join(" · ")||"Текущие параметры"}
function comparisonSummary(current:ScenarioResult,alternative:ScenarioResult){const pieces:string[]=[];if(current.monthlyPayment!==undefined&&alternative.monthlyPayment!==undefined)pieces.push(`Платёж изменится на ${signedMoney(alternative.monthlyPayment-current.monthlyPayment,current.currency)} в месяц`);if(current.overpayment!==undefined&&alternative.overpayment!==undefined)pieces.push(`переплата — на ${signedMoney(alternative.overpayment-current.overpayment,current.currency)}`);pieces.push(`минимальный баланс — на ${signedMoney(alternative.minimumForecastBalance-current.minimumForecastBalance,current.currency)}`);return`${pieces.join(", ")}. Это сравнение, а не рекомендация выбрать вариант.`}
function editorValues(scenario:FinancialScenario){return{amount:String(scenario.input.amount??""),term:String(scenario.input.termMonths??""),rate:String(scenario.input.annualRate??""),paymentType:scenario.input.paymentType??"annuity",upfront:String(scenario.input.upfrontPayment??""),commission:String(scenario.input.commission??""),commissionType:scenario.input.commissionType??"fixed",monthlyPayment:String(scenario.input.monthlyPayment??""),extraMonthlyPayment:String(scenario.input.extraMonthlyPayment??""),monthlyChange:String(scenario.input.monthlyChange??""),startDate:scenario.input.startDate??scenario.baselineSnapshot.asOfDate,sourceAccountId:scenario.input.sourceAccountId??"",horizon:String(scenario.input.horizonMonths??scenario.baselineSnapshot.horizonMonths)}}
function inputMoney(scenario:FinancialScenario,value:number){return money(value,scenario.input.currency??scenario.result?.inputCurrency??scenario.result?.currency??scenario.baselineSnapshot.baseCurrency)}
function formatCommission(input:ScenarioInput,fallbackCurrency:string){if(input.commission===undefined)return"Не указана";return input.commissionType==="percent"?`${decimal(input.commission)}% от суммы кредита`:money(input.commission,input.currency??fallbackCurrency)}
function scenarioInputErrors(input:ScenarioInput,requireLoanFields=false){const errors:string[]=[];const amount=input.amount;if(amount===undefined||!Number.isFinite(amount)||amount<=0)errors.push("Сумма кредита должна быть больше нуля.");if(requireLoanFields&&(input.termMonths===undefined||!Number.isInteger(input.termMonths)||input.termMonths<=0))errors.push("Срок должен быть целым числом месяцев больше нуля.");if(requireLoanFields&&(input.annualRate===undefined||!Number.isFinite(input.annualRate)||input.annualRate<0||input.annualRate>100))errors.push("Ставка должна быть от 0 до 100%.");if((input.upfrontPayment??0)<0||(amount!==undefined&&(input.upfrontPayment??0)>=amount))errors.push("Первый взнос должен быть меньше суммы кредита.");if((input.commission??0)<0||(input.commissionType==="percent"&&(input.commission??0)>100))errors.push("Проверьте размер комиссии.");if(requireLoanFields&&!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate??""))errors.push("Укажите дату начала кредита.");return errors}
function money(value:number,currency:string){return new Intl.NumberFormat("ru-RU",{style:"currency",currency,maximumFractionDigits:0}).format(value)}
function signedMoney(value:number,currency:string){const sign=value>0?"+":value<0?"−":"";return`${sign}${money(Math.abs(value),currency)}`}
function percent(value?:number){return value===undefined?"нет данных":`${new Intl.NumberFormat("ru-RU",{maximumFractionDigits:1}).format(value)}%`}
function decimal(value:number){return new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2}).format(value)}
function formatDate(value:string){const date=new Date(`${value}T00:00:00Z`);return Number.isNaN(date.getTime())?value:new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(date)}
function formatDateTime(value:string){const date=new Date(value);return Number.isNaN(date.getTime())?value:new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(date)}
function addMonths(value:string,months:number){const date=new Date(`${value}T00:00:00Z`),day=date.getUTCDate();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+months);date.setUTCDate(Math.min(day,new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()));return date.toISOString().slice(0,10)}
function number(value:string){if(!value.trim())return undefined;const parsed=Number(value.replace(/\s/g,"").replace(",","."));return Number.isFinite(parsed)?parsed:undefined}
function definedInput(value:Partial<ScenarioInput>){return Object.fromEntries(Object.entries(value).filter(([,entry])=>entry!==undefined)) as Partial<ScenarioInput>}
function changedScenarioInput(next:Partial<ScenarioInput>,current:ScenarioInput){return Object.fromEntries(Object.entries(next).filter(([key,value])=>current[key as keyof ScenarioInput]!==value)) as Partial<ScenarioInput>}
