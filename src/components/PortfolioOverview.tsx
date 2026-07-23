"use client";

import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { InvestmentAsset, PortfolioAssetType } from "@/lib/types";
import { formatMoney } from "@/lib/money";
import { portfolioAssetTypeLabel } from "@/components/PortfolioPurchaseForm";

const COLORS = ["#6d5dfc", "#00a884", "#f5a623", "#e85d75", "#3f8cff"];

export function PortfolioOverview({ portfolio }: { portfolio: InvestmentAsset[] }) {
  const sold = portfolio.filter(asset => asset.status === "sold");
  const invested = portfolio.reduce((sum, asset) => sum + purchaseValue(asset), 0);
  const profit = sold.reduce((sum, asset) => sum + saleValue(asset) - purchaseValue(asset), 0);
  const roi = sold.reduce((sum, asset) => sum + purchaseValue(asset), 0);
  const roiPercent = roi ? profit / roi * 100 : 0;
  const roiData = sold.map(asset => ({ name: asset.name, roi: purchaseValue(asset) ? (saleValue(asset) - purchaseValue(asset)) / purchaseValue(asset) * 100 : 0 }));
  const allocationData = (["stock", "bond", "crypto", "currency", "metal"] as PortfolioAssetType[])
    .map(type => ({ name: portfolioAssetTypeLabel(type), value: portfolio.filter(asset => asset.status === "open" && asset.assetType === type).reduce((sum, asset) => sum + purchaseValue(asset), 0) }))
    .filter(item => item.value > 0);

  return <>
    <div className="summary-grid">
      <article className="summary primary-card"><span>Инвестировано</span><strong>{formatMoney(invested)}</strong></article>
      <article className="summary"><span>Результат закрытых сделок</span><strong className={profit >= 0 ? "income" : "expense"}>{formatMoney(profit)}</strong></article>
      <article className="summary"><span>Рентабельность инвестиций</span><strong className={roiPercent >= 0 ? "income" : "expense"}>{formatPercent(roiPercent)}</strong></article>
    </div>
    <div className="section-grid portfolio-overview-grid">
      <section className="panel"><div className="panel-title"><div><h2>Рентабельность инвестиций</h2><small>ROI каждой завершённой сделки с учётом комиссий</small></div></div>
        {roiData.length ? <div className="portfolio-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={roiData}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tickFormatter={value => `${value}%`} /><Tooltip formatter={value => [formatPercent(Number(value)), "ROI"]} /><Bar dataKey="roi" radius={[7, 7, 0, 0]}>{roiData.map((item, index) => <Cell key={index} fill={item.roi >= 0 ? "#00a884" : "#e85d75"} />)}</Bar></BarChart></ResponsiveContainer></div> : <div className="empty">График появится после продажи актива.</div>}
      </section>
      <section className="panel"><div className="panel-title"><div><h2>Структура портфеля</h2><small>Доля открытых активов по стоимости покупки</small></div></div>
        {allocationData.length ? <><div className="portfolio-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={allocationData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90}>{allocationData.map((_, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip formatter={value => formatMoney(Number(value))} /></PieChart></ResponsiveContainer></div><div className="portfolio-chart-legend">{allocationData.map((item, index) => <span key={item.name}><i style={{ background: COLORS[index % COLORS.length] }} />{item.name} · {formatMoney(item.value)}</span>)}</div></> : <div className="empty">Добавьте активы, чтобы увидеть структуру.</div>}
      </section>
    </div>
  </>;
}

function purchaseValue(asset: InvestmentAsset) {
  return asset.purchaseBaseAmount ?? asset.purchaseAmount * (asset.purchaseExchangeRate ?? 1) + asset.purchaseCommission * (asset.purchaseCommissionExchangeRate ?? 1);
}

function saleValue(asset: InvestmentAsset) {
  return asset.saleBaseAmount ?? (asset.saleAmount ?? 0) * (asset.saleExchangeRate ?? 1) - (asset.saleCommission ?? 0) * (asset.saleCommissionExchangeRate ?? 1);
}

function formatPercent(value: number) {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value)}%`;
}
