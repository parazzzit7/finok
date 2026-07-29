"use client";

import { FormEvent, useState } from "react";
import { Account, ExchangeId, InvestmentAsset, PortfolioAssetType, QuoteProviderPreference } from "@/lib/types";
import { convertViaRub, formatMoney } from "@/lib/money";
import { EXCHANGES } from "@/lib/quotes";
import { nameSuggestions } from "@/lib/suggestions";
import { useUnsavedForm } from "@/hooks/useUnsavedForm";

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
  portfolio:InvestmentAsset[];
  onSubmit: (asset: {
    assetType: PortfolioAssetType;
    name: string;
    purchaseAmount: number;
    purchaseCommission: number;
    purchaseCommissionCurrency: string;
    purchaseExchangeRate: number;
    purchaseCommissionExchangeRate: number;
    purchaseAccountExchangeRate: number;
    purchaseAccountAmount: number;
    purchaseBaseAmount: number;
    purchaseAccountId: string;
    quantity?: number;
    currency: string;
    purchaseDate: string;
    comment?: string;
    exchangeId?: ExchangeId;
    ticker?: string;
    isin?: string;
    figi?: string;
    quoteProvider?: QuoteProviderPreference;
  }) => void;
  onClose: () => void;
};

export function PortfolioPurchaseForm({ accounts,portfolio, onSubmit, onClose }: Props) {
  const [assetType, setAssetType] = useState<PortfolioAssetType>("stock");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [quantity, setQuantity] = useState("");
  const [commission, setCommission] = useState("");
  const [purchaseAccountId, setPurchaseAccountId] = useState(accounts[0]?.id ?? "");
  const [currency, setCurrency] = useState("RUB");
  const [commissionCurrency, setCommissionCurrency] = useState("RUB");
  const [purchaseRate, setPurchaseRate] = useState("1");
  const [commissionRate, setCommissionRate] = useState("1");
  const [accountRate, setAccountRate] = useState(accounts[0]?.currency === "RUB" ? "1" : "");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [comment, setComment] = useState("");
  const [exchangeId,setExchangeId]=useState<ExchangeId|"">("");
  const [ticker,setTicker]=useState("");
  const [isin,setIsin]=useState("");
  const [figi,setFigi]=useState("");
  const [quoteProvider,setQuoteProvider]=useState<QuoteProviderPreference>("auto");
  const requestClose=useUnsavedForm(Boolean(name||amount||quantity||commission||comment||exchangeId||ticker||isin||figi||assetType!=="stock"||currency!=="RUB"),onClose);
  const suggestions=nameSuggestions(portfolio.filter(item=>item.assetType===assetType).map(item=>item.name),name);

  function submit(e: FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount.replace(",", "."));
    const numericCommission = Number((commission || "0").replace(",", "."));
    const numericQuantity = Number(quantity.replace(",", "."));
    const trimmedName = name.trim();
    const numericPurchaseRate = currency === "RUB" ? 1 : Number(purchaseRate.replace(",", "."));
    const numericCommissionRate = commissionCurrency === "RUB" ? 1 : Number(commissionRate.replace(",", "."));
    const account = accounts.find(item => item.id === purchaseAccountId);
    const numericAccountRate = account?.currency === "RUB" ? 1 : account?.currency === currency ? numericPurchaseRate : Number(accountRate.replace(",", "."));

    if (!trimmedName || !numericAmount || numericAmount <= 0 || Number.isNaN(numericCommission) || numericCommission < 0 || !purchaseAccountId || !numericPurchaseRate || !numericCommissionRate || !numericAccountRate) return;
    const purchaseAccountAmount = convertViaRub(numericAmount, numericPurchaseRate, numericAccountRate)
      + convertViaRub(numericCommission, numericCommissionRate, numericAccountRate);

    onSubmit({
      assetType,
      name: trimmedName,
      purchaseAmount: numericAmount,
      purchaseCommission: numericCommission,
      purchaseCommissionCurrency: commissionCurrency,
      purchaseExchangeRate: numericPurchaseRate,
      purchaseCommissionExchangeRate: numericCommissionRate,
      purchaseAccountExchangeRate: numericAccountRate,
      purchaseAccountAmount,
      purchaseBaseAmount: numericAmount * numericPurchaseRate + numericCommission * numericCommissionRate,
      purchaseAccountId,
      quantity: numericQuantity > 0 ? numericQuantity : undefined,
      currency,
      purchaseDate: date,
      comment: comment.trim() || undefined
      ,exchangeId:exchangeId||undefined,ticker:ticker.trim().toUpperCase()||undefined,isin:isin.trim().toUpperCase()||undefined,figi:figi.trim()||undefined,quoteProvider
    });
    onClose();
  }

  const account = accounts.find(item => item.id === purchaseAccountId);
  const numericAmount = Number(amount.replace(",", ".")) || 0;
  const numericCommission = Number(commission.replace(",", ".")) || 0;
  const previewPurchaseRate = currency === "RUB" ? 1 : Number(purchaseRate.replace(",", ".")) || 0;
  const previewAccountRate = account?.currency === "RUB" ? 1 : account?.currency === currency ? previewPurchaseRate : Number(accountRate.replace(",", ".")) || 0;
  const previewCommissionRate = commissionCurrency === "RUB" ? 1 : Number(commissionRate.replace(",", ".")) || 0;
  const debitPreview = previewAccountRate
    ? convertViaRub(numericAmount, previewPurchaseRate, previewAccountRate) + convertViaRub(numericCommission, previewCommissionRate, previewAccountRate)
    : 0;

  return (
    <div className="modal-backdrop" onMouseDown={requestClose}>
      <form className="modal" onSubmit={submit} onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Купить актив</h2>
          <button type="button" className="icon-button" aria-label="Закрыть форму" onClick={requestClose}>×</button>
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
          <input autoFocus list="asset-name-suggestions" value={name} onChange={e => setName(e.target.value)} placeholder="Например: AAPL, ОФЗ, BTC, USD, золото" /><datalist id="asset-name-suggestions">{suggestions.map(value=><option key={value} value={value}/>)}</datalist>
        </label>

        <details className="form-disclosure instrument-data">
          <summary>Данные инструмента <span>Биржа, тикер и идентификаторы</span></summary>
        <div className="form-grid">
          <label>Торговая площадка
            <select value={exchangeId} onChange={e=>setExchangeId(e.target.value as ExchangeId|"")}><option value="">Не выбрана</option>{EXCHANGES.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
          </label>
          <label>Тикер
            <input value={ticker} onChange={e=>setTicker(e.target.value)} placeholder="Например, SBER" autoCapitalize="characters"/>
          </label>
          <label>ISIN
            <input value={isin} onChange={e=>setIsin(e.target.value)} placeholder="Необязательно" autoCapitalize="characters"/>
          </label>
          <label>FIGI
            <input value={figi} onChange={e=>setFigi(e.target.value)} placeholder="Необязательно"/>
          </label>
          <label>Источник котировок
            <select value={quoteProvider} onChange={e=>setQuoteProvider(e.target.value as QuoteProviderPreference)}><option value="auto">Автоматически</option><option value="t-invest">T‑Инвестиции</option><option value="moex">MOEX ISS</option></select>
          </label>
        </div>
        </details>

        <div className="form-grid">
          <label>Сумма покупки ({currency})
            <input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0,00" />
          </label>
          <label>Комиссия ({commissionCurrency})
            <input inputMode="decimal" value={commission} onChange={e => setCommission(e.target.value)} placeholder="0,00" />
          </label>
        </div>

        <label>Количество актива
          <input inputMode="decimal" value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="Необязательно, например 10" />
        </label>

        <div className="form-grid">
          <label>Списать со счёта
            <select value={purchaseAccountId} onChange={e => {
              const next = accounts.find(item => item.id === e.target.value);
              setPurchaseAccountId(e.target.value);
              setAccountRate(next?.currency === "RUB" ? "1" : "");
            }}>
              {accounts.map(account => <option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}
            </select>
          </label>
          <label>Валюта расчёта
            <select value={currency} onChange={e => { setCurrency(e.target.value); setPurchaseRate(e.target.value === "RUB" ? "1" : ""); }}>
              {CURRENCIES.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>

        <div className="form-grid">
          <label>Валюта комиссии
            <select value={commissionCurrency} onChange={e => { setCommissionCurrency(e.target.value); setCommissionRate(e.target.value === "RUB" ? "1" : ""); }}>
              {CURRENCIES.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          {currency !== "RUB" && <label>1 {currency} в RUB
            <input inputMode="decimal" value={purchaseRate} onChange={e => setPurchaseRate(e.target.value)} placeholder="Например, 90" />
          </label>}
          {commissionCurrency !== "RUB" && <label>1 {commissionCurrency} в RUB
            <input inputMode="decimal" value={commissionRate} onChange={e => setCommissionRate(e.target.value)} placeholder="Например, 90" />
          </label>}
          {account?.currency !== "RUB" && account?.currency !== currency && <label>1 {account?.currency} в RUB
            <input inputMode="decimal" value={accountRate} onChange={e => setAccountRate(e.target.value)} placeholder="Например, 90" />
          </label>}
        </div>

        <div className="base-total">
          <span>Будет списано со счёта</span>
          <strong>{formatMoney(debitPreview, account?.currency ?? "RUB")}</strong>
        </div>

        <label>Дата покупки
          <input type="date" value={date} onChange={e => setDate(e.target.value)} />
        </label>

        <label>Комментарий
          <input value={comment} onChange={e => setComment(e.target.value)} placeholder="Необязательно" />
        </label>

        <div className="modal-save-dock"><button className="primary" type="submit">Сохранить покупку</button></div>
      </form>
    </div>
  );
}
