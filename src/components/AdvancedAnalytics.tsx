"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Account, Budget, CalendarSettings, Category, DashboardWidgetId, ExchangeRate, FinancialProduct, Forecast, Transaction } from "@/lib/types";
import { formatMoney, transactionBaseAmount } from "@/lib/money";
import { projectDepositValue } from "@/lib/productMath";
import { forecastAmountInCurrency } from "@/lib/forecastCurrency";
import { groupTransactionsByAnalyticsCategory, visibleAnalyticsCategoryId } from "@/lib/categoryHierarchy";
import { todayDateOnly } from "@/lib/dateOnly";

type Props = { transactions: Transaction[]; categories: Category[]; budgets: Budget[]; anchorMonth: string; visibleWidgets: DashboardWidgetId[]; calendarSettings:CalendarSettings; onSelectDate: (date: string) => void };
const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
const moneyTick = (value: number) => new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 }).format(value);
const expenseKind = (category?: Category) => category?.expenseKind ?? (category && /(дом|жиль|аренд|коммун|связ|интернет|подпис|кредит|ипотек|страх)/i.test(category.name) ? "fixed" : "variable");

export function AdvancedAnalytics({ transactions, categories, budgets, anchorMonth, visibleWidgets, calendarSettings,onSelectDate }: Props) {
  const visible = new Set(visibleWidgets);
  const expenses = transactions.filter(tx => tx.type === "expense");
  const monthExpenses = expenses.filter(tx => tx.date.startsWith(anchorMonth));
  const [year, month] = anchorMonth.split("-").map(Number);
  const days = new Date(year, month, 0).getDate();
  const today = new Date();
  const elapsed = anchorMonth === monthKey(today) ? today.getDate() : anchorMonth < monthKey(today) ? days : 0;
  const monthlySeries = useMemo(() => Array.from({ length: 6 }, (_, index) => {
    const date = new Date(year, month - 1 - (5 - index), 1);
    const key = monthKey(date);
    const txs = transactions.filter(tx => tx.date.startsWith(key));
    const income = txs.filter(tx => tx.type === "income").reduce((sum, tx) => sum + transactionBaseAmount(tx), 0);
    const expense = txs.filter(tx => tx.type === "expense").reduce((sum, tx) => sum + transactionBaseAmount(tx), 0);
    const fixed = txs.filter(tx => tx.type === "expense" && expenseKind(categories.find(c => c.id === tx.categoryId)) === "fixed").reduce((sum, tx) => sum + transactionBaseAmount(tx), 0);
    return { month: new Intl.DateTimeFormat("ru-RU", { month: "short" }).format(date), income, expense, savings: income ? (income - expense) / income * 100 : 0, fixedRatio: income ? fixed / income * 100 : 0 };
  }), [categories, month, transactions, year]);

  const actualByCategory=new Map(groupTransactionsByAnalyticsCategory(categories,monthExpenses,"expense",transactionBaseAmount).map(item=>[item.category.id,item.value]));
  const limitByCategory=new Map<string,number>();
  budgets.filter(item=>item.month===anchorMonth).forEach(budget=>{const visibleId=visibleAnalyticsCategoryId(budget.categoryId,categories)??budget.categoryId;limitByCategory.set(visibleId,(limitByCategory.get(visibleId)??0)+budget.limit)});
  const categoryBudget=[...new Set([...actualByCategory.keys(),...limitByCategory.keys()])].map(id=>{const category=categories.find(item=>item.id===id);const limit=limitByCategory.get(id)??0,actual=actualByCategory.get(id)??0,projected=elapsed?actual/elapsed*days:0;return {name:category?.name??"Категория",limit,actual,projected,overrun:Math.max(0,projected-limit)}}).filter(item=>item.limit||item.actual);
  const totalLimit = categoryBudget.reduce((sum, item) => sum + item.limit, 0);
  const dailySpent = new Map<number, number>();
  monthExpenses.forEach(tx => dailySpent.set(Number(tx.date.slice(8, 10)), (dailySpent.get(Number(tx.date.slice(8, 10))) ?? 0) + transactionBaseAmount(tx)));
  let cumulative = 0;
  const pace = Array.from({ length: days }, (_, index) => { const day = index + 1; cumulative += dailySpent.get(day) ?? 0; return { day, ideal: totalLimit * (1 - day / days), actual: totalLimit - cumulative }; });

  return <div className="insights-grid advanced-insights">
    {visible.has("savingsRate") && <Chart title="Коэффициент сбережений" subtitle="Сохранённая доля дохода по месяцам" wide><ResponsiveContainer width="100%" height={250}><LineChart data={monthlySeries}><Grid /><XAxis dataKey="month" /><YAxis tickFormatter={v => `${v}%`} /><Tooltip formatter={v => `${Number(v).toFixed(1)}%`} /><Line dataKey="savings" name="Сбережения" stroke="#00a884" strokeWidth={3} /></LineChart></ResponsiveContainer></Chart>}
    {visible.has("budgetForecast") && <Chart title="План, факт и прогноз бюджета" subtitle={`Прогноз на конец ${anchorMonth}`} wide>{categoryBudget.length ? <><ResponsiveContainer width="100%" height={300}><BarChart data={categoryBudget}><Grid /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tickFormatter={moneyTick} /><Tooltip formatter={v => formatMoney(Number(v))} /><Legend /><Bar dataKey="limit" name="Лимит" fill="#dcd7ff" /><Bar dataKey="actual" name="Потрачено" fill="#6d5dfc" /><Bar dataKey="projected" name="Прогноз" fill="#e85d75" /></BarChart></ResponsiveContainer><div className="forecast-budget-list">{categoryBudget.filter(x => x.overrun > 0).map(x => <span key={x.name}><b>{x.name}</b> ожидаемый перерасход {formatMoney(x.overrun)}</span>)}</div></> : <Empty />}</Chart>}
    {visible.has("budgetPace") && <Chart title="Остаток бюджета по дням" subtitle="Идеальная и фактическая траектории" wide>{totalLimit ? <ResponsiveContainer width="100%" height={260}><LineChart data={pace}><Grid /><XAxis dataKey="day" /><YAxis tickFormatter={moneyTick} /><Tooltip formatter={v => formatMoney(Number(v))} /><Legend /><Line dataKey="ideal" name="Идеальный остаток" stroke="#a9a1ff" dot={false} /><Line dataKey="actual" name="Фактический остаток" stroke="#6d5dfc" strokeWidth={3} dot={false} /></LineChart></ResponsiveContainer> : <Empty text="Задайте лимиты на выбранный месяц." />}</Chart>}
    {visible.has("calendar") && <CalendarHeatmap month={anchorMonth} expenses={monthExpenses} firstDay={calendarSettings.firstDayOfWeek} onSelect={onSelectDate} />}
    {visible.has("weekday") && <WeekdayChart expenses={expenses} />}
    {visible.has("categoryStats") && <CategoryStats expenses={monthExpenses} categories={categories} />}
    {visible.has("expenseChange") && <ExpenseChange transactions={transactions} categories={categories} month={anchorMonth} />}
    {visible.has("fixedRatio") && <Chart title="Постоянные расходы к доходу" subtitle="Чем ниже доля, тем выше финансовая гибкость"><ResponsiveContainer width="100%" height={250}><BarChart data={monthlySeries}><Grid /><XAxis dataKey="month" /><YAxis tickFormatter={v => `${v}%`} /><Tooltip formatter={v => `${Number(v).toFixed(1)}%`} /><Bar dataKey="fixedRatio" name="Доля" fill="#ff9f43" radius={[7, 7, 0, 0]} /></BarChart></ResponsiveContainer></Chart>}
    {visible.has("anomalies") && <Anomalies expenses={expenses} categories={categories} />}
  </div>;
}

function CalendarHeatmap({ month, expenses,firstDay, onSelect }: { month: string; expenses: Transaction[];firstDay:0|1; onSelect: (date: string) => void }) {
  const [year, number] = month.split("-").map(Number); const count = new Date(year, number, 0).getDate();
  const totals = Array.from({ length: count }, (_, i) => expenses.filter(tx => Number(tx.date.slice(8, 10)) === i + 1).reduce((s, tx) => s + transactionBaseAmount(tx), 0));
  const max = Math.max(...totals, 1); const first = (new Date(year, number - 1, 1).getDay()-firstDay+7)%7;const names=firstDay===1?"Пн Вт Ср Чт Пт Сб Вс":"Вс Пн Вт Ср Чт Пт Сб";
  return <Chart title="Финансовый календарь" subtitle="Нажмите на день, чтобы открыть операции"><div className="calendar-weekdays">{names.split(" ").map(x => <span key={x}>{x}</span>)}</div><div className="finance-calendar">{Array.from({ length: first }, (_, i) => <i key={`blank-${i}`} />)}{totals.map((value, i) => <button key={i} title={formatMoney(value)} onClick={() => onSelect(`${month}-${String(i + 1).padStart(2, "0")}`)} style={{ background: value ? `rgba(109,93,252,${.18 + value / max * .82})` : undefined }}><b>{i + 1}</b><small>{value ? moneyTick(value) : "—"}</small></button>)}</div></Chart>;
}

function WeekdayChart({ expenses }: { expenses: Transaction[] }) {
  const names = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  const data = names.map((name, index) => { const items = expenses.filter(tx => (new Date(`${tx.date}T12:00:00`).getDay() + 6) % 7 === index); const values = items.map(transactionBaseAmount).sort((a,b) => a-b); return { name, average: items.length ? values.reduce((a,b)=>a+b,0)/items.length : 0, median: values.length ? values[Math.floor(values.length/2)] : 0, count: items.length }; });
  return <Chart title="Расходы по дням недели" subtitle="Средний и медианный чек"><ResponsiveContainer width="100%" height={250}><ComposedChart data={data}><Grid /><XAxis dataKey="name" /><YAxis tickFormatter={moneyTick} /><Tooltip formatter={(v,n) => n === "count" ? Number(v) : formatMoney(Number(v))} /><Legend /><Bar dataKey="average" name="Средний" fill="#6d5dfc" /><Line dataKey="median" name="Медиана" stroke="#ff9f43" strokeWidth={2} /><Line dataKey="count" name="Операций" stroke="#00a884" hide /></ComposedChart></ResponsiveContainer></Chart>;
}

function CategoryStats({ expenses, categories }: { expenses: Transaction[]; categories: Category[] }) {
  const rows = groupTransactionsByAnalyticsCategory(categories,expenses,"expense",transactionBaseAmount).map(item=>({c:item.category,count:item.transactions.length,total:item.value,average:item.transactions.length?item.value/item.transactions.length:0}));
  return <Chart title="Частота покупок и средний чек" subtitle="По категориям выбранного месяца" wide>{rows.length ? <div className="analytics-table"><div className="analytics-table-head"><span>Категория</span><span>Операций</span><span>Средний чек</span><span>Всего</span></div>{rows.map(x=><div key={x.c.id}><b>{x.c.icon} {x.c.name}</b><span>{x.count}</span><span>{formatMoney(x.average)}</span><strong>{formatMoney(x.total)}</strong></div>)}</div> : <Empty />}</Chart>;
}

function ExpenseChange({ transactions, categories, month }: { transactions: Transaction[]; categories: Category[]; month: string }) {
  const [y,m]=month.split("-").map(Number); const previous=monthKey(new Date(y,m-2,1));
  const grouped=(key:string)=>new Map(groupTransactionsByAnalyticsCategory(categories,transactions.filter(tx=>tx.date.startsWith(key)),"expense",transactionBaseAmount).map(item=>[item.category.id,item]));const current=grouped(month),prior=grouped(previous);const data=[...new Set([...current.keys(),...prior.keys()])].map(id=>({name:(current.get(id)??prior.get(id))!.category.name,change:(current.get(id)?.value??0)-(prior.get(id)?.value??0)})).filter(x=>x.change).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change));
  return <Chart title="Почему изменились расходы" subtitle="Вклад категорий относительно прошлого месяца" wide>{data.length ? <ResponsiveContainer width="100%" height={280}><BarChart data={data} layout="vertical"><Grid /><XAxis type="number" tickFormatter={moneyTick} /><YAxis type="category" dataKey="name" width={100} /><Tooltip formatter={v=>formatMoney(Number(v))} /><Bar dataKey="change" name="Изменение">{data.map((x,i)=><Cell key={i} fill={x.change>=0?"#e85d75":"#00a884"}/>)}</Bar></BarChart></ResponsiveContainer> : <Empty />}</Chart>;
}

function Anomalies({ expenses, categories }: { expenses: Transaction[]; categories: Category[] }) {
  const anomalies=expenses.filter(tx=>{ const values=expenses.filter(x=>x.categoryId===tx.categoryId).map(transactionBaseAmount).sort((a,b)=>a-b); if(values.length<3)return false; return transactionBaseAmount(tx)>values[Math.floor(values.length/2)]*3; }).sort((a,b)=>transactionBaseAmount(b)-transactionBaseAmount(a)).slice(0,8);
  return <Chart title="Аномальные расходы" subtitle="Операции выше тройной медианы категории">{anomalies.length?<div className="anomaly-list">{anomalies.map(tx=><div key={tx.id}><span><b>{categories.find(c=>c.id===tx.categoryId)?.icon} {tx.title||categories.find(c=>c.id===tx.categoryId)?.name||"Расход"}</b><small>{tx.date}</small></span><strong>{formatMoney(transactionBaseAmount(tx))}</strong></div>)}</div>:<Empty text="Аномалий пока не найдено."/>}</Chart>;
}

export function ForecastBalanceChart({ accounts, balances, forecasts, transactions, days, rates, baseCurrency }: { accounts: Account[]; balances: Record<string, number>; forecasts: Array<{ forecast: Forecast; date: string }>; transactions: Transaction[]; days: number; rates: ExchangeRate[]; baseCurrency: string }) {
  const [accountId,setAccountId]=useState(accounts[0]?.id??""); const account=accounts.find(a=>a.id===accountId); let balance=balances[accountId]??0; const today=new Date();
  const data=Array.from({length:days+1},(_,i)=>{ const date=new Date(today); date.setDate(date.getDate()+i); const key=todayDateOnly(date); const events=forecasts.filter(x=>x.date===key&&x.forecast.accountId===accountId); const factual=transactions.filter(transaction=>transaction.date===key&&transaction.accountId===accountId&&transaction.recordStatus!=="cancelled"&&transaction.recordStatus!=="archived"&&(transaction.type==="income"||transaction.type==="expense")); balance+=events.reduce((s,x)=>{const amount=forecastAmountInCurrency(x.forecast,account?.currency??baseCurrency,key,rates,account,baseCurrency)??0;return s+(x.forecast.type==="income"?amount:-amount)},0); if(i>0)balance+=factual.reduce((sum,transaction)=>sum+(transaction.type==="income"?1:-1)*(transaction.parts?.find(part=>part.accountId===accountId)?.amount??transaction.amount),0); return {date:key.slice(5),balance}; });
  const firstNegative=data.find(x=>x.balance<0);
  const eventMarkers=forecasts.filter(item=>item.forecast.accountId===accountId).slice(0,3);
  return <section className="panel forecast-balance"><div className="panel-title"><div><h2>Прогноз баланса счёта</h2><small>{firstNegative?`Баланс уйдёт ниже нуля ${firstNegative.date}`:"Отрицательный баланс не ожидается"}</small></div><select value={accountId} onChange={e=>setAccountId(e.target.value)}>{accounts.map(a=><option key={a.id} value={a.id}>{a.icon} {a.name}</option>)}</select></div>{account?<ResponsiveContainer width="100%" height={280}><LineChart data={data}><Grid/><XAxis dataKey="date"/><YAxis tickFormatter={moneyTick}/><Tooltip formatter={v=>formatMoney(Number(v),account.currency)}/><ReferenceLine x={data[0]?.date} stroke="#00a884" strokeDasharray="4 4" label={{value:"Сегодня",position:"insideTopLeft",fontSize:11}}/>{eventMarkers.map((item,index)=><ReferenceLine key={`${item.forecast.id}-${item.date}`} x={item.date.slice(5)} stroke="#f5a623" strokeOpacity={.45} label={{value:index<2?(item.forecast.comment||"Событие"):"",position:"insideTopRight",fontSize:10}}/>)}<Line dataKey="balance" name="Баланс" stroke={firstNegative?"#e85d75":"#6d5dfc"} strokeWidth={3} dot={false}/></LineChart></ResponsiveContainer>:<Empty text="Создайте счёт для прогноза."/>}</section>;
}

export function DepositGrowthChart({ deposits }: { deposits: FinancialProduct[] }) {
  const [id,setId]=useState(deposits[0]?.id??""); const deposit=deposits.find(x=>x.id===id)??deposits[0];
  if(!deposit)return null;const today=todayDateOnly(),endDate=deposit.endDate&&deposit.endDate>today?deposit.endDate:addMonths(today,12),months=Math.max(1,Math.ceil((Date.parse(`${endDate}T12:00:00Z`)-Date.parse(`${today}T12:00:00Z`))/2629800000)),step=Math.max(1,Math.ceil(months/24)),offsets=Array.from({length:Math.floor(months/step)+1},(_,index)=>index*step);if(offsets.at(-1)!==months)offsets.push(months);
  const data=offsets.map(month=>{const date=month===months?endDate:addMonths(today,month),value=projectDepositValue(deposit,today,date);return {month,date,principal:value.own,interest:value.interest,total:value.total};});
  return <section className="panel deposit-growth product-chart" data-edge-swipe-ignore><div className="panel-title"><div><h2>Прогноз роста</h2><small>Расчёт по ставке, сроку и капитализации вклада</small></div>{deposits.length>1&&<select value={deposit.id} onChange={e=>setId(e.target.value)}>{deposits.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>}</div><div className="product-chart-surface"><ResponsiveContainer width="100%" height={280}><ComposedChart data={data}><Grid/><XAxis dataKey="month" tickFormatter={v=>`${v} мес.`}/><YAxis tickFormatter={moneyTick}/><Tooltip labelFormatter={(_label,_payload)=>undefined} formatter={v=>formatMoney(Number(v),deposit.currency)}/><Legend/><Bar dataKey="principal" name="Собственные средства" stackId="a" fill="#dcd7ff"/><Bar dataKey="interest" name="Проценты" stackId="a" fill="#00a884"/></ComposedChart></ResponsiveContainer></div></section>;
}

function Chart({title,subtitle,wide,children}:{title:string;subtitle:string;wide?:boolean;children:ReactNode}){return <section className={`panel insight-panel${wide?" insight-wide":""}`}><div className="panel-title"><div><h2>{title}</h2><small>{subtitle}</small></div></div>{children}</section>}
function Grid(){return <CartesianGrid stroke="#eceef3" vertical={false}/>}
function Empty({text="Недостаточно данных за выбранный период."}:{text?:string}){return <div className="empty">{text}</div>}
function addMonths(value:string,months:number){const date=new Date(`${value}T12:00:00Z`);date.setUTCMonth(date.getUTCMonth()+months);return date.toISOString().slice(0,10)}
