"use client";

import { FormEvent, useId, useRef, useState } from "react";
import { Account, FinancialProductType, InterestCapitalization, InterestFrequency } from "@/lib/types";
import { useUnsavedForm } from "@/hooks/useUnsavedForm";
import { BottomSheet } from "@/components/BottomSheet";
import {FinokDateField} from "@/components/FinokDateWheelPicker";
import {todayDateOnly} from "@/lib/dateOnly";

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
  const [startDate, setStartDate] = useState(todayDateOnly());
  const [endDate, setEndDate] = useState("");
  const [comment, setComment] = useState("");
  const formId=useId();
  const disclosureRef=useRef<HTMLDetailsElement>(null);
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
    <BottomSheet open title={type==="loan"?"Кредит":"Вклад"} description="Основные условия можно заполнить за минуту" onClose={requestClose} className="product-sheet" footer={<button className="primary product-sheet-submit" type="submit" form={formId}>Создать</button>}>
      <form id={formId} className="product-sheet-form" onSubmit={submit}>
        <div className="segmented two">
          {(["deposit", "loan"] as const).map(value => (
            <button
              type="button"
              className={type === value ? "active" : ""}
              aria-pressed={type===value}
              onClick={() => setType(value)}
              key={value}
            >
              {value==="loan"?"Кредит":"Вклад"}
            </button>
          ))}
        </div>

        <label>Название
          <input
            autoFocus
            required
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={type === "deposit" ? "Вклад в банке" : "Потребительский кредит"}
          />
        </label>

        <div className="form-grid">
          <label>Сумма
            <input inputMode="decimal" required value={principal} onChange={e => setPrincipal(e.target.value)} placeholder="0,00" />
          </label>
          <label>Валюта
            <select value={currency} onChange={e => { const next=e.target.value;setCurrency(next);setAccountId(accounts.find(account=>account.currency===next)?.id??""); }}>
              {CURRENCIES.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>

        <label>{type === "loan" ? "Счёт получения и оплаты" : "Счёт списания"}
          <select required value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">Выберите счёт в {currency}</option>{matchingAccounts.map(account=><option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}</select>
        </label>

        <div className="form-grid">
          <label>Ставка, % <span className="field-hint">Если неизвестна — укажите 0</span>
            <input inputMode="decimal" required value={annualRate} onChange={e => setAnnualRate(e.target.value)} placeholder="Например, 12,5" />
          </label>
          <label>Дата начала
            <FinokDateField value={startDate} onChange={setStartDate} label="Дата начала" />
          </label>
        </div>

        <details ref={disclosureRef} className="form-disclosure" onToggle={event=>{if(event.currentTarget.open)requestAnimationFrame(()=>disclosureRef.current?.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}))}}>
          <summary>Дополнительные параметры <span>{type === "deposit" ? "Начисление, капитализация и срок" : "Начисление, срок и комментарий"}</span></summary>
          <div className="disclosure-fields">{type === "deposit" && <label>Капитализация процентов
          <select value={capitalization} onChange={e => setCapitalization(e.target.value as InterestCapitalization)}>
            <option value="capitalized">С капитализацией</option>
            <option value="simple">Без капитализации</option>
          </select>
        </label>}
          <label>Начисление процентов
            <select value={interestFrequency} onChange={e => setInterestFrequency(e.target.value as InterestFrequency)}>
              {FREQUENCIES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label>Дата окончания
            <FinokDateField value={endDate} onChange={setEndDate} label="Дата окончания" />
          </label>
          <label>Комментарий
          <input value={comment} onChange={e => setComment(e.target.value)} placeholder="Необязательно" />
        </label></div></details>

      </form>
    </BottomSheet>
  );
}
