"use client";

import { FormEvent, useState } from "react";
import { Account, InvestmentAsset } from "@/lib/types";
import { convertViaRub, formatMoney } from "@/lib/money";

const CURRENCIES = ["RUB", "USD", "EUR", "KZT", "CNY"];

type Props = {
  asset: InvestmentAsset;
  accounts: Account[];
  onSubmit: (sale: {
    saleAmount: number;
    saleCommission: number;
    saleCurrency: string;
    saleCommissionCurrency: string;
    saleExchangeRate: number;
    saleCommissionExchangeRate: number;
    saleAccountExchangeRate: number;
    saleAccountAmount: number;
    saleBaseAmount: number;
    saleAccountId: string;
    saleDate: string;
    saleComment?: string;
    saleQuantity?: number;
  }) => void;
  onClose: () => void;
};

export function PortfolioSaleForm({ asset, accounts, onSubmit, onClose }: Props) {
  const [saleAmount, setSaleAmount] = useState("");
  const soldQuantity = (asset.sales ?? []).reduce((sum, sale) => sum + (sale.quantity ?? 0), 0);
  const remainingQuantity = asset.quantity !== undefined ? Math.max(0, asset.quantity - soldQuantity) : undefined;
  const [saleQuantity, setSaleQuantity] = useState(remainingQuantity !== undefined ? String(remainingQuantity) : "");
  const [saleCommission, setSaleCommission] = useState("");
  const [saleCurrency, setSaleCurrency] = useState(asset.currency);
  const [commissionCurrency, setCommissionCurrency] = useState(asset.currency);
  const [saleRate, setSaleRate] = useState(asset.currency === "RUB" ? "1" : "");
  const [commissionRate, setCommissionRate] = useState(asset.currency === "RUB" ? "1" : "");
  const [saleAccountId, setSaleAccountId] = useState(accounts[0]?.id ?? "");
  const [accountRate, setAccountRate] = useState(accounts[0]?.currency === "RUB" ? "1" : "");
  const [saleDate, setSaleDate] = useState(new Date().toISOString().slice(0, 10));
  const [saleComment, setSaleComment] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const amount = Number(saleAmount.replace(",", "."));
    const commission = Number((saleCommission || "0").replace(",", "."));
    const quantity = Number(saleQuantity.replace(",", "."));
    const numericSaleRate = saleCurrency === "RUB" ? 1 : Number(saleRate.replace(",", "."));
    const numericCommissionRate = commissionCurrency === "RUB" ? 1 : Number(commissionRate.replace(",", "."));
    const account = accounts.find(item => item.id === saleAccountId);
    const numericAccountRate = account?.currency === "RUB" ? 1 : account?.currency === saleCurrency ? numericSaleRate : Number(accountRate.replace(",", "."));

    if (!amount || amount <= 0 || Number.isNaN(commission) || commission < 0 || !saleAccountId || saleDate < asset.purchaseDate || !numericSaleRate || !numericCommissionRate || !numericAccountRate || (remainingQuantity !== undefined && (!quantity || quantity <= 0 || quantity > remainingQuantity))) return;
    const saleAccountAmount = convertViaRub(amount, numericSaleRate, numericAccountRate)
      - convertViaRub(commission, numericCommissionRate, numericAccountRate);

    onSubmit({
      saleAmount: amount,
      saleCommission: commission,
      saleCurrency,
      saleCommissionCurrency: commissionCurrency,
      saleExchangeRate: numericSaleRate,
      saleCommissionExchangeRate: numericCommissionRate,
      saleAccountExchangeRate: numericAccountRate,
      saleAccountAmount,
      saleBaseAmount: amount * numericSaleRate - commission * numericCommissionRate,
      saleAccountId,
      saleDate,
      saleComment: saleComment.trim() || undefined
      ,saleQuantity: remainingQuantity !== undefined ? quantity : undefined
    });
    onClose();
  }

  const account = accounts.find(item => item.id === saleAccountId);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form className="modal" onSubmit={submit} onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Продать актив</h2>
          <button type="button" className="icon-button" aria-label="Закрыть форму" onClick={onClose}>×</button>
        </div>

        <div className="sale-context">
          <strong>{asset.name}</strong>
          <small>Покупка: {formatMoney(asset.purchaseAmount, asset.currency)}</small>
          {remainingQuantity !== undefined && <small>Осталось: {remainingQuantity.toLocaleString("ru-RU")}</small>}
        </div>

        {remainingQuantity !== undefined && <label>Количество к продаже
          <input inputMode="decimal" value={saleQuantity} onChange={e => setSaleQuantity(e.target.value)} placeholder={`Не больше ${remainingQuantity}`} />
        </label>}

        <div className="form-grid">
          <label>Стоимость продажи ({saleCurrency})
            <input autoFocus inputMode="decimal" value={saleAmount} onChange={e => setSaleAmount(e.target.value)} placeholder="0,00" />
          </label>
          <label>Комиссия продажи ({commissionCurrency})
            <input inputMode="decimal" value={saleCommission} onChange={e => setSaleCommission(e.target.value)} placeholder="0,00" />
          </label>
        </div>

        <div className="form-grid">
          <label>Валюта продажи
            <select value={saleCurrency} onChange={e => { setSaleCurrency(e.target.value); setSaleRate(e.target.value === "RUB" ? "1" : ""); }}>
              {CURRENCIES.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label>Валюта комиссии
            <select value={commissionCurrency} onChange={e => { setCommissionCurrency(e.target.value); setCommissionRate(e.target.value === "RUB" ? "1" : ""); }}>
              {CURRENCIES.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          {saleCurrency !== "RUB" && <label>1 {saleCurrency} в RUB
            <input inputMode="decimal" value={saleRate} onChange={e => setSaleRate(e.target.value)} />
          </label>}
          {commissionCurrency !== "RUB" && <label>1 {commissionCurrency} в RUB
            <input inputMode="decimal" value={commissionRate} onChange={e => setCommissionRate(e.target.value)} />
          </label>}
        </div>

        <div className="form-grid">
          <label>Зачислить на счёт
            <select value={saleAccountId} onChange={e => { const next = accounts.find(item => item.id === e.target.value); setSaleAccountId(e.target.value); setAccountRate(next?.currency === "RUB" ? "1" : ""); }}>
              {accounts.map(account => <option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}
            </select>
          </label>
          <label>Дата продажи
            <input type="date" value={saleDate} onChange={e => setSaleDate(e.target.value)} />
          </label>
        </div>

        {account?.currency !== "RUB" && account?.currency !== saleCurrency && <label>1 {account?.currency} в RUB
          <input inputMode="decimal" value={accountRate} onChange={e => setAccountRate(e.target.value)} />
        </label>}

        <label>Комментарий
          <input value={saleComment} onChange={e => setSaleComment(e.target.value)} placeholder="Необязательно" />
        </label>

        <div className="modal-save-dock"><button className="primary" type="submit">Сохранить продажу</button></div>
      </form>
    </div>
  );
}
