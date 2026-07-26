import { ChatContext, ChatParseResult, OperationIntent } from "../types/operations";

export type AiParseRequest = {
  text: string;
  currentDate: string;
  timeZone: string;
  accounts: Array<{ id: string; name: string; currency: string }>;
  categories: Array<{ id: string; name: string; type: string }>;
  assets: Array<{ id: string; name: string; symbol?: string; assetType: string }>;
  tier?: "economy" | "premium";
  defaults?: { accountName?: string; currency?: string; operationDate: string };
};

type AiOperation = {
  intent: OperationIntent;
  operationDate: string | null;
  amount: number | null;
  currency: string | null;
  accountName: string | null;
  destinationAccountName: string | null;
  categoryName: string | null;
  assetType: "cryptocurrency" | "stock" | "bond" | "fund" | "other" | null;
  assetName: string | null;
  assetSymbol: string | null;
  quantity: number | null;
  unitPrice: number | null;
  totalAmount: number | null;
  feeAmount: number | null;
  feeCurrency: string | null;
  comment: string;
  confidence: number;
};

export const AI_OPERATION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["operations"],
  properties: {
    operations: {
      type: "array",
      minItems: 1,
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["intent", "operationDate", "amount", "currency", "accountName", "destinationAccountName", "categoryName", "assetType", "assetName", "assetSymbol", "quantity", "unitPrice", "totalAmount", "feeAmount", "feeCurrency", "comment", "confidence"],
        properties: {
          intent: { enum: ["expense", "income", "transfer", "investment_buy", "investment_sell", "crypto_buy", "crypto_sell", "currency_buy", "cash_deposit", "cash_withdrawal", "debt", "refund", "dividend", "coupon", "tax", "loan_repayment", "deposit_contribution", "adjustment"] },
          operationDate: { type: ["string", "null"] },
          amount: { type: ["number", "null"], minimum: 0 },
          currency: { type: ["string", "null"] },
          accountName: { type: ["string", "null"] },
          destinationAccountName: { type: ["string", "null"] },
          categoryName: { type: ["string", "null"] },
          assetType: { anyOf: [{ enum: ["cryptocurrency", "stock", "bond", "fund", "other"] }, { type: "null" }] },
          assetName: { type: ["string", "null"] },
          assetSymbol: { type: ["string", "null"] },
          quantity: { type: ["number", "null"], minimum: 0 },
          unitPrice: { type: ["number", "null"], minimum: 0 },
          totalAmount: { type: ["number", "null"], minimum: 0 },
          feeAmount: { type: ["number", "null"], minimum: 0 },
          feeCurrency: { type: ["string", "null"] },
          comment: { type: "string" },
          confidence: { type: "number", minimum: 0, maximum: 1 }
        }
      }
    }
  }
} as const;

export function buildAiParseRequest(text: string, context: ChatContext, tier:"economy"|"premium"="economy"): AiParseRequest {
  const defaultAccount=context.accounts.find(item=>item.id===context.defaultAccountId&&!item.archived);
  const operationDate=`${context.currentDate.getFullYear()}-${String(context.currentDate.getMonth()+1).padStart(2,"0")}-${String(context.currentDate.getDate()).padStart(2,"0")}`;
  return {
    text,
    currentDate: context.currentDate.toISOString(),
    timeZone: context.timeZone,
    accounts: context.accounts.filter(item => !item.archived).map(item => ({ id: item.id, name: item.name, currency: item.currency })),
    categories: context.categories.filter(item => !item.archived).map(item => ({ id: item.id, name: item.name, type: item.type })),
    assets: context.knownAssets.filter(item => item.status !== "sold").map(item => ({ id: item.id, name: item.name, assetType: item.assetType })),
    tier,
    defaults:{accountName:defaultAccount?.name,currency:context.defaultCurrency,operationDate}
  };
}

export function normalizeAiOperations(value: unknown): ChatParseResult[] {
  if (!value || typeof value !== "object" || !Array.isArray((value as { operations?: unknown }).operations)) throw new Error("Некорректный ответ модели");
  return (value as { operations: AiOperation[] }).operations.map(operation => {
    const fields = Object.fromEntries(Object.entries(operation).filter(([key, item]) => !["intent", "confidence"].includes(key) && item !== null)) as ChatParseResult["extractedFields"];
    const fieldNames = Object.keys(fields).filter(key => key !== "comment");
    return {
      action: "create_pending_operation",
      intent: operation.intent,
      extractedFields: fields,
      explicitlyMentionedFields: fieldNames,
      confidence: Object.fromEntries(fieldNames.map(key => [key, operation.confidence]))
    };
  });
}
