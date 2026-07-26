import { ChatParseResult, OperationIntent, PendingOperation, PendingOperationFields } from "../types/operations";
import { validatePendingOperation } from "./operationValidator";
import { compactDefined } from "./textUtils";

export function mergePendingOperation(
  pending: PendingOperation | null,
  parsed: ChatParseResult
): PendingOperation {
  const now = new Date().toISOString();
  const intent = resolveIntent(pending, parsed);
  const operationType = toOperationType(intent);
  const base: PendingOperation = pending && parsed.action !== "start_new_operation"
    ? pending
    : {
        id: crypto.randomUUID(),
        intent,
        operationType,
        fields: {},
        missingFields: [],
        status: "collecting_fields",
        createdAt: now,
        updatedAt: now,
        idempotencyKey: crypto.randomUUID()
      };

  const extracted = compactDefined(toPendingFields(parsed.extractedFields));
  const corrected = compactDefined((parsed.correctedFields ?? {}) as PendingOperationFields);
  const fields = {
    ...base.fields,
    ...onlyMissingFields(base.fields, extracted),
    ...corrected
  };

  const merged: PendingOperation = {
    ...base,
    intent,
    operationType,
    fields,
    updatedAt: now,
    status: parsed.action === "cancel_operation" ? "cancelled" : base.status
  };

  if (merged.status === "cancelled" || merged.status === "completed") return merged;

  const validation = validatePendingOperation(merged);
  return {
    ...merged,
    fields: validation.fields,
    missingFields: validation.missingFields,
    status: validation.status
  };
}

export function isConfirmationText(text: string) {
  return /^(да|подтверждаю|подтвердить|сохраняй|сохранить|ок|верно|правильно)$/i.test(text.trim());
}

export function isCancellationText(text: string) {
  return /^(нет|отмена|отмени|не надо|сброс)$/i.test(text.trim());
}

function resolveIntent(pending: PendingOperation | null, parsed: ChatParseResult): OperationIntent {
  if (parsed.action !== "start_new_operation" && pending && pending.status !== "cancelled" && pending.status !== "completed") {
    if (parsed.correctedFields?.operationType && typeof parsed.correctedFields.operationType === "string") {
      return parsed.correctedFields.operationType as OperationIntent;
    }
    return pending.intent;
  }
  return parsed.intent ?? "expense";
}

function toOperationType(intent: OperationIntent): PendingOperation["operationType"] {
  if (intent === "crypto_buy") return "investment_buy";
  if (intent === "crypto_sell") return "investment_sell";
  if(intent==="refund")return "reimbursement";
  if(intent==="dividend"||intent==="coupon")return "income";
  if(intent==="tax"||intent==="loan_repayment"||intent==="adjustment")return "expense";
  if(intent==="deposit_contribution")return "transfer";
  return intent;
}

function toPendingFields(fields: ChatParseResult["extractedFields"]): PendingOperationFields {
  return {
    ...fields,
    paymentCurrency: fields.currency,
    portfolioAssetType: fields.assetType === "cryptocurrency"
      ? "crypto"
      : fields.assetType === "stock"
        ? "stock"
        : fields.assetType === "bond"
          ? "bond"
          : undefined
  };
}

function onlyMissingFields(current: PendingOperationFields, extracted: Partial<PendingOperationFields>) {
  return Object.fromEntries(
    Object.entries(extracted).filter(([key, value]) => {
      const currentValue = current[key as keyof PendingOperationFields];
      return currentValue === undefined || currentValue === null || currentValue === "" || value !== undefined && key === "comment";
    })
  ) as Partial<PendingOperationFields>;
}
