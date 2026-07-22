"use client";

import { FormEvent, useState } from "react";
import { Account, PortfolioAssetType } from "@/lib/types";

const ASSET_TYPES: Array<{ value: PortfolioAssetType; label: string; icon: string }> = [
  { value: "stock", label: "Акции", icon: "📈" },
  { value: "bond", label: "Облигации", icon: "📄" },
  { value: "crypto", label: "Криптовалюта", icon: "₿" },
  { value: "currency", label: "Иностранная валюта", icon: "💱" },
  { value: "metal", label: "Драгоценные металлы", icon: "🥇" }
];

const CURRENCIES = ["RUB", "USD", "EUR", "KZT", "CNY"];

export const portfolioAssetTypeLabel = (type: PortfolioAssetType) =>
  ASSET_TYPES.find(item => item.value === type)?.label ?? "Актив";

export const portfolioAssetIcon = (type: PortfolioAssetType) =>
  ASSET_TYPES.find(item => item.value === type)?.icon ?? "📌";

type Props = {
  accounts: Account[];
  onSubmit: (asset: {
    assetType: PortfolioAssetType;
    name: string;
    purchaseAmount: number;
    purchaseCommission: number;
    purchaseAccountId: string;
    currency: string;
    purchaseDate: string;
    comment?: string;
  }) => void;
  onClose: () => void;
};

export function PortfolioPurchaseForm({ accounts, onSubmit, onClose }: Props) {
  const [assetType, setAssetType] = useState<PortfolioAssetType>("stock");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [commission, setCommission] = useState("");
  const [purchaseAccountId, setPurchaseAccountId] = useState(accounts[0]?.id ?? "");
  const [currency, setCurrency] = useState("RUB");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [comment, setComment] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount.replace(",", "."));
    const numericCommission = Number((commission || "0").replace(",", "."));
    const trimmedName = name.trim();

    if (!trimmedName || !numericAmount || numericAmount <= 0 || Number.isNaN(numericCommission) || numericCommission < 0 || !purchaseAccountId) return;

    onSubmit({
      assetType,
      name: trimmedName,
      purchaseAmount: numericAmount,
      purchaseCommission: numericCommission,
      purchaseAccountId,
      currency,
      purchaseDate: date,
      comment: comment.trim() || undefined
    });
    onClose();
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form className="modal" onSubmit={submit} onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Купить актив</h2>
          <button type="button" className="icon-button" onClick={onClose}>×</button>
        </div>

        <div className="asset-type-grid">
          {ASSET_TYPES.map(item => (
            <button
              type="button"
              className={assetType === item.value ? "asset-type active" : "asset-type"}
              onClick={() => setAssetType(item.value)}
              key={item.value}
            >
              <span>{item.icon}</span>
              {item.label}
            </button>
          ))}
        </div>

        <label>Название
          <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Например: AAPL, ОФЗ, BTC, USD, золото" />
        </label>

        <div className="form-grid">
          <label>Сумма покупки
            <input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0,00" />
          </label>
          <label>Комиссия
            <input inputMode="decimal" value={commission} onChange={e => setCommission(e.target.value)} placeholder="0,00" />
          </label>
        </div>

        <div className="form-grid">
          <label>Списать со счёта
            <select value={purchaseAccountId} onChange={e => setPurchaseAccountId(e.target.value)}>
              {accounts.map(account => <option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}
            </select>
          </label>
          <label>Валюта расчёта
            <select value={currency} onChange={e => setCurrency(e.target.value)}>
              {CURRENCIES.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>

        <label>Дата покупки
          <input type="date" value={date} onChange={e => setDate(e.target.value)} />
        </label>

        <label>Комментарий
          <input value={comment} onChange={e => setComment(e.target.value)} placeholder="Необязательно" />
        </label>

        <button className="primary" type="submit">Сохранить покупку</button>
      </form>
    </div>
  );
}
