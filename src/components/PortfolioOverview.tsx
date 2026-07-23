"use client";

import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { InvestmentAsset, PortfolioAssetType } from "@/lib/types";
import { formatMoney } from "@/lib/money";
import { portfolioAssetTypeLabel } from "@/components/PortfolioPurchaseForm";

const COLORS = ["#6d5dfc", "#00a884", "#f5a623", "#e85d75", "#3f8cff"];

export function PortfolioOverview({ portfolio }: { portfolio: InvestmentAsset[] }) {
  const invested = portfolio.reduce((sum, asset) => sum + purchaseValue(asset), 0);
  const realized = portfolio.reduce((sum, asset) => sum + realizedProfit(asset), 0);
  const unrealized = portfolio.reduce((sum, asset) => sum + currentValue(asset) - remainingCost(asset), 0);
  const currentPortfolioValue = portfolio.reduce((sum, asset) => sum + currentValue(asset), 0);
  const profit = realized + unrealized;
  const roiPercent = invested ? profit / invested * 100 : 0;
  const roiData = portfolio.filter(asset => (asset.sales?.length ?? 0) > 0).map(asset => ({ name: asset.name, roi: soldCost(asset) ? realizedProfit(asset) / soldCost(asset) * 100 : 0 }));
  const allocationData = (["stock", "bond", "crypto", "currency", "metal"] as PortfolioAssetType[])
    .map(type => ({ name: portfolioAssetTypeLabel(type), value: portfolio.filter(asset => asset.status === "open" && asset.assetType === type).reduce((sum, asset) => sum + currentValue(asset), 0) }))
    .filter(item => item.value > 0);
  const commissionsByMonth = Array.from(new Set(portfolio.flatMap(asset => [asset.purchaseDate.slice(0, 7), ...(asset.sales ?? []).map(sale => sale.date.slice(0, 7))]))).sort().map(month => {
    const purchase = portfolio.filter(asset => asset.purchaseDate.startsWith(month)).reduce((sum, asset) => sum + asset.purchaseCommission * (asset.purchaseCommissionExchangeRate ?? 1), 0);
    const sale = portfolio.flatMap(asset => asset.sales ?? []).filter(item => item.date.startsWith(month)).reduce((sum, item) => sum + item.commission * item.commissionExchangeRate, 0);
    const volume = portfolio.filter(asset => asset.purchaseDate.startsWith(month)).reduce((sum, asset) => sum + asset.purchaseAmount * (asset.purchaseExchangeRate ?? 1), 0) + portfolio.flatMap(asset => asset.sales ?? []).filter(item => item.date.startsWith(month)).reduce((sum, item) => sum + item.amount * item.exchangeRate, 0);
    return { month, commission: purchase + sale, rate: volume ? (purchase + sale) / volume * 100 : 0 };
  });
  const totalCommission = commissionsByMonth.reduce((sum, item) => sum + item.commission, 0);
  const totalTradeVolume = portfolio.reduce((sum, asset) => sum + asset.purchaseAmount * (asset.purchaseExchangeRate ?? 1) + (asset.saleAmount ?? 0) * (asset.saleExchangeRate ?? 1), 0);
  const commissionByType = (["stock", "bond", "crypto", "currency", "metal"] as PortfolioAssetType[]).map(type => ({ name: portfolioAssetTypeLabel(type), value: portfolio.filter(asset => asset.assetType === type).reduce((sum, asset) => sum + asset.purchaseCommission * (asset.purchaseCommissionExchangeRate ?? 1) + (asset.saleCommission ?? 0) * (asset.saleCommissionExchangeRate ?? 1), 0) })).filter(item => item.value > 0);
  let cumulativeContributions=0,cumulativeRealized=0;
  const contributionData=portfolio.flatMap(asset=>[{date:asset.purchaseDate,kind:"buy",amount:purchaseValue(asset),result:0},...(asset.sales??[]).map(sale=>({date:sale.date,kind:"sell",amount:0,result:sale.baseAmount-(asset.quantity?soldCost(asset)*(sale.quantity??0)/Math.max(1,(asset.sales??[]).reduce((s,x)=>s+(x.quantity??0),0)):soldCost(asset))}))]).sort((a,b)=>a.date.localeCompare(b.date)).map(event=>{cumulativeContributions+=event.amount;cumulativeRealized+=event.result;return{date:event.date,contributions:cumulativeContributions,value:cumulativeContributions+cumulativeRealized}});if(contributionData.length)contributionData.push({date:"Сейчас",contributions:invested,value:portfolio.reduce((sum,asset)=>sum+saleValue(asset)+currentValue(asset),0)});

  return <>
    <section className="portfolio-kpi-card"><span>Портфель</span><strong>{formatMoney(currentPortfolioValue)}</strong><div><small>Реализовано</small><b className={realized>=0?"income":"expense"}>{formatMoney(realized)}</b><small>Не реализовано</small><b className={unrealized>=0?"income":"expense"}>{formatMoney(unrealized)} · {formatPercent(roiPercent)}</b></div></section>
    <div className="section-grid portfolio-overview-grid">
      <section className="panel"><div className="panel-title"><div><h2>Рентабельность инвестиций</h2><small>ROI каждой завершённой сделки с учётом комиссий</small></div></div>
        {roiData.length ? <div className="portfolio-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={roiData}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tickFormatter={value => `${value}%`} /><Tooltip formatter={value => [formatPercent(Number(value)), "ROI"]} /><Bar dataKey="roi" radius={[7, 7, 0, 0]}>{roiData.map((item, index) => <Cell key={index} fill={item.roi >= 0 ? "#00a884" : "#e85d75"} />)}</Bar></BarChart></ResponsiveContainer></div> : <div className="empty">График появится после продажи актива.</div>}
      </section>
      <section className="panel"><div className="panel-title"><div><h2>Структура портфеля</h2><small>Доля открытых активов по стоимости покупки</small></div></div>
        {allocationData.length ? allocationData.length<=2?<div className="allocation-bars">{allocationData.map((item,index)=>{const percent=currentPortfolioValue?item.value/currentPortfolioValue*100:0;return <div key={item.name}><span><b>{item.name}</b><strong>{formatPercent(percent)}</strong></span><i><em style={{width:`${percent}%`,background:COLORS[index%COLORS.length]}}/></i><small>{formatMoney(item.value)}</small></div>})}</div>:<><div className="portfolio-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={allocationData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90}>{allocationData.map((_, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip formatter={value => formatMoney(Number(value))} /></PieChart></ResponsiveContainer></div><div className="portfolio-chart-legend">{allocationData.map((item, index) => <span key={item.name}><i style={{ background: COLORS[index % COLORS.length] }} />{item.name} · {formatMoney(item.value)}</span>)}</div></> : <div className="empty">Добавьте активы, чтобы увидеть структуру.</div>}
      </section>
      <section className="panel insight-wide"><div className="panel-title"><div><h2>Пополнения против результата</h2><small>История внесённого капитала и стоимости портфеля</small></div></div>{contributionData.length?<div className="portfolio-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={contributionData}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="date"/><YAxis tickFormatter={value=>new Intl.NumberFormat("ru-RU",{notation:"compact"}).format(value)}/><Tooltip formatter={value=>formatMoney(Number(value))}/><Legend/><Line dataKey="contributions" name="Внесено" stroke="#a9a1ff" strokeWidth={3}/><Line dataKey="value" name="Стоимость портфеля" stroke="#00a884" strokeWidth={3}/></LineChart></ResponsiveContainer></div>:<div className="empty">Добавьте активы для сравнения.</div>}</section>
      <section className="panel insight-wide"><div className="panel-title"><div><h2>Комиссии по инвестициям</h2><small>Комиссии покупки и продажи в RUB и их доля от оборота</small></div></div>
        {commissionsByMonth.length ? <>{totalTradeVolume>0&&totalCommission>totalTradeVolume&&<div className="financial-warning"><b>⚠ Комиссии превышают оборот</b><span>Проверьте операции и валютные курсы.</span></div>}<div className="commission-summary"><span><small>Всего комиссий</small><b>{formatMoney(totalCommission)}</b></span><span><small>От оборота</small><b>{formatPercent(totalTradeVolume ? totalCommission / totalTradeVolume * 100 : 0)}</b></span><span><small>От результата сделок</small><b>{profit > 0 ? formatPercent(totalCommission / profit * 100) : "—"}</b></span></div><div className="portfolio-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={commissionsByMonth}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" tick={{ fontSize: 11 }} /><YAxis tickFormatter={value => new Intl.NumberFormat("ru-RU", { notation: "compact" }).format(value)} /><Tooltip formatter={value => formatMoney(Number(value))} /><Bar dataKey="commission" name="Комиссии" fill="#e85d75" radius={[7, 7, 0, 0]} /></BarChart></ResponsiveContainer></div><div className="portfolio-chart-legend">{commissionByType.map((item,index)=><span key={item.name}><i style={{background:COLORS[index%COLORS.length]}}/>{item.name} · {formatMoney(item.value)}</span>)}</div></> : <div className="empty">Комиссии появятся после добавления сделки.</div>}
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

function soldFraction(asset: InvestmentAsset) {
  if (asset.quantity === undefined) return asset.status === "sold" || (asset.sales?.length ?? 0) > 0 ? 1 : 0;
  return Math.min(1, (asset.sales ?? []).reduce((sum, sale) => sum + (sale.quantity ?? 0), 0) / asset.quantity);
}

function soldCost(asset: InvestmentAsset) { return purchaseValue(asset) * soldFraction(asset); }
function remainingCost(asset: InvestmentAsset) { return purchaseValue(asset) - soldCost(asset); }
function realizedProfit(asset: InvestmentAsset) { return saleValue(asset) - soldCost(asset); }
function currentValue(asset: InvestmentAsset) {
  const fraction = 1 - soldFraction(asset);
  if (fraction <= 0) return 0;
  if (asset.currentPrice === undefined) return remainingCost(asset);
  const units = asset.quantity === undefined ? 1 : asset.quantity * fraction;
  return asset.currentPrice * units * (asset.currentPriceExchangeRate ?? 1);
}

function formatPercent(value: number) {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value)}%`;
}
