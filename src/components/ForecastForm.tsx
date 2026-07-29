"use client";

import { FormEvent, useMemo, useState } from "react";
import { Account, Category, ForecastRepeat } from "@/lib/types";
import { useUnsavedForm } from "@/hooks/useUnsavedForm";

type Props = {
  accounts: Account[];
  categories: Category[];
  onSubmit: (forecast: {
    type: "income" | "expense";
    repeat: ForecastRepeat;
    amount: number;
    accountId: string;
    categoryId?: string;
    startDate: string;
    endDate?: string;
    comment?: string;
    isSubscription?: boolean;
    subscriptionStatus?: "active";
    previousAmount?: number;
  }) => void;
  onClose: () => void;
};

const REPEATS: Array<{ value: ForecastRepeat; label: string }> = [
  { value: "once", label: "Разово" },
  { value: "weekly", label: "Каждую неделю" },
  { value: "monthly", label: "Каждый месяц" },
  { value: "yearly", label: "Каждый год" }
];

export const repeatLabel = (repeat: ForecastRepeat) =>
  REPEATS.find(item => item.value === repeat)?.label ?? "Разово";

export function ForecastForm({ accounts, categories, onSubmit, onClose }: Props) {
  const [type, setType] = useState<"income" | "expense">("expense");
  const [repeat, setRepeat] = useState<ForecastRepeat>("once");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState("");
  const [comment, setComment] = useState("");
  const [showAdvanced,setShowAdvanced]=useState(false);
  const [hasEndDate,setHasEndDate]=useState(false);
  const [previousAmount,setPreviousAmount]=useState("");
  const requestClose=useUnsavedForm(Boolean(amount||categoryId||comment||previousAmount||repeat!=="once"||type!=="expense"||hasEndDate),onClose);

  const filteredCategories = useMemo(
    () => categories.filter(category => category.type === type && !category.archived),
    [categories, type]
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount.replace(",", "."));

    if (!numericAmount || numericAmount <= 0 || !accountId || !startDate) return;
    if (endDate && endDate < startDate) return;

    onSubmit({
      type,
      repeat,
      amount: numericAmount,
      accountId,
      categoryId: categoryId || filteredCategories[0]?.id,
      startDate,
      endDate: repeat === "once" || !hasEndDate ? undefined : endDate || undefined,
      comment: comment.trim() || undefined
      ,isSubscription:type==="expense"&&(repeat==="monthly"||repeat==="yearly")
      ,subscriptionStatus:type==="expense"&&(repeat==="monthly"||repeat==="yearly")?"active":undefined
      ,previousAmount:previousAmount&&Number(previousAmount)>0?Number(previousAmount):undefined
    });
    onClose();
  }

  return (
    <div className="modal-backdrop" onMouseDown={requestClose}>
      <form className="modal forecast-bottom-sheet" onSubmit={submit} onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Новый прогноз</h2>
          <button type="button" className="icon-button" aria-label="Закрыть форму" onClick={requestClose}>×</button>
        </div>

        <div className="segmented two">
          {(["expense", "income"] as const).map(value => (
            <button
              type="button"
              className={type === value ? "active" : ""}
              onClick={() => setType(value)}
              key={value}
            >
              {value === "expense" ? "Расход" : "Доход"}
            </button>
          ))}
        </div>

        <label>Повтор
          <select value={repeat} onChange={e => setRepeat(e.target.value as ForecastRepeat)}>
            {REPEATS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>

        <label>Сумма <span className="required-mark">Обязательно</span>
          <input autoFocus inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0,00" />
        </label>

        <button className="forecast-advanced-toggle" type="button" onClick={()=>setShowAdvanced(value=>!value)}>{showAdvanced?"Скрыть дополнительные параметры":"Показать дополнительные параметры"} <span>{showAdvanced?"↑":"↓"}</span></button>

        {showAdvanced&&<div className="forecast-advanced-fields">
          <label>Счёт
            <select value={accountId} onChange={e => setAccountId(e.target.value)}>
              {accounts.map(account => <option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}
            </select>
          </label>
          <label>Категория
            <select value={categoryId} onChange={e => setCategoryId(e.target.value)}>
              <option value="">Выберите категорию</option>
              {filteredCategories.map(category => <option key={category.id} value={category.id}>{category.icon} {category.name}</option>)}
            </select>
          </label>
          <label>Дата старта
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
          </label>
          {repeat!=="once"&&<fieldset className="forecast-end-choice"><legend>Повторять до</legend><label><input type="radio" checked={!hasEndDate} onChange={()=>setHasEndDate(false)}/>Бессрочно</label><label><input type="radio" checked={hasEndDate} onChange={()=>setHasEndDate(true)}/>До даты</label>{hasEndDate&&<input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}/>}</fieldset>}

        <label>Комментарий
          <input value={comment} onChange={e => setComment(e.target.value)} placeholder="Необязательно" />
        </label>

        {type==="expense"&&(repeat==="monthly"||repeat==="yearly")&&<label>Предыдущая стоимость<input inputMode="decimal" value={previousAmount} onChange={e=>setPreviousAmount(e.target.value.replace(",","."))} placeholder="Необязательно, для расчёта роста"/></label>}
        </div>}

        <div className="forecast-save-bar"><button className="primary" type="submit" disabled={!amount || Number(amount.replace(",","."))<=0 || !accountId}>Сохранить прогноз</button></div>
      </form>
    </div>
  );
}
