"use client";

import { FormEvent, useId, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Plus, Trash2 } from "lucide-react";
import { Account, Budget, Category, DashboardWidgetId, FinancialGoal, InvestmentAsset, Transaction } from "@/lib/types";
import { formatMoney, transactionBaseAmount } from "@/lib/money";
import { groupTransactionsByAnalyticsCategory } from "@/lib/categoryHierarchy";
import { FinokDateField } from "@/components/FinokDateWheelPicker";
import { todayDateOnly } from "@/lib/dateOnly";

type Props = {
  accounts: Account[];
  balances: Record<string, number>;
  categories: Category[];
  goals: FinancialGoal[];
  portfolio: InvestmentAsset[];
  transactions: Transaction[];
  periodTransactions: Transaction[];
  onAddGoal: (goal: Omit<FinancialGoal, "id">) => void;
  onSetGoalSavedAmount: (id: string, amount: number) => void;
  onDeleteGoal: (id: string) => void;
  onSetExpenseKind: (id: string, kind: "fixed" | "variable") => void;
  visibleWidgets: DashboardWidgetId[];
};

export function OverviewInsights(props: Props) {
  const visible = new Set(props.visibleWidgets);
  if (!["cashflow", "expenseKinds", "investments", "goals"].some(widget => visible.has(widget as DashboardWidgetId))) return null;
  return (
    <div className="insights-grid">
      {visible.has("cashflow") && <CashFlowChart transactions={props.transactions} />}
      {visible.has("expenseKinds") && <ExpenseKindChart categories={props.categories} transactions={props.periodTransactions} onSetKind={props.onSetExpenseKind} />}
      {visible.has("investments") && <InvestmentYieldChart portfolio={props.portfolio} />}
      {visible.has("goals") && <GoalsChart accounts={props.accounts} balances={props.balances} goals={props.goals} onAdd={props.onAddGoal} onSetSavedAmount={props.onSetGoalSavedAmount} onDelete={props.onDeleteGoal} />}
    </div>
  );
}

export function BudgetHistoryChart({ budgets, transactions, anchorMonth }: { budgets: Budget[]; transactions: Transaction[]; anchorMonth: string }) {
  const data = useMemo(() => {
    const [year, month] = anchorMonth.split("-").map(Number);
    const formatter = new Intl.DateTimeFormat("ru-RU", { month: "short", year: "2-digit" });
    return Array.from({ length: 9 }, (_, index) => {
      const date = new Date(year, month - 1 + index - 5, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const limit = budgets.filter(budget => budget.month === key).reduce((sum, budget) => sum + budget.limit, 0);
      const spent = transactions.filter(tx => tx.type === "expense" && tx.date.startsWith(key)).reduce((sum, tx) => sum + transactionBaseAmount(tx), 0);
      return { month: formatter.format(date).replace(" г.", ""), limit, spent, execution: limit ? spent / limit * 100 : 0 };
    });
  }, [anchorMonth, budgets, transactions]);

  return (
    <section className="panel budget-history">
      <div className="panel-title"><div><h2>Выполнение бюджета по месяцам</h2><small>Пять месяцев до выбранного периода и три после</small></div></div>
      <ResponsiveContainer width="100%" height={270}>
        <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid stroke="#eceef3" vertical={false} />
          <XAxis dataKey="month" tickLine={false} axisLine={false} />
          <YAxis tickLine={false} axisLine={false} width={54} tickFormatter={compactMoney} />
          <Tooltip formatter={(value, name, item) => [name === "execution" ? `${Number(value).toFixed(0)}%` : formatMoney(Number(value)), name === "spent" ? "Потрачено" : name === "limit" ? "Лимит" : "Выполнение"]} labelFormatter={label => String(label)} />
          <Bar dataKey="limit" fill="#dcd7ff" radius={[7, 7, 0, 0]} />
          <Bar dataKey="spent" fill="#6d5dfc" radius={[7, 7, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
      <div className="chart-key"><span className="transfer">● Лимит</span><span className="expense">● Потрачено</span></div>
    </section>
  );
}

function CashFlowChart({ transactions }: { transactions: Transaction[] }) {
  const data = useMemo(() => {
    const formatter = new Intl.DateTimeFormat("ru-RU", { month: "short" });
    return Array.from({ length: 6 }, (_, offset) => {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() - (5 - offset));
      const key = todayDateOnly(date).slice(0, 7);
      const monthTransactions = transactions.filter(tx => tx.date.startsWith(key));
      const income = monthTransactions.filter(tx => tx.type === "income").reduce((sum, tx) => sum + transactionBaseAmount(tx), 0);
      const expense = monthTransactions.filter(tx => tx.type === "expense").reduce((sum, tx) => sum + transactionBaseAmount(tx), 0);
      return { month: formatter.format(date).replace(".", ""), income, expense, net: income - expense };
    });
  }, [transactions]);

  return (
    <section className="panel insight-panel insight-wide">
      <div className="panel-title"><div><h2>Cash flow</h2><small>Доходы, расходы и чистый поток за 6 месяцев</small></div></div>
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={data} margin={{ left: 0, right: 10, top: 8, bottom: 0 }}>
          <CartesianGrid stroke="#eceef3" vertical={false} />
          <XAxis dataKey="month" tickLine={false} axisLine={false} />
          <YAxis tickLine={false} axisLine={false} width={54} tickFormatter={compactMoney} />
          <Tooltip formatter={(value, name) => [formatMoney(Number(value)), name === "income" ? "Доходы" : name === "expense" ? "Расходы" : "Чистый поток"]} />
          <Line type="monotone" dataKey="income" stroke="#00a884" strokeWidth={3} dot={false} />
          <Line type="monotone" dataKey="expense" stroke="#e85d75" strokeWidth={3} dot={false} />
          <Line type="monotone" dataKey="net" stroke="#6d5dfc" strokeWidth={3} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
      <div className="chart-key"><span className="income">● Доходы</span><span className="expense">● Расходы</span><span className="transfer">● Чистый поток</span></div>
    </section>
  );
}

function ExpenseKindChart({ categories, transactions, onSetKind }: { categories: Category[]; transactions: Transaction[]; onSetKind: Props["onSetExpenseKind"] }) {
  const totals = groupTransactionsByAnalyticsCategory(categories,transactions,"expense",transactionBaseAmount).map(item => ({ category:item.category,kind:item.category.expenseKind ?? inferredExpenseKind(item.category.name),value:item.value }));
  const data = [
    { name: "Постоянные", value: totals.filter(item => item.kind === "fixed").reduce((sum, item) => sum + item.value, 0), color: "#6d5dfc" },
    { name: "Переменные", value: totals.filter(item => item.kind === "variable").reduce((sum, item) => sum + item.value, 0), color: "#ff9f43" }
  ];
  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <section className="panel insight-panel">
      <div className="panel-title"><div><h2>Постоянные и переменные</h2><small>Структура расходов за выбранный период</small></div></div>
      {total > 0 ? <>
        <ResponsiveContainer width="100%" height={210}>
          <PieChart><Pie data={data} dataKey="value" innerRadius={55} outerRadius={82} paddingAngle={4}>{data.map(item => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip formatter={value => formatMoney(Number(value))} /></PieChart>
        </ResponsiveContainer>
        <div className="percent-legend">{data.map(item => <div key={item.name}><span style={{ background: item.color }} /><b>{item.name}</b><strong>{total ? Math.round(item.value / total * 100) : 0}%</strong></div>)}</div>
      </> : <div className="empty">Нет расходов за выбранный период.</div>}
      <details className="expense-settings"><summary>Настроить категории</summary>{totals.map(item => <label key={item.category.id}>{item.category.icon} {item.category.name}<select value={item.kind} onChange={event => onSetKind(item.category.id, event.target.value as "fixed" | "variable")}><option value="fixed">Постоянные</option><option value="variable">Переменные</option></select></label>)}</details>
    </section>
  );
}

function InvestmentYieldChart({ portfolio }: { portfolio: InvestmentAsset[] }) {
  const data = portfolio.filter(asset => asset.status === "sold").map(asset => {
    const invested = asset.purchaseBaseAmount ?? asset.purchaseAmount + asset.purchaseCommission;
    const returned = asset.saleBaseAmount ?? (asset.saleAmount ?? 0) - (asset.saleCommission ?? 0);
    return { name: asset.name, yield: invested ? (returned - invested) / invested * 100 : 0 };
  });

  return (
    <section className="panel insight-panel">
      <div className="panel-title"><div><h2>Доходность инвестиций</h2><small>Результат завершённых сделок</small></div></div>
      {data.length ? <ResponsiveContainer width="100%" height={250}>
        <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}><CartesianGrid stroke="#eceef3" vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} width={46} tickFormatter={value => `${value}%`} /><Tooltip formatter={value => `${Number(value).toFixed(2)}%`} /><Bar dataKey="yield" radius={[8, 8, 0, 0]}>{data.map(item => <Cell key={item.name} fill={item.yield >= 0 ? "#00a884" : "#e85d75"} />)}</Bar></BarChart>
      </ResponsiveContainer> : <div className="empty">Доходность появится после продажи актива.</div>}
    </section>
  );
}

function GoalsChart({ accounts, balances, goals, onAdd, onSetSavedAmount, onDelete }: {
  accounts: Account[];
  balances: Record<string, number>;
  goals: FinancialGoal[];
  onAdd: Props["onAddGoal"];
  onSetSavedAmount: Props["onSetGoalSavedAmount"];
  onDelete: Props["onDeleteGoal"];
}) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [currentAmount,setCurrentAmount]=useState("");const [monthly,setMonthly]=useState("");const [targetDate,setTargetDate]=useState("");const [expectedReturn,setExpectedReturn]=useState("0");const [inflation,setInflation]=useState("0");const [priority,setPriority]=useState<"high"|"medium"|"low">("medium");

  function submit(event: FormEvent) {
    event.preventDefault();
    const amount = Number(target.replace(",", "."));
    if (!name.trim() || !amount || amount <= 0 || !accountId) return;
    onAdd({ name: name.trim(), targetAmount: amount, accountId,currentAmount:Number(currentAmount)||0,monthlyContribution:Number(monthly)||0,targetDate:targetDate||undefined,expectedReturn:Number(expectedReturn)||0,inflationRate:Number(inflation)||0,priority,linkedAccountIds:[accountId] });
    setName(""); setTarget(""); setShowForm(false);
  }

  return (
    <section className="panel insight-panel insight-wide">
      <div className="panel-title"><div><h2>Финансовые цели</h2><small>Прогресс по счёту или по введённой сумме</small></div><button className="small-button" onClick={() => setShowForm(value => !value)}><Plus size={16} /> Цель</button></div>
      {showForm && <form className="goal-form expanded" onSubmit={submit}><input value={name} onChange={e => setName(e.target.value)} placeholder="Название цели" /><select value={accountId} onChange={e => setAccountId(e.target.value)}>{accounts.map(account => <option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}</select><input inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} placeholder="Целевая сумма" /><input inputMode="decimal" value={currentAmount} onChange={e=>setCurrentAmount(e.target.value)} placeholder="Уже накоплено отдельно"/><input inputMode="decimal" value={monthly} onChange={e=>setMonthly(e.target.value)} placeholder="Пополнение в месяц"/><FinokDateField value={targetDate} onChange={setTargetDate} label="Дата цели"/><input inputMode="decimal" value={expectedReturn} onChange={e=>setExpectedReturn(e.target.value)} placeholder="Доходность, %"/><input inputMode="decimal" value={inflation} onChange={e=>setInflation(e.target.value)} placeholder="Инфляция, %"/><select value={priority} onChange={e=>setPriority(e.target.value as typeof priority)}><option value="high">Высокий приоритет</option><option value="medium">Средний приоритет</option><option value="low">Низкий приоритет</option></select><button className="primary">Добавить</button></form>}
      <div className="goals-list">{goals.map(goal => {
        const account = accounts.find(item => item.id === goal.accountId);
        const linked = goal.linkedAccountIds?.length ? goal.linkedAccountIds : [goal.accountId];
        const automaticAmount = Math.max(0, (goal.currentAmount ?? 0) + linked.reduce((sum, id) => sum + (balances[id] ?? 0), 0));
        const manualAmount = goal.manualSavedAmount;
        const isManual = typeof manualAmount === "number" && Number.isFinite(manualAmount) && manualAmount >= 0;
        const current = isManual ? manualAmount : automaticAmount;
        const progress = Math.min(100, current / goal.targetAmount * 100);
        const months=goal.targetDate?Math.max(1,monthsUntil(goal.targetDate)):undefined;const effectiveTarget=goal.targetAmount*(1+(goal.inflationRate??0)/100*(months??0)/12);const required=months?Math.max(0,(effectiveTarget-current)/months):0;const currentRate=goal.monthlyContribution??0;const projectedMonths=currentRate>0?Math.ceil(Math.max(0,effectiveTarget-current)/currentRate):Infinity;const delay=months&&Number.isFinite(projectedMonths)?Math.max(0,projectedMonths-months):undefined;
        return <div className="goal-row" key={goal.id}><div className="goal-head"><span><b>{goal.name}</b><small>{account?.icon} {account?.name} · приоритет {goal.priority==="high"?"высокий":goal.priority==="low"?"низкий":"средний"}</small></span><strong>{Math.round(progress)}%</strong><button className="delete" onClick={() => onDelete(goal.id)} aria-label="Удалить цель"><Trash2 size={16} /></button></div><div className="goal-progress"><i style={{ width: `${progress}%` }} /></div><div className="goal-values"><span>{formatMoney(current, account?.currency)}</span><span>из {formatMoney(effectiveTarget, account?.currency)}</span></div>
          <GoalSavingsEditor
            name={goal.name}
            amount={current}
            isManual={isManual}
            onSave={amount => onSetSavedAmount(goal.id, amount)}
          />
          {months&&<div className="goal-forecast"><span>Нужно откладывать <b>{formatMoney(required,account?.currency)} в месяц</b></span><span>{currentRate<=0?"Регулярное пополнение не задано.":delay&&delay>0?`При текущем темпе цель будет достигнута на ${delay} мес. позже.`:"Текущий темп позволяет достигнуть цели вовремя."}</span><small>Доходность {goal.expectedReturn??0}% · инфляция {goal.inflationRate??0}%</small></div>}</div>;
      })}{!goals.length && !showForm && <div className="empty">Добавьте цель и выберите счёт для её накопления.</div>}</div>
    </section>
  );
}

function GoalSavingsEditor({ name, amount, isManual, onSave }: {
  name: string;
  amount: number;
  isManual: boolean;
  onSave: (amount: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [showError, setShowError] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const formId = useId();
  const errorId = `${formId}-error`;

  function closeEditor() {
    setDraft(null);
    setShowError(false);
    editButton.current?.focus();
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft?.trim() ?? "";
    const validFormat = /^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[,.]\d{1,2})?$/.test(text);
    const value = Number(text.replace(/\s/g, "").replace(",", "."));
    if (!validFormat || !Number.isSafeInteger(Math.round(value * 100))) {
      setShowError(true);
      return;
    }
    onSave(value);
    closeEditor();
  }

  return (
    <div className="goal-savings">
      <div className="goal-savings-actions">
        <button
          type="button"
          className="small-button"
          ref={editButton}
          aria-label={`Изменить накопления: ${name}`}
          aria-expanded={draft !== null}
          aria-controls={draft === null ? undefined : formId}
          onClick={() => {
            if (draft === null) {
              setDraft(amount.toLocaleString("ru-RU", { useGrouping: false, maximumFractionDigits: 2 }));
            } else {
              closeEditor();
            }
          }}
        >
          Изменить накопления
        </button>
        {isManual && <small>Прогресс по введённой сумме</small>}
      </div>
      {draft !== null && (
        <form id={formId} className="goal-savings-form" onSubmit={save}>
          <label>
            Накоплено по цели
            <input
              autoFocus
              inputMode="decimal"
              value={draft}
              aria-invalid={showError}
              aria-describedby={showError ? errorId : undefined}
              onChange={event => {
                setDraft(event.target.value);
                setShowError(false);
              }}
            />
          </label>
          {showError && <p id={errorId} role="alert">Введите сумму от нуля, до двух знаков после запятой.</p>}
          <div className="goal-savings-actions">
            <button type="submit" className="primary">Сохранить</button>
            <button type="button" className="small-button" onClick={closeEditor}>Отмена</button>
          </div>
        </form>
      )}
    </div>
  );
}

function monthsUntil(date:string){const target=new Date(`${date}T00:00:00`);const now=new Date();return Math.max(0,(target.getFullYear()-now.getFullYear())*12+target.getMonth()-now.getMonth())}

function inferredExpenseKind(name: string): "fixed" | "variable" {
  return /(дом|жиль|аренд|коммун|связ|интернет|подпис|кредит|ипотек|страх)/i.test(name) ? "fixed" : "variable";
}

function compactMoney(value: number) {
  return new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}
