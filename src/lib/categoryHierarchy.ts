import type { Category, Transaction } from "./types";

export type CategoryAnalyticsGroup = {
  category: Category;
  value: number;
  transactions: Transaction[];
  /** Real categories that were folded into this visible group. */
  breakdown: Array<{ category: Category; value: number; transactions: Transaction[] }>;
};

export function categoryById(categories: Category[]) {
  return new Map(categories.map(category => [category.id, category]));
}

export function isValidCategoryParent(categories: Category[], categoryId: string, parentId?: string) {
  if (!parentId) return true;
  if (parentId === categoryId) return false;
  const byId = categoryById(categories);
  const child = byId.get(categoryId);
  const parent = byId.get(parentId);
  if (!parent || !child || parent.type !== child.type) return false;
  const visited = new Set<string>([categoryId]);
  let current: Category | undefined = parent;
  while (current) {
    if (visited.has(current.id)) return false;
    visited.add(current.id);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return true;
}

/** Candidate parents exclude the category itself, its descendants, and another type. */
export function availableCategoryParents(categories: Category[], category: Pick<Category, "id" | "type">) {
  const byId = categoryById(categories);
  const descendants = new Set<string>();
  for (const possible of categories) {
    const visited = new Set<string>();
    let current: Category | undefined = possible;
    while (current?.parentId && !visited.has(current.id)) {
      visited.add(current.id);
      if (current.parentId === category.id) { descendants.add(possible.id); break; }
      current = byId.get(current.parentId);
    }
  }
  return categories.filter(item => !item.archived && item.type === category.type && item.id !== category.id && !descendants.has(item.id));
}

/** Repairs only impossible legacy links; category IDs and operations remain intact. */
export function normalizeCategoryHierarchy(categories: Category[]) {
  const byId = categoryById(categories);
  return categories.map(category => {
    const parent = category.parentId ? byId.get(category.parentId) : undefined;
    const normalized: Category = {
      ...category,
      parentId: parent && parent.type === category.type ? category.parentId : undefined,
      showSeparatelyInAnalytics: category.parentId ? category.showSeparatelyInAnalytics ?? true : true
    };
    return isValidCategoryParent(categories.map(item => item.id === category.id ? normalized : item), category.id, normalized.parentId) ? normalized : { ...normalized, parentId: undefined };
  });
}

export function visibleAnalyticsCategoryId(categoryId: string, categories: Category[]) {
  const byId = categoryById(categories);
  const origin = byId.get(categoryId);
  if (!origin) return undefined;
  const visited = new Set<string>();
  let current: Category | undefined = origin;
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    if (!current.parentId || current.showSeparatelyInAnalytics !== false) return current.id;
    current = byId.get(current.parentId);
  }
  return origin.id;
}

/**
 * One authoritative category aggregation: every operation contributes to exactly
 * one visible group. Hidden children are retained as a parent breakdown.
 */
export function groupTransactionsByAnalyticsCategory(
  categories: Category[],
  transactions: Transaction[],
  type: Category["type"],
  amountOf: (transaction: Transaction) => number
): CategoryAnalyticsGroup[] {
  const byId = categoryById(categories);
  const groups = new Map<string, { value: number; transactions: Transaction[]; breakdown: Map<string, { value: number; transactions: Transaction[] }> }>();
  for (const transaction of transactions) {
    if (transaction.type !== type || !transaction.categoryId) continue;
    const actual = byId.get(transaction.categoryId);
    if (!actual || actual.type !== type) continue;
    const visibleId = visibleAnalyticsCategoryId(actual.id, categories) ?? actual.id;
    const visible = byId.get(visibleId);
    if (!visible) continue;
    const amount = amountOf(transaction);
    if (!Number.isFinite(amount)) continue;
    const group = groups.get(visibleId) ?? { value: 0, transactions: [] as Transaction[], breakdown: new Map<string, { value: number; transactions: Transaction[] }>() };
    group.value += amount;
    group.transactions.push(transaction);
    const item = group.breakdown.get(actual.id) ?? { value: 0, transactions: [] as Transaction[] };
    item.value += amount;
    item.transactions.push(transaction);
    group.breakdown.set(actual.id, item);
    groups.set(visibleId, group);
  }
  return [...groups].map(([id, group]) => ({
    category: byId.get(id)!, value: group.value, transactions: group.transactions,
    breakdown: [...group.breakdown].map(([categoryId, item]) => ({ category: byId.get(categoryId)!, ...item })).sort((a, b) => b.value - a.value)
  })).sort((a, b) => b.value - a.value || a.category.name.localeCompare(b.category.name, "ru"));
}
