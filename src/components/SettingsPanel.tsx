"use client";

import { BarChart3, ChartPie, CircleDollarSign, Goal, Landmark, WalletCards } from "lucide-react";
import { DashboardWidgetId } from "@/lib/types";

const WIDGETS: Array<{ id: DashboardWidgetId; title: string; description: string; icon: typeof ChartPie }> = [
  { id: "categories", title: "Расходы по категориям", description: "Процентное содержание расходов", icon: ChartPie },
  { id: "cashflow", title: "Cash flow", description: "Доходы, расходы и чистый поток", icon: BarChart3 },
  { id: "expenseKinds", title: "Постоянные и переменные", description: "Структура типов расходов", icon: WalletCards },
  { id: "investments", title: "Доходность инвестиций", description: "Результат завершённых сделок", icon: CircleDollarSign },
  { id: "goals", title: "Финансовые цели", description: "Прогресс накопления по счетам", icon: Goal },
  { id: "budget", title: "Бюджет", description: "Лимиты и выполнение по месяцам", icon: Landmark }
];

export function SettingsPanel({ hiddenWidgets, onChange, onShowAll, showArchivedData, onShowArchivedDataChange }: { hiddenWidgets: DashboardWidgetId[]; onChange: (widget: DashboardWidgetId, visible: boolean) => void; onShowAll: () => void; showArchivedData: boolean; onShowArchivedDataChange: (visible: boolean) => void }) {
  return (
    <><section className="panel settings-panel">
      <div className="panel-title"><div><h2>Графики на вкладке «Обзор»</h2><small>Выберите аналитические блоки, которые хотите видеть</small></div><button className="small-button" onClick={onShowAll}>Показать все</button></div>
      <div className="settings-list">{WIDGETS.map(item => {
        const visible = !hiddenWidgets.includes(item.id);
        const Icon = item.icon;
        return <label className="setting-row" key={item.id}><span className="setting-icon"><Icon size={20} /></span><span><b>{item.title}</b><small>{item.description}</small></span><input type="checkbox" checked={visible} onChange={event => onChange(item.id, event.target.checked)} /><i aria-hidden="true" /></label>;
      })}</div>
    </section><section className="panel settings-panel settings-archive"><div className="panel-title"><div><h2>Архивные данные</h2><small>Управление видимостью без удаления информации</small></div></div><div className="settings-list"><label className="setting-row"><span className="setting-icon"><Landmark size={20} /></span><span><b>Учитывать архивные счета</b><small>Показывать их операции и учитывать во всех графиках</small></span><input type="checkbox" checked={showArchivedData} onChange={event => onShowArchivedDataChange(event.target.checked)} /><i aria-hidden="true" /></label></div></section></>
  );
}
