"use client";

import { PieChart, Pie, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Category, Transaction } from "@/lib/types";
import { formatMoney, transactionScopedBaseAmount } from "@/lib/money";
import { defaultCategoryColor } from "@/lib/categoryAppearance";

export function Analytics({ transactions, categories, accountId = "all" }: { transactions: Transaction[]; categories: Category[]; accountId?: string }) {
  const data = categories
    .filter(c => c.type === "expense")
    .map(c => ({
      name: `${c.icon} ${c.name}`,
      color: c.color,
      value: transactions
        .filter(t => t.type === "expense" && t.categoryId === c.id)
        .reduce((sum, t) => sum + transactionScopedBaseAmount(t, accountId), 0)
    }))
    .filter(x => x.value > 0)
    .sort((a, b) => b.value - a.value);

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
          <div className="legend-row" key={item.name}>
            <span className="dot" style={{ background: item.color ?? defaultCategoryColor("expense",i) }} />
            <span>{item.name}</span>
            <strong>{Math.round(item.value / total * 100)}% · {formatMoney(item.value)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
