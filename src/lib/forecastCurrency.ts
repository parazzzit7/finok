import type { Account, ExchangeRate, Forecast } from "./types";
import { convertCurrency, rateToRub } from "./currency";

/** Forecast amounts stay in the currency chosen by the user; legacy forecasts fall back to their account currency. */
export function forecastCurrency(forecast: Forecast, account?: Pick<Account, "currency">, baseCurrency = "RUB") {
  return forecast.currency ?? account?.currency ?? baseCurrency;
}

export function forecastAmountInCurrency(forecast: Forecast, targetCurrency: string, date: string, rates: ExchangeRate[], account?: Pick<Account, "currency">, baseCurrency = "RUB") {
  return convertCurrency(forecast.amount, forecastCurrency(forecast, account, baseCurrency), targetCurrency, date, rates);
}

export function forecastCharge(forecast: Forecast, sourceAmount: number, account: Pick<Account, "currency">, date: string, rates: ExchangeRate[], baseCurrency = "RUB") {
  const currency = forecastCurrency(forecast, account, baseCurrency);
  const sourceRate = rateToRub(currency, date, rates), accountRate = rateToRub(account.currency, date, rates);
  if (sourceRate === undefined || accountRate === undefined) return { ok: false as const, error: `Не удалось получить курс ${currency}. Проверьте настройки курсов в разделе «Справочники».` };
  return { ok: true as const, currency, sourceRate, accountRate, accountAmount: sourceAmount * sourceRate / accountRate, baseAmount: sourceAmount * sourceRate };
}
