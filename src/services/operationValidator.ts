import { PendingOperation, PendingOperationFields } from "../types/operations";
import type { Account } from "../lib/types";

type PaymentValidationPart = { accountId?: string; currency?: string; amount: number; baseAmount?: number; direction?: "in" | "out"; exchangeRate?: number };

/** Validates physical payments only. Category allocations never enter this check. */
export function paymentPartsError(parts: PaymentValidationPart[], total: number, options: { accounts?: Account[]; currency?: string } = {}): string | undefined {
  if (!parts.length || !Number.isFinite(total) || total <= 0) return "Укажите положительную сумму операции и оплаты.";
  for (const part of parts) {
    if (!part.accountId || !part.currency || !Number.isFinite(part.amount) || part.amount <= 0 || (part.direction && part.direction !== "out")) return "У каждой оплаты должны быть счёт, валюта и положительная сумма.";
    if (options.currency && part.currency !== options.currency) return "Валюта оплаты не совпадает с валютой операции.";
    if (options.accounts) {
      const account = options.accounts.find(item => item.id === part.accountId);
      if (!account || account.archived) return "Выберите существующий активный счёт для каждой оплаты.";
      if (account.currency !== part.currency) return "Валюта оплаты не совпадает с валютой счёта.";
    }
    if (part.baseAmount !== undefined && (!Number.isFinite(part.baseAmount) || part.baseAmount <= 0)) return "Проверьте эквивалент каждой оплаты.";
    if (part.exchangeRate !== undefined && (!Number.isFinite(part.exchangeRate) || part.exchangeRate <= 0)) return "Проверьте курс каждой оплаты.";
  }
  const paid = parts.reduce((sum, part) => sum + (part.baseAmount ?? part.amount), 0);
  if (Math.abs(paid - total) > 0.005) return "Сумма оплат должна совпадать с общей суммой операции.";
}

const REQUIRED_FIELDS: Record<PendingOperation["operationType"], Array<keyof PendingOperationFields>> = {
  expense: ["amount", "currency", "accountId", "operationDate"],
  income: ["amount", "currency", "accountId", "operationDate"],
  reimbursement:["amount","currency","accountId","linkedExpenseId","operationDate"],
  transfer: ["amount", "currency", "accountId", "destinationAccountId", "operationDate"],
  investment_buy: ["assetSymbol", "totalAmount", "paymentCurrency", "accountId", "operationDate"],
  investment_sell: ["assetSymbol", "totalAmount", "paymentCurrency", "accountId", "operationDate"],
  currency_buy: ["amount", "currency", "accountId", "destinationAccountId", "operationDate"],
  cash_deposit: ["amount", "currency", "accountId", "operationDate"],
  cash_withdrawal: ["amount", "currency", "accountId", "destinationAccountId", "operationDate"],
  debt: ["amount", "currency", "accountId", "operationDate"]
};

export const MISSING_FIELD_LABELS: Record<string, string> = {
  amount: "сумма",
  currency: "валюта",
  paymentCurrency: "валюта оплаты",
  accountId: "счёт",
  destinationAccountId: "счёт зачисления",
  categoryId: "категория",
  operationDate: "дата",
  assetSymbol: "актив"
  ,linkedExpenseId:"исходный расход",
  paymentParts: "распределение оплаты"
};

export function validatePendingOperation(operation: PendingOperation) {
  const fields = normalizeDerivedFields(operation.fields);
  const required = REQUIRED_FIELDS[operation.operationType];
  const hasPaymentParts = operation.operationType === "expense" && Boolean(fields.paymentParts?.length);
  const missingFields = required.filter(field => field === "accountId" && hasPaymentParts ? false : isEmpty(fields[field]));

  if (hasPaymentParts) {
    const parts = fields.paymentParts ?? [];
    if (paymentPartsError(parts.map(part => ({ ...part, currency: part.currency ?? fields.currency })), fields.amount ?? NaN, { currency: fields.currency })) missingFields.push("paymentParts");
  }

  return {
    fields,
    missingFields,
    status: missingFields.length ? "collecting_fields" as const : "awaiting_confirmation" as const
  };
}

export function requiredFieldsFor(operationType: PendingOperation["operationType"]) {
  return REQUIRED_FIELDS[operationType];
}

function normalizeDerivedFields(fields: PendingOperationFields): PendingOperationFields {
  const next = { ...fields };
  if (next.quantity && next.unitPrice && !next.totalAmount) next.totalAmount = roundMoney(next.quantity * next.unitPrice);
  if (next.totalAmount && next.quantity && !next.unitPrice) next.unitPrice = roundMoney(next.totalAmount / next.quantity);
  if (!next.paymentCurrency && next.currency) next.paymentCurrency = next.currency;
  return next;
}

function isEmpty(value: unknown) {
  return value === undefined || value === null || value === "";
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}
