import { creditAccountBalancePresentation, isCreditAccount } from "./accountTypes";
import { todayDateOnly } from "./dateOnly";
import { accountBalanceFromLedger, buildLedgerEntries } from "./ledger";
import { isEffectiveOperation } from "./money";
import type { FinanceState, Transaction } from "./types";

export const FINOK_WIDGET_SNAPSHOT_VERSION = 1 as const;

export type FinOKWidgetExpense = {
  id: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor?: string;
  amount: number;
  currency: string;
};

export type FinOKWidgetAccount = {
  id: string;
  name: string;
  icon: string;
  displayBalance: number;
  currency: string;
  sortOrder: number;
  active: boolean;
};

export type FinOKWidgetSnapshot = {
  version: typeof FINOK_WIDGET_SNAPSHOT_VERSION;
  generatedAt: string;
  localDate: string;
  todayExpenses: FinOKWidgetExpense[];
  accounts: FinOKWidgetAccount[];
};

function expenseAmountInAccountCurrency(transaction: Transaction) {
  const outgoingParts = transaction.parts?.filter(part => part.accountId === transaction.accountId && part.direction === "out") ?? [];
  return outgoingParts.length ? outgoingParts.reduce((sum, part) => sum + part.amount, 0) : transaction.amount;
}

/**
 * Produces the complete and deliberately small native-widget boundary.
 * Financial facts and balances are resolved here; WidgetKit only formats these values.
 */
export function buildFinOKWidgetSnapshot(
  state: FinanceState,
  options: { now?: Date; generatedAt?: string; localDate?: string } = {}
): FinOKWidgetSnapshot {
  const now = options.now ?? new Date();
  const localDate = options.localDate ?? todayDateOnly(now);
  const generatedAt = options.generatedAt ?? now.toISOString();
  const ledgerEntries = buildLedgerEntries(state);
  const transactionCreatedAt = new Map(
    (state.auditEvents ?? [])
      .filter(event => event.entityType === "transaction" && event.action === "create")
      .map(event => [event.entityId, event.createdAt] as const)
  );
  const accountById = new Map(state.accounts.map(account => [account.id, account]));
  const categoryById = new Map(state.categories.map(category => [category.id, category]));

  const todayExpenses = state.transactions
    .map((transaction, sourceIndex) => ({ transaction, sourceIndex }))
    .filter(({ transaction }) => transaction.type === "expense" && transaction.date === localDate && isEffectiveOperation(transaction, localDate))
    .sort((left, right) => {
      const timestampOrder = (transactionCreatedAt.get(right.transaction.id) ?? "").localeCompare(transactionCreatedAt.get(left.transaction.id) ?? "");
      return timestampOrder || left.sourceIndex - right.sourceIndex;
    })
    .slice(0, 3)
    .flatMap(({ transaction }): FinOKWidgetExpense[] => {
      const account = accountById.get(transaction.accountId);
      if (!account) return [];
      const category = transaction.categoryId ? categoryById.get(transaction.categoryId) : undefined;
      return [{
        id: transaction.id,
        categoryName: category?.name || "Без категории",
        categoryIcon: category?.icon || "🧾",
        categoryColor: category?.color,
        amount: expenseAmountInAccountCurrency(transaction),
        currency: account.currency,
      }];
    });

  const accounts = state.accounts.map((account, sortOrder): FinOKWidgetAccount => {
    const ledgerBalance = accountBalanceFromLedger(account.initialBalance, account.id, ledgerEntries, localDate);
    const displayBalance = isCreditAccount(account) ? creditAccountBalancePresentation(ledgerBalance).amount : ledgerBalance;
    return {
      id: account.id,
      name: account.name,
      icon: account.icon || "💳",
      displayBalance,
      currency: account.currency,
      sortOrder,
      active: !account.archived && account.recordStatus !== "archived" && account.recordStatus !== "deleted" && account.recordStatus !== "cancelled",
    };
  });

  return { version: FINOK_WIDGET_SNAPSHOT_VERSION, generatedAt, localDate, todayExpenses, accounts };
}
