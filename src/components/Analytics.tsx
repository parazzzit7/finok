"use client";

import { PieChart, Pie, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Category, Transaction } from "@/lib/types";
import { formatMoney, transactionScopedBaseAmount } from "@/lib/money";
import { defaultCategoryColor } from "@/lib/categoryAppearance";
import { groupTransactionsByAnalyticsCategory } from "@/lib/categoryHierarchy";

export function Analytics({ transactions, categories, accountId = "all" }: { transactions: Transaction[]; categories: Category[]; accountId?: string }) {
  const data = groupTransactionsByAnalyticsCategory(categories, transactions, "expense", transaction => transactionScopedBaseAmount(transaction, accountId))
    .filter(item => item.value > 0)
    .map(item => ({ ...item, name: `${item.category.icon} ${item.category.name}`, color: item.category.color }));

  const total = data.reduce((sum, item) => sum + item.value, 0);

  if (!data.length) return <div className="empty">Добавьте расходы, чтобы увидеть диаграмму.</div>;

  return (
    <div className="analytics">
      <div className="chart">
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={92} paddingAngle={3}>
              {data.map((item, i) => <Cell key={i} fill={item.color ?? defaultCategoryColor("expense",i)} />)}
            </Pie>
            <Tooltip formatter={(value) => formatMoney(Number(value))} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="legend">
        {data.map((item, i) => (
          <div className="legend-row" key={item.category.id}>
            <span className="dot" style={{ background: item.color ?? defaultCategoryColor("expense",i) }} />
            <span>{item.name}{item.breakdown.some(part=>part.category.id!==item.category.id)&&<small className="analytics-breakdown">{item.breakdown.map(part=>`${part.category.id===item.category.id?"Без подкатегории":`${part.category.icon} ${part.category.name}`}: ${formatMoney(part.value)}`).join(" · ")}</small>}</span>
            <strong>{Math.round(item.value / total * 100)}% · {formatMoney(item.value)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
