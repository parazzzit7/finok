"use client";

import { FormEvent, useState } from "react";
import { Account, InvestmentAsset } from "@/lib/types";
import { formatMoney } from "@/lib/money";

type Props = {
  asset: InvestmentAsset;
  accounts: Account[];
  onSubmit: (sale: {
    saleAmount: number;
    saleCommission: number;
    saleAccountId: string;
    saleDate: string;
    saleComment?: string;
  }) => void;
  onClose: () => void;
};

export function PortfolioSaleForm({ asset, accounts, onSubmit, onClose }: Props) {
  const [saleAmount, setSaleAmount] = useState("");
  const [saleCommission, setSaleCommission] = useState("");
  const [saleAccountId, setSaleAccountId] = useState(accounts[0]?.id ?? "");
  const [saleDate, setSaleDate] = useState(new Date().toISOString().slice(0, 10));
  const [saleComment, setSaleComment] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const amount = Number(saleAmount.replace(",", "."));
    const commission = Number((saleCommission || "0").replace(",", "."));

    if (!amount || amount <= 0 || Number.isNaN(commission) || commission < 0 || !saleAccountId || saleDate < asset.purchaseDate) return;

    onSubmit({
      saleAmount: amount,
      saleCommission: commission,
      saleAccountId,
      saleDate,
      saleComment: saleComment.trim() || undefined
    });
    onClose();
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form className="modal" onSubmit={submit} onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Продать актив</h2>
          <button type="button" className="icon-button" onClick={onClose}>×</button>
        </div>

        <div className="sale-context">
          <strong>{asset.name}</strong>
          <small>Покупка: {formatMoney(asset.purchaseAmount, asset.currency)}</small>
        </div>

        <div className="form-grid">
          <label>Стоимость продажи
            <input autoFocus inputMode="decimal" value={saleAmount} onChange={e => setSaleAmount(e.target.value)} placeholder="0,00" />
          </label>
          <label>Комиссия продажи
            <input inputMode="decimal" value={saleCommission} onChange={e => setSaleCommission(e.target.value)} placeholder="0,00" />
          </label>
        </div>

        <div className="form-grid">
          <label>Зачислить на счёт
            <select value={saleAccountId} onChange={e => setSaleAccountId(e.target.value)}>
              {accounts.map(account => <option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}
            </select>
          </label>
          <label>Дата продажи
            <input type="date" value={saleDate} onChange={e => setSaleDate(e.target.value)} />
          </label>
        </div>

        <label>Комментарий
          <input value={saleComment} onChange={e => setSaleComment(e.target.value)} placeholder="Необязательно" />
        </label>

        <button className="primary" type="submit">Сохранить продажу</button>
      </form>
    </div>
  );
}
