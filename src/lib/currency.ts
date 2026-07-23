import { ExchangeRate } from "./types";

export const SUPPORTED_CURRENCIES = ["RUB", "USD", "EUR", "KZT", "CNY"];

export function rateToRub(currency: string, date: string, rates: ExchangeRate[]) {
  if (currency === "RUB") return 1;
  return rates
    .filter(rate => rate.currency === currency && rate.date <= date && rate.rateToRub > 0)
    .sort((a, b) => b.date.localeCompare(a.date))[0]?.rateToRub;
}

export function convertCurrency(amount: number, sourceCurrency: string, targetCurrency: string, date: string, rates: ExchangeRate[]) {
  if (sourceCurrency === targetCurrency) return amount;
  const sourceRate = rateToRub(sourceCurrency, date, rates);
  const targetRate = rateToRub(targetCurrency, date, rates);
  if (sourceRate === undefined || targetRate === undefined) return undefined;
  return amount * sourceRate / targetRate;
}

export function missingRates(currencies: string[], baseCurrency: string, date: string, rates: ExchangeRate[]) {
  return Array.from(new Set([...currencies, baseCurrency])).filter(currency => rateToRub(currency, date, rates) === undefined);
}
