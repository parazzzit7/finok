"use client";

import { useState } from "react";
import { CalendarDays, ChevronDown, Settings2, SlidersHorizontal, X } from "lucide-react";
import { Account, Category, DashboardWidgetId } from "@/lib/types";
import { OverviewSettings } from "@/components/SettingsPanel";

export type OverviewMode = "main" | "investments" | "budget" | "all";

const MODES: Array<{ id: OverviewMode; icon: string; label: string }> = [
  { id: "main", icon: "📊", label: "Основное" },
  { id: "investments", icon: "📈", label: "Инвестиции" },
  { id: "budget", icon: "🎯", label: "Бюджет" },
  { id: "all", icon: "💼", label: "Всё" }
];

type Props = {
  mode: OverviewMode;
  onMode: (mode: OverviewMode) => void;
  from: string;
  to: string;
  accountId: string;
  categoryId: string;
  accounts: Account[];
  categories: Category[];
  hiddenWidgets: DashboardWidgetId[];
  onChangeWidget: (widget: DashboardWidgetId, visible: boolean) => void;
  onShowAllWidgets: () => void;
  onApply: (filter: { from: string; to: string; accountId: string; categoryId: string }) => void;
};

export function OverviewMobileControls(props: Props) {
  const [sheet, setSheet] = useState<"filters" | "widgets" | null>(null);
  const [draft, setDraft] = useState({ from: props.from, to: props.to, accountId: props.accountId, categoryId: props.categoryId });
  const account = props.accounts.find(item => item.id === props.accountId);
  const period = periodLabel(props.from, props.to);

  function openFilters() {
    setDraft({ from: props.from, to: props.to, accountId: props.accountId, categoryId: props.categoryId });
    setSheet("filters");
  }

  function quickPeriod(kind: "today" | "week" | "month" | "year") {
    const today = localDate(new Date());
    const start = new Date(`${today}T12:00:00`);
    if (kind === "week") start.setDate(start.getDate() - 6);
    if (kind === "month") start.setDate(1);
    if (kind === "year") start.setMonth(0, 1);
    props.onApply({ ...draft, from: kind === "today" ? today : localDate(start), to: today, accountId: props.accountId, categoryId: props.categoryId });
  }

  return <>
    <section className="overview-sticky-controls">
      <div className="overview-control-title"><strong>Обзор</strong><button onClick={() => setSheet("widgets")}><Settings2 size={17}/> Настроить</button></div>
      <div className="overview-primary-filters">
        <button onClick={openFilters}><CalendarDays size={17}/><span>{period}</span><ChevronDown size={15}/></button>
        <button onClick={openFilters}><span>{account?.icon ?? "🏦"}</span><span>{account?.name ?? "Все счета"}</span><ChevronDown size={15}/></button>
        <button className="filter-icon-button" aria-label="Открыть фильтры" onClick={openFilters}><SlidersHorizontal size={18}/></button>
      </div>
      <div className="quick-periods" aria-label="Быстрый выбор периода">
        <button onClick={() => quickPeriod("today")}>Сегодня</button>
        <button onClick={() => quickPeriod("week")}>Неделя</button>
        <button onClick={() => quickPeriod("month")}>Месяц</button>
        <button onClick={() => quickPeriod("year")}>Год</button>
      </div>
      <div className="overview-mode-carousel">
        {MODES.map(item => <button key={item.id} className={props.mode === item.id ? "active" : ""} onClick={() => props.onMode(item.id)}>{item.icon} {item.label}</button>)}
      </div>
    </section>

    {sheet && <div className="overview-sheet-backdrop" onMouseDown={() => setSheet(null)}>
      <section className="overview-bottom-sheet" onMouseDown={event => event.stopPropagation()}>
        <header><div><h2>{sheet === "filters" ? "Фильтры обзора" : "Настроить обзор"}</h2><small>{sheet === "filters" ? "Выберите данные для всех графиков" : "Изменения сразу применяются к ленте"}</small></div><button aria-label="Закрыть" onClick={() => setSheet(null)}><X size={21}/></button></header>
        {sheet === "filters" ? <>
          <div className="overview-sheet-fields">
            <label>С даты<input type="date" value={draft.from} onChange={event => setDraft(value => ({ ...value, from: event.target.value }))}/></label>
            <label>По дату<input type="date" value={draft.to} onChange={event => setDraft(value => ({ ...value, to: event.target.value }))}/></label>
            <label>Счёт<select value={draft.accountId} onChange={event => setDraft(value => ({ ...value, accountId: event.target.value }))}><option value="all">Все счета</option>{props.accounts.map(item => <option key={item.id} value={item.id}>{item.icon} {item.name}{item.archived ? " (архив)" : ""}</option>)}</select></label>
            <label>Категория<select value={draft.categoryId} onChange={event => setDraft(value => ({ ...value, categoryId: event.target.value }))}><option value="all">Все категории</option>{props.categories.map(item => <option key={item.id} value={item.id}>{item.icon} {item.name}</option>)}</select></label>
          </div>
          <div className="overview-sheet-actions"><button onClick={() => setDraft({ from: "", to: "", accountId: "all", categoryId: "all" })}>Сбросить</button><button className="primary" onClick={() => { props.onApply(draft); setSheet(null); }}>Применить</button></div>
        </> : <OverviewSettings hiddenWidgets={props.hiddenWidgets} onChange={props.onChangeWidget} onShowAll={props.onShowAllWidgets}/>} 
      </section>
    </div>}
  </>;
}

function localDate(date: Date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function periodLabel(from: string, to: string) {
  if (!from && !to) return "Всё время";
  if (from && to && from.slice(0, 7) === to.slice(0, 7) && from.endsWith("-01")) return new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" }).format(new Date(`${from}T12:00:00`));
  if (from === to) return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(new Date(`${from}T12:00:00`));
  return `${shortDate(from)} — ${shortDate(to)}`;
}

function shortDate(value: string) {
  return value ? new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(new Date(`${value}T12:00:00`)) : "…";
}
