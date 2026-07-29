"use client";

import { FormEvent, useState } from "react";
import { Account, FinancialProductType, InterestCapitalization, InterestFrequency } from "@/lib/types";
import { useUnsavedForm } from "@/hooks/useUnsavedForm";

const CURRENCIES = ["RUB", "USD", "EUR", "KZT", "CNY"];

const FREQUENCIES: Array<{ value: InterestFrequency; label: string }> = [
  { value: "daily", label: "Ежедневно" },
  { value: "monthly", label: "Ежемесячно" },
  { value: "yearly", label: "Ежегодно" }
];

export const productTypeLabel = (type: FinancialProductType) =>
  type === "loan" ? "Кредит" : "Вклад";

export const interestFrequencyLabel = (frequency: InterestFrequency) =>
  FREQUENCIES.find(item => item.value === frequency)?.label ?? "Ежемесячно";

type Props = {
  initialType?: FinancialProductType;
  accounts: Account[];
  onSubmit: (product: {
    type: FinancialProductType;
    name: string;
    principal: number;
    currency: string;
    annualRate: number;
    interestFrequency: InterestFrequency;
    capitalization: InterestCapitalization;
    startDate: string;
    endDate?: string;
    comment?: string;
    accountId: string;
  }) => void;
  onClose: () => void;
};

export function ProductForm({ initialType = "deposit", accounts, onSubmit, onClose }: Props) {
  const [type, setType] = useState<FinancialProductType>(initialType);
  const [name, setName] = useState("");
  const [principal, setPrincipal] = useState("");
  const [currency, setCurrency] = useState("RUB");
  const matchingAccounts = accounts.filter(account => account.currency === currency);
  const [accountId, setAccountId] = useState(accounts.find(account => account.currency === "RUB")?.id ?? accounts[0]?.id ?? "");
  const [annualRate, setAnnualRate] = useState("");
  const [interestFrequency, setInterestFrequency] = useState<InterestFrequency>("monthly");
  const [capitalization, setCapitalization] = useState<InterestCapitalization>("capitalized");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState("");
  const [comment, setComment] = useState("");
  const requestClose=useUnsavedForm(Boolean(name||principal||annualRate||endDate||comment||type!==initialType||currency!=="RUB"),onClose);

  function submit(e: FormEvent) {
    e.preventDefault();
    const amount = Number(principal.replace(",", "."));
    const rate = Number(annualRate.replace(",", "."));
    const trimmedName = name.trim();

    if (!trimmedName || !amount || amount <= 0 || Number.isNaN(rate) || rate < 0 || !startDate || !accountId || !matchingAccounts.some(account => account.id === accountId)) return;
    if (endDate && endDate < startDate) return;

    onSubmit({
      type,
      name: trimmedName,
      principal: amount,
      currency,
      annualRate: rate,
      interestFrequency,
      capitalization,
      startDate,
      endDate: endDate || undefined,
      comment: comment.trim() || undefined
      ,accountId
    });
    onClose();
  }

  return (
    <div className="modal-backdrop" onMouseDown={requestClose}>
      <form className="modal" onSubmit={submit} onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Новый продукт</h2>
          <button type="button" className="icon-button" aria-label="Закрыть форму" onClick={requestClose}>×</button>
        </div>

        <div className="segmented two">
          {(["deposit", "loan"] as const).map(value => (
            <button
              type="button"
              className={type === value ? "active" : ""}
              onClick={() => setType(value)}
              key={value}
            >
              {productTypeLabel(value)}
            </button>
          ))}
        </div>

        <label>Название
          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={type === "deposit" ? "Вклад в банке" : "Потребительский кредит"}
          />
        </label>

        <div className="form-grid">
          <label>Сумма
            <input inputMode="decimal" value={principal} onChange={e => setPrincipal(e.target.value)} placeholder="0,00" />
          </label>
          <label>Валюта
            <select value={currency} onChange={e => { const next=e.target.value;setCurrency(next);setAccountId(accounts.find(account=>account.currency===next)?.id??""); }}>
              {CURRENCIES.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>

        <label>{type === "loan" ? "Счёт получения кредита и оплаты" : "Счёт списания для вклада"}
          <select value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">Выберите счёт в {currency}</option>{matchingAccounts.map(account=><option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}</select>
        </label>

        <label>Капитализация процентов
          <select value={capitalization} onChange={e => setCapitalization(e.target.value as InterestCapitalization)}>
            <option value="capitalized">С капитализацией</option>
            <option value="simple">Без капитализации</option>
          </select>
        </label>

        <div className="form-grid">
          <label>Ставка годовых, %
            <input inputMode="decimal" value={annualRate} onChange={e => setAnnualRate(e.target.value)} placeholder="12,5" />
          </label>
          <label>Начисление
            <select value={interestFrequency} onChange={e => setInterestFrequency(e.target.value as InterestFrequency)}>
              {FREQUENCIES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        </div>

        <div className="form-grid">
          <label>Дата старта
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
          </label>
          <label>Дата окончания
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
          </label>
        </div>

        <label>Комментарий
          <input value={comment} onChange={e => setComment(e.target.value)} placeholder="Необязательно" />
        </label>

        <button className="primary" type="submit">Создать</button>
      </form>
    </div>
  );
}
