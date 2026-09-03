import { PendingOperation, PendingOperationFields } from "../types/operations";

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
    const resolved = parts.every(part => Boolean(part.accountId) && Number.isFinite(part.amount) && part.amount > 0 && (!part.currency || !fields.currency || part.currency === fields.currency));
    const allocated = parts.reduce((sum, part) => sum + part.amount, 0);
    if (!resolved || fields.amount === undefined || Math.abs(allocated - fields.amount) > 0.005) missingFields.push("paymentParts");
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
