"use client";

import { FormEvent, useState } from "react";
import { AccountType } from "@/lib/types";
import { useUnsavedForm } from "@/hooks/useUnsavedForm";

const ACCOUNT_TYPES: Array<{ value: AccountType; label: string; icon: string }> = [
  { value: "cash", label: "Наличные", icon: "💵" },
  { value: "debit", label: "Дебетовая карта", icon: "💳" },
  { value: "credit", label: "Кредитная карта", icon: "💳" },
  { value: "savings", label: "Накопительный", icon: "💰" },
  { value: "deposit", label: "Вклад", icon: "🏦" },
  { value: "investment", label: "Инвестиции", icon: "📈" }
  ,{ value: "other", label: "Другой счёт", icon: "👛" }
];

const CURRENCIES = ["RUB", "USD", "EUR", "KZT", "CNY"];

type Props = {
  onSubmit: (account: {
    name: string;
    type: AccountType;
    currency: string;
    initialBalance: number;
    icon: string;
  }) => void;
  onClose: () => void;
};

export { ACCOUNT_TYPES };

export function AccountForm({ onSubmit, onClose }: Props) {
  const [type, setType] = useState<AccountType>("debit");
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("RUB");
  const [initialBalance, setInitialBalance] = useState("");
  const [showMoreTypes,setShowMoreTypes]=useState(false);

  const selectedType = ACCOUNT_TYPES.find(accountType => accountType.value === type) ?? ACCOUNT_TYPES[1];
  const requestClose = useUnsavedForm(Boolean(name || initialBalance || currency !== "RUB" || type !== "debit"), onClose);

  function submit(e: FormEvent) {
    e.preventDefault();
    const balance = Number(initialBalance.replace(",", "."));
    const trimmedName = name.trim();

    if (!trimmedName || Number.isNaN(balance)) return;

    onSubmit({
      name: trimmedName,
      type,
      currency,
      initialBalance: balance,
      icon: selectedType.icon
    });
    onClose();
  }

  return (
    <div className="modal-backdrop" onMouseDown={requestClose}>
      <form className="modal" onSubmit={submit} onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Новый счёт</h2>
          <button type="button" className="icon-button" aria-label="Закрыть форму" onClick={requestClose}>×</button>
        </div>

        <div className="account-type-grid primary-account-types">
          {ACCOUNT_TYPES.filter(accountType=>["debit","cash","savings"].includes(accountType.value)).map(accountType => (
            <button
              type="button"
              className={type === accountType.value ? "account-type active" : "account-type"}
              onClick={() => setType(accountType.value)}
              key={accountType.value}
            >
              <span>{accountType.icon}</span>
              {accountType.label}
            </button>
          ))}
          <button type="button" className={showMoreTypes||!["debit","cash","savings"].includes(type)?"account-type active":"account-type"} onClick={()=>setShowMoreTypes(value=>!value)}><span>•••</span>Другой тип</button>
        </div>
        {showMoreTypes&&<div className="account-type-grid secondary-account-types">{ACCOUNT_TYPES.filter(accountType=>!["debit","cash","savings"].includes(accountType.value)).map(accountType=><button type="button" className={type===accountType.value?"account-type active":"account-type"} onClick={()=>setType(accountType.value)} key={accountType.value}><span>{accountType.icon}</span>{accountType.label}</button>)}</div>}
        <small className="account-type-help">{type==="credit"?"Задолженность будет показана отдельно от доступных денег.":type==="deposit"?"Для расчёта процентов удобнее создать вклад в разделе «Деньги → Вклады».":type==="investment"?"Счёт хранит движения денег; сами активы добавляются в «Инвестициях».":"Тип определяет только группировку и объяснение баланса."}</small>

        <label>Название <span className="required-mark">Обязательно</span>
          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={selectedType.label}
          />
        </label>

        <div className="form-grid">
          <label>Валюта
            <select value={currency} onChange={e => setCurrency(e.target.value)}>
              {CURRENCIES.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>Начальный баланс <span className="field-hint">Можно изменить сверкой</span>
            <input
              inputMode="decimal"
              value={initialBalance}
              onChange={e => setInitialBalance(e.target.value)}
              placeholder="0,00"
            />
          </label>
        </div>

        <div className="modal-save-dock"><button className="primary" type="submit" disabled={!name.trim() || Number.isNaN(Number(initialBalance.replace(",", ".")))}>Создать счёт</button></div>
      </form>
    </div>
  );
}
