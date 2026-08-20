import assert from "node:assert/strict";
import test from "node:test";
import type {FinanceState,ScenarioBaseline,ScenarioInput} from "../src/lib/types";
import {buildScenarioBaseline,calculateFinancialScenario,compareScenarioTerms,compareScenarioVariants,createFinancialScenario,parseFinancialScenarioMessage,recalculateFinancialScenario} from "../src/lib/financialScenarios";
import {buildLedgerEntries} from "../src/lib/ledger";

const context={today:"2026-08-12",defaultCurrency:"RUB",loanAccounts:[]};

test("распознаёт кредитный сценарий и не подставляет тип платежа",()=>{
  const parsed=parseFinancialScenarioMessage("Что будет, если я возьму кредит 500000 на 3 года под 24 процента?",undefined,context);
  assert.equal(parsed.type,"new_loan");assert.equal(parsed.input.amount,500000);assert.equal(parsed.input.termMonths,36);assert.equal(parsed.input.annualRate,24);assert.deepEqual(parsed.missingFields,["paymentType","startDate","commission"]);assert.match(parsed.question??"",/аннуитетный/);assert.match(parsed.question??"",/дату начала/);assert.match(parsed.question??"",/комиссию/);
});

test("короткий follow-up дополняет только недостающие критичные поля",()=>{
  const first=parseFinancialScenarioMessage("Что будет, если взять кредит 500000 на 3 года под 24%?",undefined,context);const baseline=baseBaseline();
  const draft={id:"draft",type:"new_loan" as const,status:"draft" as const,input:first.input as ScenarioInput,assumptions:[],baselineSnapshot:baseline,createdAt:"2026-08-12T10:00:00.000Z",updatedAt:"2026-08-12T10:00:00.000Z"};
  const next=parseFinancialScenarioMessage("Аннуитетный, начиная сегодня, без комиссии",draft,context);assert.equal(next.input.amount,500000);assert.equal(next.input.paymentType,"annuity");assert.equal(next.input.startDate,context.today);assert.equal(next.input.commission,0);assert.deepEqual(next.missingFields,[]);
});

test("аннуитный расчёт показывает платёж, переплату и кассовый разрыв",()=>{
  const input:ScenarioInput={rawText:"кредит",amount:500000,currency:"RUB",termMonths:36,annualRate:24,paymentType:"annuity",startDate:"2026-08-12",commission:0};const result=calculateFinancialScenario("new_loan",input,baseBaseline());
  assert.ok(Math.abs((result.monthlyPayment??0)-19616.4263)<.01);assert.ok(Math.abs((result.totalPayments??0)-706191.3468)<.1);assert.ok(Math.abs((result.overpayment??0)-206191.3468)<.1);assert.equal(result.endDate,"2029-08-12");assert.equal(result.firstCashGapDate,"2026-09-12");assert.ok(result.cashGapAmount>0);
});

test("сравнение 3 и 5 лет сохраняет snapshot и не мутирует сценарий",()=>{const baseline=baseBaseline({monthlyPlannedIncome:90000,monthlyMandatoryExpenses:32000,availableBalance:200000,spendableBalance:200000});const scenario=createFinancialScenario({id:"s",type:"new_loan",input:{rawText:"кредит",amount:500000,currency:"RUB",termMonths:36,annualRate:24,paymentType:"annuity"},explicitFields:["amount","termMonths","annualRate","paymentType"],baseline,now:"2026-08-12T10:00:00.000Z"});const before=structuredClone(scenario),long=compareScenarioTerms(scenario,60)!;assert.ok((long.result.monthlyPayment??0)<(scenario.result?.monthlyPayment??0));assert.ok((long.result.overpayment??0)>(scenario.result?.overpayment??0));assert.deepEqual(scenario,before)});

test("baseline — снимок, игнорирует переводы и расчёт не меняет Store и ledger",()=>{const state=fixture(),before=structuredClone(state),ledgerBefore=buildLedgerEntries(state);const baseline=buildScenarioBaseline(state,{cash:100000,card:50000},{capturedAt:"2026-08-12T10:00:00.000Z",asOfDate:"2026-08-12",horizonMonths:36});const scenario=createFinancialScenario({id:"s",type:"new_loan",input:{rawText:"кредит",amount:500000,currency:"RUB",termMonths:36,annualRate:24,paymentType:"annuity"},explicitFields:["amount","termMonths","annualRate","paymentType"],baseline,now:"2026-08-12T10:00:00.000Z"});assert.equal(baseline.monthlyPlannedIncome,90000);assert.equal(baseline.monthlyMandatoryExpenses,32000);assert.deepEqual(state,before);assert.deepEqual(buildLedgerEntries(state),ledgerBefore);assert.equal(scenario.status,"calculated")});

test("пересчёт меняет baseline только по явному действию и требует повторного сохранения",()=>{const first=baseBaseline({capturedAt:"2026-08-12T10:00:00.000Z",availableBalance:100000,spendableBalance:100000}),scenario={...createFinancialScenario({id:"s",type:"large_purchase",input:{rawText:"купить",amount:50000,currency:"RUB"},explicitFields:["amount"],baseline:first,now:first.capturedAt}),status:"saved" as const};const unchanged=calculateFinancialScenario(scenario.type,scenario.input,scenario.baselineSnapshot),newBaseline=baseBaseline({capturedAt:"2026-08-13T10:00:00.000Z",availableBalance:200000,spendableBalance:200000}),next=recalculateFinancialScenario(scenario,{baseline:newBaseline,now:newBaseline.capturedAt});assert.equal(unchanged.minimumForecastBalance,scenario.result?.minimumForecastBalance);assert.equal(scenario.baselineSnapshot.capturedAt,first.capturedAt);assert.equal(next.baselineSnapshot.capturedAt,newBaseline.capturedAt);assert.equal(next.status,"calculated");assert.notEqual(next.result?.minimumForecastBalance,scenario.result?.minimumForecastBalance)});

test("парсер различает покупку, снижение дохода и отмену подписок",()=>{const purchase=parseFinancialScenarioMessage("Что будет, если купить ноутбук за 200 тысяч",undefined,context),income=parseFinancialScenarioMessage("Что будет, если зарплата снизится на 20 тысяч",undefined,context),subscriptions=parseFinancialScenarioMessage("Что будет, если отказаться от подписок",undefined,context);assert.equal(purchase.type,"large_purchase");assert.equal(purchase.input.amount,200000);assert.equal(income.type,"income_change");assert.equal(income.input.monthlyChange,-20000);assert.equal(subscriptions.type,"subscription_cancel");assert.deepEqual(subscriptions.missingFields,[])});

test("отсутствующий валютный курс снижает качество, а не подставляет 1",()=>{const state=fixture();state.accounts.push({id:"usd",name:"USD",type:"bank_account",baseKind:"asset",currency:"USD",initialBalance:1000,icon:"$"});const baseline=buildScenarioBaseline(state,{cash:100000,card:50000,usd:1000},{capturedAt:"2026-08-12T10:00:00.000Z",asOfDate:"2026-08-12"});assert.ok(baseline.quality.missing.some(item=>item.includes("USD")));assert.equal(baseline.balances.find(item=>item.accountId==="usd")?.included,false);assert.notEqual(baseline.quality.level,"high")});

test("точные фразы про зарплату и доплату по кредиту распознаются без двойного списания",()=>{
  const salary=parseFinancialScenarioMessage("Если моя зарплата снизится на 20 тысяч",undefined,context);
  const extra=parseFinancialScenarioMessage("Если я буду платить по кредиту на 10 тысяч больше",undefined,{...context,loanAccounts:[{id:"loan",name:"Кредит"}]});
  assert.equal(salary.type,"income_change");assert.equal(salary.input.monthlyChange,-20000);
  assert.equal(extra.type,"early_repayment");assert.equal(extra.input.extraMonthlyPayment,10000);assert.equal(extra.input.amount,undefined);assert.equal(extra.input.sourceAccountId,"loan");assert.deepEqual(extra.missingFields,[]);
});

test("парсер извлекает дату, тип платежа, комиссию и заявленный ежемесячный платёж",()=>{
  const parsed=parseFinancialScenarioMessage("Что будет, если взять кредит 500 000 ₽ на 3 года под 24%, аннуитетный, с 2026-09-01, ежемесячный платеж 20 000 ₽, комиссия 2%",undefined,context);
  assert.equal(parsed.input.startDate,"2026-09-01");assert.equal(parsed.input.paymentType,"annuity");assert.equal(parsed.input.monthlyPayment,20000);assert.equal(parsed.input.commission,2);assert.equal(parsed.input.commissionType,"percent");assert.deepEqual(parsed.missingFields,[]);
});

test("валютные ежемесячные изменения переводятся в base currency, а недостающий FX не роняет чат",()=>{
  const baseline=baseBaseline({horizonMonths:3,spendableBalance:100000,monthlyPlannedIncome:80000,monthlyMandatoryExpenses:30000,exchangeRates:[{id:"usd-rate",currency:"USD",date:"2026-08-12",rateToRub:100}]});
  const converted=calculateFinancialScenario("income_change",{rawText:"доход",currency:"USD",monthlyChange:-100,startDate:"2026-08-12"},baseline);
  assert.equal(converted.currency,"RUB");assert.equal(converted.inputCurrency,"USD");assert.equal(converted.freeCashAfter,40000);assert.equal(converted.projection.at(-1)!.scenarioBalance-converted.projection.at(-1)!.baselineBalance,-30000);
  const missing=calculateFinancialScenario("large_purchase",{rawText:"покупка",currency:"EUR",amount:1000,startDate:"2026-08-12"},baseline);
  assert.equal(missing.scenarioAmount,undefined);assert.ok(missing.missingData.some(item=>item.includes("EUR")));assert.match(missing.precisionNote,/1:1 не подставлялся/);assert.equal(missing.minimumForecastBalance,missing.baselineMinimumForecastBalance);
});

test("будущий кредит начинается в указанную дату, а платежи прекращаются после срока",()=>{
  const baseline=baseBaseline({horizonMonths:12,spendableBalance:1000000,quality:{level:"high",score:100,missing:[],warnings:[],estimated:false}}),result=calculateFinancialScenario("new_loan",{rawText:"кредит",amount:120000,currency:"RUB",termMonths:3,annualRate:0,paymentType:"annuity",startDate:"2027-01-01"},baseline);
  assert.deepEqual(result.paymentSchedule?.map(item=>item.date),["2027-02-01","2027-03-01","2027-04-01"]);assert.equal(result.paymentSchedule?.length,3);
  const before=result.projection.find(item=>item.date==="2026-12-12")!;assert.equal(before.scenarioBalance,before.baselineBalance);
  const april=result.projection.find(item=>item.date==="2027-04-01")!,may=result.projection.find(item=>item.date==="2027-05-12")!;assert.equal(april.scenarioBalance-april.baselineBalance,may.scenarioBalance-may.baselineBalance);
});

test("baseline учитывает короткий кредит как месячную нагрузку и явно помечает fallback долга",()=>{
  const state=fixture();state.accounts.push({id:"loan",name:"Кредит",type:"loan",baseKind:"loan",currency:"RUB",initialBalance:0,icon:"🏦",baseTerms:{loan:{principal:120000,termMonths:3,firstPaymentDate:"2026-09-01",plannedPaymentAmount:40000,annualRate:0,paymentType:"annuity"}}});
  const baseline=buildScenarioBaseline(state,{cash:100000,card:50000,loan:0},{capturedAt:"2026-08-12T10:00:00.000Z",asOfDate:"2026-08-12",horizonMonths:6}),debt=baseline.debts?.find(item=>item.id==="loan");
  assert.equal(baseline.existingDebt,120000);assert.equal(baseline.monthlyCreditPayments,40000);assert.equal(debt?.dataComplete,false);assert.ok(baseline.quality.warnings.some(item=>item.includes("ledger-остаток")));
});

test("исторический fallback создаёт явные оценочные cash-flow и снижает качество данных",()=>{
  const state=fixture();state.forecasts=[];state.transactions.push({id:"i1",type:"income",amount:90000,accountId:"card",categoryId:"salary",date:"2026-06-01"},{id:"i2",type:"income",amount:90000,accountId:"card",categoryId:"salary",date:"2026-07-01"},{id:"i3",type:"income",amount:90000,accountId:"card",categoryId:"salary",date:"2026-08-01"},{id:"e1",type:"expense",amount:30000,accountId:"card",categoryId:"home",date:"2026-06-02"},{id:"e2",type:"expense",amount:30000,accountId:"card",categoryId:"home",date:"2026-07-02"},{id:"e3",type:"expense",amount:30000,accountId:"card",categoryId:"home",date:"2026-08-02"});
  const baseline=buildScenarioBaseline(state,{}, {capturedAt:"2026-08-12T10:00:00.000Z",asOfDate:"2026-08-12",horizonMonths:2});
  assert.equal(baseline.monthlyPlannedIncome,90000);assert.equal(baseline.monthlyMandatoryExpenses,30000);assert.equal(baseline.quality.estimated,true);assert.equal(baseline.cashFlows.filter(item=>item.sourceType==="historical_estimate").length,4);
});

test("baseline исключает подтверждённые и пропущенные прогнозы, но учитывает перенос",()=>{
  const state=fixture(),createdAt="2026-08-12T10:00:00.000Z";
  state.forecasts=[
    {id:"done",type:"income",repeat:"once",amount:10000,accountId:"card",startDate:"2026-09-01",occurrenceActions:[{id:"done-action",occurrenceDate:"2026-09-01",action:"completed",createdAt}]},
    {id:"skipped",type:"expense",repeat:"once",amount:5000,accountId:"card",startDate:"2026-09-02",occurrenceActions:[{id:"skip-action",occurrenceDate:"2026-09-02",action:"skipped",createdAt}]},
    {id:"postponed",type:"expense",repeat:"once",amount:7000,accountId:"card",startDate:"2026-08-01",occurrenceActions:[{id:"postpone-action",occurrenceDate:"2026-08-01",action:"postponed",actualDate:"2026-10-01",createdAt}]}
  ];
  const baseline=buildScenarioBaseline(state,{}, {capturedAt:createdAt,asOfDate:"2026-08-12",horizonMonths:3});
  assert.equal(baseline.cashFlows.some(item=>item.sourceId==="done"||item.sourceId==="skipped"),false);
  assert.equal(baseline.cashFlows.find(item=>item.sourceId==="postponed")?.date,"2026-10-01");
});

test("общее сравнение вариантов меняет любые параметры и не мутирует сценарий",()=>{
  const scenario=createFinancialScenario({id:"s",type:"new_loan",input:{rawText:"кредит",amount:500000,currency:"RUB",termMonths:36,annualRate:24,paymentType:"annuity"},explicitFields:["amount","termMonths","annualRate","paymentType"],baseline:baseBaseline({spendableBalance:500000}),now:"2026-08-12T10:00:00.000Z"}),before=structuredClone(scenario),variants=compareScenarioVariants(scenario,[{termMonths:60},{upfrontPayment:100000},{annualRate:18}]);
  assert.equal(variants.length,3);assert.ok((variants[1].result.scenarioPrincipal??0)<(scenario.result?.scenarioPrincipal??0));assert.ok((variants[2].result.overpayment??0)<(scenario.result?.overpayment??0));assert.deepEqual(scenario,before);
});

function fixture():FinanceState{return{stateSchemaVersion:10,dataMode:"user",onboardingCompleted:true,accounts:[{id:"cash",name:"Наличные",type:"cash",baseKind:"asset",currency:"RUB",initialBalance:100000,icon:"💵"},{id:"card",name:"Карта",type:"debit_card",baseKind:"asset",currency:"RUB",initialBalance:50000,icon:"💳"}],categories:[{id:"salary",name:"Зарплата",type:"income",icon:"💼"},{id:"home",name:"Дом",type:"expense",expenseKind:"fixed",icon:"🏠"}],transactions:[{id:"transfer",type:"transfer",amount:10000,accountId:"cash",destinationAccountId:"card",date:"2026-08-01"}],budgets:[],forecasts:[{id:"salary-f",type:"income",repeat:"monthly",amount:90000,accountId:"card",categoryId:"salary",startDate:"2026-08-25"},{id:"rent-f",type:"expense",repeat:"monthly",amount:32000,accountId:"card",categoryId:"home",startDate:"2026-08-05"}],products:[],portfolio:[],goals:[],hiddenDashboardWidgets:[],showArchivedData:true,baseCurrency:"RUB",exchangeRates:[],reserveAccountIds:[]}}
function baseBaseline(patch:Partial<ScenarioBaseline>={}):ScenarioBaseline{return{capturedAt:"2026-08-12T10:00:00.000Z",asOfDate:"2026-08-12",horizonMonths:60,baseCurrency:"RUB",availableBalance:10000,reserveBalance:0,spendableBalance:10000,monthlyPlannedIncome:0,monthlyMandatoryExpenses:0,monthlyCreditPayments:0,monthlySubscriptions:0,existingDebt:0,balances:[],cashFlows:[],exchangeRates:[],quality:{level:"low",score:20,missing:["Доходы"],warnings:[],estimated:false},...patch}}
