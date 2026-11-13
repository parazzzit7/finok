import type { FinancialProduct, ProductTerms, ProductTermsChange, ProductTermsPatch } from "./types";

const TERM_KEYS: Array<keyof ProductTerms> = [
  "name", "principal", "currency", "annualRate", "interestFrequency", "capitalization",
  "startDate", "endDate", "comment", "accountId"
];

export function productBaseTerms(product: FinancialProduct): ProductTerms {
  return TERM_KEYS.reduce((terms, key) => ({ ...terms, [key]: product[key] }), {} as ProductTerms);
}

/**
 * Resolves a product without mutating the persisted base terms. Later creations
 * win when several changes start on the same day; id keeps imported fixtures deterministic.
 */
export function resolveProductTermsAtDate(
  product: FinancialProduct,
  changes: ProductTermsChange[] = product.termsChanges ?? [],
  date: string
): FinancialProduct {
  const applicable = changes
    .filter(change => change.status !== "cancelled" && !change.cancelledAt && change.productId === product.id && change.effectiveFrom <= date)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return applicable.reduce<FinancialProduct>((resolved, change) => ({ ...resolved, ...change.patch }), { ...product });
}

export function nonEmptyProductTermsPatch(patch: ProductTermsPatch, type: FinancialProduct["type"]): ProductTermsPatch {
  const clean = Object.fromEntries(TERM_KEYS
    .filter(key => patch[key] !== undefined)
    .filter(key => type === "deposit" || key !== "capitalization")
    .map(key => [key, patch[key]])) as ProductTermsPatch;
  return clean;
}

export function hasProductTermsPatch(patch: ProductTermsPatch): boolean {
  return Object.keys(patch).length > 0;
}

export function validateProductTermsPatch(product: FinancialProduct, patch: ProductTermsPatch): string | undefined {
  if (!hasProductTermsPatch(patch)) return "Измените хотя бы одно поле";
  if (patch.annualRate !== undefined && (!Number.isFinite(patch.annualRate) || patch.annualRate < 0)) return "Ставка не может быть отрицательной";
  if (patch.principal !== undefined && (!Number.isFinite(patch.principal) || patch.principal < 0)) return "Сумма не может быть отрицательной";
  const start = patch.startDate ?? product.startDate;
  const end = patch.endDate ?? product.endDate;
  if (end && end < start) return "Дата окончания не может быть раньше даты начала";
  return undefined;
}

export function productTermsChangeSummary(before: FinancialProduct, after: FinancialProduct): Array<{ label: string; before: string; after: string }> {
  const fields: Array<[keyof ProductTerms, string, (value: ProductTerms[keyof ProductTerms]) => string]> = [
    ["name", "Название", value => String(value ?? "—")],
    ["principal", "Сумма", value => String(value ?? "—")],
    ["annualRate", "Ставка", value => `${value ?? "—"}%`],
    ["interestFrequency", "Начисление", value => String(value ?? "—")],
    ["capitalization", "Капитализация", value => value === "capitalized" ? "С капитализацией" : value === "simple" ? "Без капитализации" : "—"],
    ["endDate", "Дата окончания", value => String(value ?? "—")],
    ["accountId", "Счёт", value => String(value ?? "—")],
    ["comment", "Комментарий", value => String(value ?? "—")]
  ];
  return fields.filter(([key]) => before[key] !== after[key]).map(([key, label, format]) => ({ label, before: format(before[key]), after: format(after[key]) }));
}

export function productTermsDisplayStatus(change:ProductTermsChange,date:string){return change.status==="cancelled"||change.cancelledAt?"cancelled" as const:change.effectiveFrom>date?"scheduled" as const:"active" as const}
