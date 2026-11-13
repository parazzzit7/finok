import { normalizedRuleText, resolveCategorizationRule } from "./categorizationRules";
import type { Account, Category, CategorizationRule, CategorySource, Transaction } from "./types";

export type ReceiptItem = {
  name: string;
  quantity: number | null;
  paidAmount: number | null;
  categoryId: string | null;
  confidence: number;
};

export type ParsedReceipt = {
  merchant: string | null;
  operationDate: string | null;
  currency: string | null;
  receiptTotal: number | null;
  items: ReceiptItem[];
};

export type ReceiptGroup = {
  id: string;
  categoryId?: string;
  categoryName: string;
  /** Category provenance is draft-only; receipt origin itself is tracked separately. */
  categorySource?: CategorySource;
  amount: number;
  items: Array<ReceiptItem & { paidAmount: number }>;
  confidence: number;
};

const UNCATEGORIZED_WARNING = "Для части позиций выберите категорию вручную.";

export type ReceiptDraft = {
  merchant?: string;
  operationDate: string;
  currency: string;
  receiptTotal?: number;
  groups: ReceiptGroup[];
  isReconciled: boolean;
  warnings: string[];
  /** Legacy v1 OCR-text fingerprint, retained for existing saved receipts. */
  fingerprint: string;
  /** OCR-text-independent v2 identity used for high-confidence semantic duplicates. */
  semanticFingerprint?: string;
  /** SHA-256 of the original upload bytes, calculated once before OCR. */
  sourceHash?: string;
};

export type ReceiptDuplicateMatch = { kind: "source" | "semantic" | "legacy"; transactionId: string };

const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const normalized = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase("ru-RU");
const normalizeReceiptDate = (value: string | null) => {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const match = value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
};
const minorUnits = (value: number | null | undefined) => value === null || value === undefined || !Number.isFinite(value) ? undefined : Math.round(value * 100);
const numericQuantity = (value: number | null) => value === null || !Number.isFinite(value) ? "?" : String(Math.round(value * 1_000_000) / 1_000_000);

export function receiptSemanticFingerprint(parsed: ParsedReceipt, fallback: { operationDate: string; currency: string }): string | undefined {
  const merchant = parsed.merchant ? normalizedRuleText(parsed.merchant) : "";
  const date = parsed.operationDate && /^\d{4}-\d{2}-\d{2}$/.test(parsed.operationDate) ? parsed.operationDate : fallback.operationDate;
  const currency = /^[A-Z]{3}$/.test(parsed.currency ?? "") ? parsed.currency! : fallback.currency;
  const total = minorUnits(parsed.receiptTotal);
  const numericLines = parsed.items.flatMap(item => {
    const amount = minorUnits(item.paidAmount);
    return amount === undefined ? [] : [`${amount}x${numericQuantity(item.quantity)}`];
  }).sort();
  // Merchant/date/total alone is deliberately not enough: that would produce false positives.
  if (!merchant || !date || total === undefined || !currency || !numericLines.length) return undefined;
  return `receipt:v2:${merchant}|${date}|${currency}|${total}|${numericLines.join(",")}`;
}

/** Hashes uploaded bytes once. The resulting digest is compact and contains no receipt text or image data. */
export async function receiptSourceHash(file: Blob): Promise<string | undefined> {
  if (!globalThis.crypto?.subtle) return undefined;
  try {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return `sha256:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")}`;
  } catch {
    // A hash improves duplicate confidence but must never prevent receipt review.
    return undefined;
  }
}

export function findReceiptDuplicate(draft: Pick<ReceiptDraft, "fingerprint" | "semanticFingerprint" | "sourceHash">, transactions: Array<Pick<Transaction, "id" | "receiptFingerprint" | "receiptFingerprintV2" | "receiptSourceHash">>): ReceiptDuplicateMatch | undefined {
  const source = draft.sourceHash ? transactions.find(transaction => transaction.receiptSourceHash === draft.sourceHash) : undefined;
  if (source) return { kind: "source", transactionId: source.id };
  const semantic = draft.semanticFingerprint ? transactions.find(transaction => transaction.receiptFingerprintV2 === draft.semanticFingerprint) : undefined;
  if (semantic) return { kind: "semantic", transactionId: semantic.id };
  const legacy = transactions.find(transaction => transaction.receiptFingerprint === draft.fingerprint);
  return legacy ? { kind: "legacy", transactionId: legacy.id } : undefined;
}

/** Schema sent to the vision model. It is intentionally limited to a receipt draft. */
export const RECEIPT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["merchant", "operationDate", "currency", "receiptTotal", "items"],
  properties: {
    merchant: { type: ["string", "null"] },
    operationDate: { type: ["string", "null"] },
    currency: { type: ["string", "null"] },
    receiptTotal: { type: ["number", "null"], minimum: 0 },
    items: {
      type: "array",
      minItems: 0,
      maxItems: 80,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "quantity", "paidAmount", "categoryId", "confidence"],
        properties: {
          name: { type: "string" },
          quantity: { type: ["number", "null"], minimum: 0 },
          paidAmount: { type: ["number", "null"], minimum: 0 },
          categoryId: { type: ["string", "null"] },
          confidence: { type: "number", minimum: 0, maximum: 1 }
        }
      }
    }
  }
} as const;

export function normalizeParsedReceipt(value: unknown): ParsedReceipt {
  if (!value || typeof value !== "object") throw new Error("Некорректный ответ распознавания");
  const input = value as Partial<ParsedReceipt>;
  if (!Array.isArray(input.items) || input.items.length > 80) throw new Error("В чеке не найдены позиции");
  const nullableString = (item: unknown) => typeof item === "string" && item.trim() ? item.trim() : null;
  const nullableMoney = (item: unknown) => typeof item === "number" && Number.isFinite(item) && item >= 0 ? money(item) : null;
  return {
    merchant: nullableString(input.merchant),
    operationDate: normalizeReceiptDate(nullableString(input.operationDate)),
    currency: nullableString(input.currency)?.toUpperCase() ?? null,
    receiptTotal: nullableMoney(input.receiptTotal),
    items: input.items.map((item, index) => {
      if (!item || typeof item !== "object") throw new Error(`Некорректная позиция ${index + 1}`);
      const raw = item as Partial<ReceiptItem>;
      if (typeof raw.name !== "string" || !raw.name.trim()) throw new Error(`У позиции ${index + 1} нет названия`);
      const confidence = typeof raw.confidence === "number" && Number.isFinite(raw.confidence) ? Math.min(1, Math.max(0, raw.confidence)) : 0;
      return { name: raw.name.trim(), quantity: nullableMoney(raw.quantity), paidAmount: nullableMoney(raw.paidAmount), categoryId: nullableString(raw.categoryId), confidence };
    })
  };
}

export function createReceiptDraft(parsed: ParsedReceipt, categories: Category[], fallback: { operationDate: string; currency: string }): ReceiptDraft {
  const warnings: string[] = [];
  const activeCategories = new Map(categories.filter(category => category.type === "expense" && !category.archived).map(category => [category.id, category]));
  const futureDate = parsed.operationDate && /^\d{4}-\d{2}-\d{2}$/.test(parsed.operationDate) && parsed.operationDate > fallback.operationDate;
  const operationDate = parsed.operationDate && /^\d{4}-\d{2}-\d{2}$/.test(parsed.operationDate) && !futureDate ? parsed.operationDate : fallback.operationDate;
  if (parsed.operationDate && operationDate !== parsed.operationDate) warnings.push("Дата чека не подтверждена, поставлена сегодняшняя.");
  const currency = /^[A-Z]{3}$/.test(parsed.currency ?? "") ? parsed.currency! : fallback.currency;
  if (parsed.currency && currency !== parsed.currency) warnings.push("Валюта чека не распознана, проверьте её перед созданием.");

  const paidItems = parsed.items.filter((item): item is ReceiptItem & { paidAmount: number } => item.paidAmount !== null && item.paidAmount > 0);
  if (paidItems.length !== parsed.items.length) warnings.push("У части позиций нет подтверждённой оплаченной суммы.");
  const itemTotal = money(paidItems.reduce((sum, item) => sum + item.paidAmount, 0));
  const receiptTotal = parsed.receiptTotal;
  let adjustedItems = paidItems;
  let isReconciled = Boolean(receiptTotal !== null && paidItems.length === parsed.items.length && itemTotal > 0);

  if (receiptTotal !== null && itemTotal > 0) {
    const difference = money(receiptTotal - itemTotal);
    if (Math.abs(difference) <= 0.02) {
      const last = paidItems.at(-1)!;
      adjustedItems = paidItems.map(item => item === last ? { ...item, paidAmount: money(item.paidAmount + difference) } : item);
    } else if (difference < 0) {
      // A receipt-wide discount has no category of its own. Allocate it proportionally,
      // keeping the resulting operations equal to the actually paid receipt total.
      let allocated = 0;
      adjustedItems = paidItems.map((item, index) => {
        const amount = index === paidItems.length - 1 ? money(receiptTotal - allocated) : money(receiptTotal * item.paidAmount / itemTotal);
        allocated = money(allocated + amount);
        return { ...item, paidAmount: amount };
      });
      warnings.push("Общая скидка распределена между категориями пропорционально позициям.");
    } else {
      isReconciled = false;
      warnings.push(`Сумма позиций (${itemTotal}) не совпадает с итогом чека (${receiptTotal}).`);
    }
  } else {
    isReconciled = false;
    warnings.push("Не удалось точно сверить итог чека.");
  }

  const grouped = new Map<string, ReceiptGroup>();
  adjustedItems.forEach((item, index) => {
    const category = item.categoryId ? activeCategories.get(item.categoryId) : undefined;
    const key = category?.id ?? `unknown:${index}`;
    const current = grouped.get(key) ?? { id: key, categoryId: category?.id, categoryName: category?.name ?? "Категория не определена", categorySource: category ? "receipt" : undefined, amount: 0, items: [], confidence: 0 };
    current.amount = money(current.amount + item.paidAmount);
    current.items.push(item);
    current.confidence = Math.min(current.confidence || item.confidence, item.confidence);
    grouped.set(key, current);
  });
  const groups = [...grouped.values()];
  if (groups.some(group => !group.categoryId)) warnings.push(UNCATEGORIZED_WARNING);
  const fingerprint = [parsed.merchant ? normalized(parsed.merchant) : "", operationDate, currency, receiptTotal ?? "", ...adjustedItems.map(item => `${normalized(item.name)}:${item.paidAmount}`).sort()].join("|");
  return { merchant: parsed.merchant ?? undefined, operationDate, currency, receiptTotal: receiptTotal ?? undefined, groups, isReconciled, warnings, fingerprint, semanticFingerprint: receiptSemanticFingerprint(parsed, fallback) };
}

/**
 * Applies the shared categorization resolver only to groups that have no OCR
 * category. It deliberately does not re-run over receipt or manual categories.
 */
export function applyCategorizationRulesToReceiptDraft(
  draft: ReceiptDraft,
  rules: CategorizationRule[],
  accounts: Account[],
  categories: Category[],
  accountId?: string
): ReceiptDraft {
  const categoriesById = new Map(categories.filter(category => category.type === "expense" && !category.archived).map(category => [category.id, category]));
  const groups = draft.groups.map(group => {
    if (group.categoryId || group.categorySource === "manual" || group.categorySource === "receipt") return group;
    const title = [draft.merchant, ...group.items.map(item => item.name)].filter(Boolean).join(" ");
    const rule = resolveCategorizationRule(rules, { title, comment: title, amount: group.amount, accountId: accountId ?? "", type: "expense" }, accounts).rule;
    const category = rule ? categoriesById.get(rule.categoryId) : undefined;
    return category ? { ...group, categoryId: category.id, categoryName: category.name, categorySource: "rule" as const } : group;
  });
  const warnings = groups.some(group => !group.categoryId)
    ? draft.warnings.includes(UNCATEGORIZED_WARNING) ? draft.warnings : [...draft.warnings, UNCATEGORIZED_WARNING]
    : draft.warnings.filter(warning => warning !== UNCATEGORIZED_WARNING);
  return { ...draft, groups, warnings };
}
