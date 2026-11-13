import type { Account, ExchangeRate, Forecast, Transaction } from "./types";
import { forecastOccurrences } from "./forecastOccurrences";
import { forecastAmountInCurrency } from "./forecastCurrency";

export type ForecastCashFlow = {
  date: string;
  type: "income" | "expense";
  accountId: string;
  baseAmount: number;
  /** Amount in the affected account currency, for an account forecast chart. */
  accountAmount: number;
  source: "forecast" | "transaction";
  transactionId?: string;
};

type Input = {
  forecasts: Forecast[];
  transactions: Transaction[];
  accounts: Account[];
  from: string;
  to: string;
  baseCurrency: string;
  rates: ExchangeRate[];
};

/**
 * Projects exactly one future cash-flow for each economic event. Completed
 * forecast occurrences disappear from `forecastOccurrences`; their linked
 * factual transaction is then included here instead.
 */
export function forecastCashFlows({ forecasts, transactions, accounts, from, to, baseCurrency, rates }: Input): ForecastCashFlow[] {
  const planned = forecastOccurrences(forecasts, from, to, { applyOccurrenceActions: true }).flatMap(item => {
    const account = accounts.find(value => value.id === item.forecast.accountId);
    const baseAmount = forecastAmountInCurrency(item.forecast, baseCurrency, item.date, rates, account, baseCurrency);
    const accountAmount = forecastAmountInCurrency(item.forecast, account?.currency ?? baseCurrency, item.date, rates, account, baseCurrency);
    if (baseAmount === undefined || accountAmount === undefined) return [];
    return [{ date: item.date, type: item.forecast.type, accountId: item.forecast.accountId, baseAmount, accountAmount, source: "forecast" as const }];
  });

  const factual = transactions.flatMap(transaction => {
    if (transaction.recordStatus === "cancelled" || transaction.recordStatus === "archived" || transaction.date < from || transaction.date > to) return [];
    if (transaction.type !== "income" && transaction.type !== "expense") return [];
    const part = transaction.parts?.find(value => value.accountId === transaction.accountId) ?? transaction.parts?.[0];
    const baseAmount = transaction.baseAmount ?? part?.baseAmount ?? transaction.amount;
    const accountAmount = part?.amount ?? transaction.amount;
    if (!Number.isFinite(baseAmount) || !Number.isFinite(accountAmount)) return [];
    return [{ date: transaction.date, type: transaction.type, accountId: transaction.accountId, baseAmount, accountAmount, source: "transaction" as const, transactionId: transaction.id }];
  });

  return [...planned, ...factual].sort((left, right) => left.date.localeCompare(right.date) || left.source.localeCompare(right.source) || (("transactionId" in left ? left.transactionId : "") ?? "").localeCompare(("transactionId" in right ? right.transactionId : "") ?? ""));
}
