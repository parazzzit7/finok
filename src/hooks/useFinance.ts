"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { seedState } from "@/lib/seed";
import { Account, AccountType, Budget, Category, DashboardWidgetId, ExchangeRate, FinanceState, FinancialGoal, FinancialProduct, FinancialProductEvent, Forecast, InvestmentAsset, Transaction } from "@/lib/types";
import { accountBalanceFromLedger, buildLedgerEntries } from "@/lib/ledger";
import { rateToRub } from "@/lib/currency";
import { BackupMode, createBackup, FinanceBackup, backupToState, mergeBackup } from "@/lib/backup";

const STORAGE_KEY = "finok-state-v1";
const UPDATED_AT_KEY = "finok-updated-at-v1";
const SYNC_ENABLED = process.env.NEXT_PUBLIC_SYNC_ENABLED === "true";
const LOCAL_BACKUPS_KEY = "finok-safety-backups-v1";

type SyncStatus = "connecting" | "synced" | "offline" | "local";
type SyncDocument = { state: FinanceState; updatedAt: number };

export function useFinance() {
  const [state, setState] = useState<FinanceState>(seedState);
  const [ready, setReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(SYNC_ENABLED ? "connecting" : "local");
  const updatedAt = useRef(0);
  const skipNextUpload = useRef(false);
  const pendingUpload = useRef(false);
  const currentState = useRef(state);
  currentState.current = state;

  useEffect(() => {
    let cancelled = false;
    const localState = localStorage.getItem(STORAGE_KEY);
    const localUpdatedAt = Number(localStorage.getItem(UPDATED_AT_KEY) ?? 0);

    if (!SYNC_ENABLED) {
      if (localState) setState(normalizeState(JSON.parse(localState)));
      updatedAt.current = localUpdatedAt;
      setReady(true);
      return;
    }

    fetch("/api/sync", { cache: "no-store" })
      .then(response => response.ok ? response.json() as Promise<SyncDocument | null> : Promise.reject())
      .then(remote => {
        if (cancelled) return;
        if (remote && remote.updatedAt >= localUpdatedAt) {
          updatedAt.current = remote.updatedAt;
          setState(normalizeState(remote.state));
        } else if (localState) {
          updatedAt.current = localUpdatedAt;
          setState(normalizeState(JSON.parse(localState)));
        }
        setSyncStatus("synced");
      })
      .catch(() => {
        if (cancelled) return;
        if (localState) setState(normalizeState(JSON.parse(localState)));
        updatedAt.current = localUpdatedAt;
        setSyncStatus("offline");
      })
      .finally(() => { if (!cancelled) setReady(true); });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (!SYNC_ENABLED) return;
    if (skipNextUpload.current) {
      skipNextUpload.current = false;
      return;
    }

    const timer = window.setTimeout(async () => {
      const timestamp = Date.now();
      updatedAt.current = timestamp;
      pendingUpload.current = true;
      localStorage.setItem(UPDATED_AT_KEY, String(timestamp));
      try {
        const response = await fetch("/api/sync", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state, updatedAt: timestamp })
        });
        if (!response.ok) throw new Error();
        pendingUpload.current = false;
        setSyncStatus("synced");
      } catch {
        setSyncStatus("offline");
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [state, ready]);

  useEffect(() => {
    if (!ready || !SYNC_ENABLED) return;
    const pull = async () => {
      try {
        const response = await fetch("/api/sync", { cache: "no-store" });
        if (!response.ok) throw new Error();
        const remote = await response.json() as SyncDocument | null;
        if (pendingUpload.current) {
          const upload = await fetch("/api/sync", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ state: currentState.current, updatedAt: updatedAt.current })
          });
          if (!upload.ok) throw new Error();
          pendingUpload.current = false;
          setSyncStatus("synced");
          return;
        }
        if (remote && remote.updatedAt > updatedAt.current) {
          updatedAt.current = remote.updatedAt;
          localStorage.setItem(UPDATED_AT_KEY, String(remote.updatedAt));
          skipNextUpload.current = true;
          setState(normalizeState(remote.state));
        }
        setSyncStatus("synced");
      } catch {
        setSyncStatus("offline");
      }
    };
    const interval = window.setInterval(pull, 5000);
    const onVisibility = () => { if (document.visibilityState === "visible") void pull(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ready]);

  const ledgerEntries = useMemo(() => buildLedgerEntries(state), [state.accounts,state.transactions,state.portfolio,state.products]);
  const balances = useMemo(
    () => Object.fromEntries(state.accounts.map(a => [a.id, accountBalanceFromLedger(a.initialBalance,a.id,ledgerEntries)])),
    [state.accounts, ledgerEntries]
  );

  const addTransaction = (tx: Omit<Transaction, "id">) => {
    const id = crypto.randomUUID();
    setState(s => ({ ...s, transactions: [normalizeTransaction({ ...tx, id }, s.accounts), ...s.transactions] }));
    return id;
  };

  const deleteTransaction = (id: string, reason = "Отмена пользователем") =>
    setState(s => ({ ...s, transactions: s.transactions.map(t => t.id === id ? { ...t, recordStatus: "cancelled", cancellation: cancellationInfo(reason) } : t) }));

  const updateTransaction = (id: string, tx: Omit<Transaction, "id" | "revisions">) =>
    setState(s => ({
      ...s,
      transactions: s.transactions.map(oldTx => {
        if (oldTx.id !== id) return oldTx;
        const { revisions: _revisions, ...snapshot } = oldTx;
        return normalizeTransaction({
          ...tx,
          id,
          revisions: [
            ...(oldTx.revisions ?? []),
            { id: crypto.randomUUID(), date: new Date().toISOString(), snapshot }
          ]
        }, s.accounts);
      })
    }));

  const addAccount = (account: Omit<Account, "id">) =>
    setState(s => ({ ...s, accounts: [...s.accounts, { ...account, id: crypto.randomUUID() }] }));

  const archiveAccount = (id: string, archived: boolean) =>
    setState(s => ({ ...s, accounts: s.accounts.map(account => account.id === id ? { ...account, archived, archivedAt: archived ? new Date().toISOString() : undefined } : account) }));

  const deleteAccount = (id: string) => {
    const linked = state.transactions.some(tx => tx.accountId === id || tx.destinationAccountId === id || tx.parts?.some(part => part.accountId === id))
      || state.portfolio.some(asset => asset.purchaseAccountId === id || asset.saleAccountId === id)
      || state.forecasts.some(forecast => forecast.accountId === id)
      || state.goals.some(goal => goal.accountId === id);
    if (linked) return false;
    setState(s => ({ ...s, accounts: s.accounts.filter(account => account.id !== id) }));
    return true;
  };

  const addCategory = (category: Omit<Category, "id">) =>
    setState(s => ({ ...s, categories: [...s.categories, { ...category, id: crypto.randomUUID() }] }));

  const setCategoryExpenseKind = (id: string, expenseKind: "fixed" | "variable") =>
    setState(s => ({ ...s, categories: s.categories.map(category => category.id === id ? { ...category, expenseKind } : category) }));

  const addGoal = (goal: Omit<FinancialGoal, "id">) =>
    setState(s => ({ ...s, goals: [...s.goals, { ...goal, id: crypto.randomUUID() }] }));

  const deleteGoal = (id: string) =>
    setState(s => ({ ...s, goals: s.goals.filter(goal => goal.id !== id) }));

  const setDashboardWidgetVisible = (widget: DashboardWidgetId, visible: boolean) =>
    setState(s => ({
      ...s,
      hiddenDashboardWidgets: visible
        ? s.hiddenDashboardWidgets.filter(item => item !== widget)
        : Array.from(new Set([...s.hiddenDashboardWidgets, widget]))
    }));

  const showAllDashboardWidgets = () =>
    setState(s => ({ ...s, hiddenDashboardWidgets: [] }));

  const setShowArchivedData = (showArchivedData: boolean) =>
    setState(s => ({ ...s, showArchivedData }));

  const setBaseCurrency = (baseCurrency: string) =>
    setState(s => ({ ...s, baseCurrency }));

  const upsertExchangeRate = (rate: Omit<ExchangeRate, "id">) =>
    setState(s => {
      const existing = s.exchangeRates.find(item => item.currency === rate.currency && item.date === rate.date);
      return { ...s, exchangeRates: existing ? s.exchangeRates.map(item => item.id === existing.id ? { ...rate, id: item.id } : item) : [...s.exchangeRates, { ...rate, id: crypto.randomUUID() }] };
    });

  const deleteExchangeRate = (id: string) =>
    setState(s => ({ ...s, exchangeRates: s.exchangeRates.filter(rate => rate.id !== id) }));

  const setReserveAccountIds = (reserveAccountIds: string[]) =>
    setState(s => ({ ...s, reserveAccountIds }));

  const addForecast = (forecast: Omit<Forecast, "id">) =>
    setState(s => ({ ...s, forecasts: [{ ...forecast, id: crypto.randomUUID() }, ...s.forecasts] }));

  const deleteForecast = (id: string) =>
    setState(s => ({ ...s, forecasts: s.forecasts.filter(forecast => forecast.id !== id) }));

  const addProduct = (product: Omit<FinancialProduct, "id">) =>
    setState(s => {
      const productId = crypto.randomUUID();
      const transactionId = crypto.randomUUID();
      const account = s.accounts.find(item => item.id === product.accountId);
      if (!account) return s;
      const exchangeRate = rateToRub(account.currency, product.startDate, s.exchangeRates) ?? 1;
      const direction = product.type === "loan" ? "in" as const : "out" as const;
      const transaction: Transaction = { id: transactionId, type: "transfer", amount: product.principal, baseAmount: product.principal * exchangeRate, accountId: account.id, title: product.type === "loan" ? `Получение кредита: ${product.name}` : `Открытие вклада: ${product.name}`, date: product.startDate, comment: "Создано банковским продуктом", parts: [{ id: crypto.randomUUID(), operationGroupId: transactionId, accountId: account.id, currency: account.currency, amount: product.principal, inputAmount: product.principal, inputCurrency: product.currency, conversionRate: 1, exchangeRate, baseAmount: product.principal * exchangeRate, direction }] };
      return { ...s, products: [{ ...product, id: productId, openingTransactionId: transactionId, events: [] }, ...s.products], transactions: [transaction, ...s.transactions] };
    });

  const deleteProduct = (id: string, reason = "Отмена банковского продукта") =>
    setState(s => ({ ...s, products: s.products.map(item => item.id === id ? { ...item, archived: false, recordStatus: "cancelled", cancellation: cancellationInfo(reason) } : item) }));

  const archiveProduct = (id: string, archived: boolean) =>
    setState(s => ({ ...s, products: s.products.map(product => product.id === id ? { ...product, archived, recordStatus: archived ? "archived" : "active", archivedAt: archived ? new Date().toISOString() : undefined } : product) }));

  const addProductEvent = (productId: string, event: Omit<FinancialProductEvent, "id" | "transactionId" | "interestTransactionId">) =>
    setState(s => {
      const product=s.products.find(item=>item.id===productId);const account=s.accounts.find(item=>item.id===(event.accountId??product?.accountId));if(!product)return s;
      const created:Transaction[]=[];let transactionId:string|undefined;let interestTransactionId:string|undefined;
      if(event.type!=="deposit_interest"&&account){const exchangeRate=rateToRub(account.currency,event.date,s.exchangeRates)??1;const principal=event.type==="deposit_contribution"?event.amount:event.principalAmount;if(principal>0){transactionId=crypto.randomUUID();created.push({id:transactionId,type:"transfer",amount:principal,baseAmount:principal*exchangeRate,accountId:account.id,title:event.type==="deposit_contribution"?`Пополнение вклада: ${product.name}`:event.type==="early_repayment"?`Досрочное погашение: ${product.name}`:`Тело платежа: ${product.name}`,date:event.date,comment:event.comment??"Создано банковским продуктом",parts:[{id:crypto.randomUUID(),operationGroupId:transactionId,accountId:account.id,currency:account.currency,amount:principal,inputAmount:principal,inputCurrency:product.currency,conversionRate:1,exchangeRate,baseAmount:principal*exchangeRate,direction:"out"}]});}if(event.interestAmount>0){interestTransactionId=crypto.randomUUID();created.push({id:interestTransactionId,type:"expense",amount:event.interestAmount,baseAmount:event.interestAmount*exchangeRate,accountId:account.id,title:`Проценты по кредиту: ${product.name}`,date:event.date,comment:event.comment??"Создано банковским продуктом",parts:[{id:crypto.randomUUID(),operationGroupId:interestTransactionId,accountId:account.id,currency:account.currency,amount:event.interestAmount,inputAmount:event.interestAmount,inputCurrency:product.currency,conversionRate:1,exchangeRate,baseAmount:event.interestAmount*exchangeRate,direction:"out"}]});}}
      const saved={...event,id:crypto.randomUUID(),transactionId,interestTransactionId};return{...s,products:s.products.map(item=>item.id===productId?{...item,events:[...(item.events??[]),saved]}:item),transactions:[...created,...s.transactions]};
    });

  const addInvestmentAsset = (asset: Omit<InvestmentAsset, "id" | "status">) => {
    const id = crypto.randomUUID();
    setState(s => ({ ...s, portfolio: [{ ...asset, id, status: "open" }, ...s.portfolio] }));
    return id;
  };

  const sellInvestmentAsset = (id: string, sale: {
    saleAmount: number;
    saleCommission: number;
    saleCurrency: string;
    saleCommissionCurrency: string;
    saleExchangeRate: number;
    saleCommissionExchangeRate: number;
    saleAccountExchangeRate: number;
    saleAccountAmount: number;
    saleBaseAmount: number;
    saleAccountId: string;
    saleDate: string;
    saleComment?: string;
    saleQuantity?: number;
  }) =>
    setState(s => ({
      ...s,
      portfolio: s.portfolio.map(asset => {
        if (asset.id !== id) return asset;
        const nextSale = { id: crypto.randomUUID(), quantity: sale.saleQuantity, amount: sale.saleAmount, commission: sale.saleCommission, currency: sale.saleCurrency, commissionCurrency: sale.saleCommissionCurrency, exchangeRate: sale.saleExchangeRate, commissionExchangeRate: sale.saleCommissionExchangeRate, accountExchangeRate: sale.saleAccountExchangeRate, accountAmount: sale.saleAccountAmount, baseAmount: sale.saleBaseAmount, accountId: sale.saleAccountId, date: sale.saleDate, comment: sale.saleComment };
        const sales = [...(asset.sales ?? []), nextSale];
        const soldQuantity = sales.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
        const isSold = asset.quantity === undefined || soldQuantity >= asset.quantity;
        return { ...asset, sales, saleAmount: sales.reduce((sum, item) => sum + item.amount, 0), saleCommission: sales.reduce((sum, item) => sum + item.commission, 0), saleBaseAmount: sales.reduce((sum, item) => sum + item.baseAmount, 0), saleAccountAmount: sales.reduce((sum, item) => sum + item.accountAmount, 0), saleCurrency: sale.saleCurrency, saleCommissionCurrency: sale.saleCommissionCurrency, saleExchangeRate: sale.saleExchangeRate, saleCommissionExchangeRate: sale.saleCommissionExchangeRate, saleAccountExchangeRate: sale.saleAccountExchangeRate, saleAccountId: sale.saleAccountId, saleDate: sale.saleDate, saleComment: sale.saleComment, status: isSold ? "sold" : "open" };
      })
    }));

  const updateInvestmentPrice = (id: string, price: { currentPrice: number; currentPriceCurrency: string; currentPriceExchangeRate: number; currentPriceUpdatedAt: string }) =>
    setState(s => ({ ...s, portfolio: s.portfolio.map(asset => asset.id === id ? { ...asset, ...price } : asset) }));

  const deleteInvestmentAsset = (id: string, reason = "Отмена инвестиционной записи") =>
    setState(s => ({ ...s, portfolio: s.portfolio.map(asset => asset.id === id ? { ...asset, recordStatus: "cancelled", cancellation: cancellationInfo(reason) } : asset) }));

  const upsertBudget = (budget: Omit<Budget, "id">) =>
    setState(s => {
      const old = s.budgets.find(b => b.categoryId === budget.categoryId && b.month === budget.month);
      return {
        ...s,
        budgets: old
          ? s.budgets.map(b => b.id === old.id ? { ...budget, id: old.id } : b)
          : [...s.budgets, { ...budget, id: crypto.randomUUID() }]
      };
    });

  const exportCsv = () => {
    const rows = [
      ["Дата", "Тип", "Сумма", "Счёт", "Категория", "Комментарий"],
      ...state.transactions.map(tx => [
        tx.date,
        tx.type,
        String(tx.baseAmount ?? tx.amount),
        state.accounts.find(a => a.id === tx.accountId)?.name ?? "",
        state.categories.find(c => c.id === tx.categoryId)?.name ?? "",
        tx.comment ?? ""
      ])
    ];
    const csv = rows.map(row => row.map(v => `"${v.replaceAll('"', '""')}"`).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finok-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportBackup = () => {
    const backup=createBackup(state);const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json;charset=utf-8"});const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=`finok-backup-${new Date().toISOString().slice(0,10)}.json`;link.click();URL.revokeObjectURL(url);
  };

  const importBackup = (backup: FinanceBackup, mode: BackupMode) => {
    const safety=createBackup(state);let old:FinanceBackup[]=[];try{const parsed=JSON.parse(localStorage.getItem(LOCAL_BACKUPS_KEY)??"[]");if(Array.isArray(parsed))old=parsed}catch{old=[]}localStorage.setItem(LOCAL_BACKUPS_KEY,JSON.stringify([safety,...old].slice(0,3)));
    const next=mode==="replace"?backupToState(backup):mergeBackup(state,backup);setState(normalizeState(next));
  };

  return {
    state,
    ready,
    syncStatus,
    balances,
    ledgerEntries,
    addTransaction,
    deleteTransaction,
    updateTransaction,
    addAccount,
    archiveAccount,
    deleteAccount,
    addCategory,
    setCategoryExpenseKind,
    addGoal,
    deleteGoal,
    setDashboardWidgetVisible,
    showAllDashboardWidgets,
    setShowArchivedData,
    setBaseCurrency,
    upsertExchangeRate,
    deleteExchangeRate,
    setReserveAccountIds,
    addForecast,
    deleteForecast,
    addProduct,
    deleteProduct,
    archiveProduct,
    addProductEvent,
    addInvestmentAsset,
    sellInvestmentAsset,
    updateInvestmentPrice,
    deleteInvestmentAsset,
    upsertBudget,
    exportCsv,
    exportBackup,
    importBackup
  };
}

function normalizeState(state: Partial<FinanceState>): FinanceState {
  const accounts = (state.accounts ?? seedState.accounts).map(account => ({
    ...account,
    type: account.type ?? accountTypeFromIcon(account.icon)
  }));

  return {
    accounts,
    categories: state.categories ?? seedState.categories,
    transactions: (state.transactions ?? []).map(tx => normalizeTransaction(tx, accounts)),
    budgets: state.budgets ?? [],
    forecasts: state.forecasts ?? [],
    products: (state.products ?? []).map(product => ({ ...product, capitalization: product.capitalization ?? "capitalized", events: product.events ?? [], recordStatus: product.recordStatus ?? (product.archived ? "archived" : "active") })),
    portfolio: (state.portfolio ?? []).map(normalizeInvestmentAsset),
    goals: state.goals ?? [],
    hiddenDashboardWidgets: state.hiddenDashboardWidgets ?? [],
    showArchivedData: state.showArchivedData ?? true,
    baseCurrency: state.baseCurrency ?? "RUB",
    exchangeRates: state.exchangeRates ?? [],
    reserveAccountIds: state.reserveAccountIds ?? []
  };
}

function normalizeTransaction(tx: Transaction, accounts: Account[]): Transaction {
  if (tx.parts?.length) {
    return {
      ...tx,
      recordStatus: tx.recordStatus ?? "active",
      baseAmount: tx.baseAmount ?? tx.parts
        .filter(part => tx.type !== "transfer" || part.direction === "out")
        .reduce((sum, part) => sum + Math.abs(part.baseAmount), 0),
      parts: tx.parts.map(part => ({
        ...part,
        operationGroupId: part.operationGroupId ?? tx.id
      }))
    };
  }

  return {
    ...tx,
    recordStatus: tx.recordStatus ?? "active",
    baseAmount: tx.baseAmount ?? tx.amount,
    parts: [
      {
        id: `${tx.id}-part-1`,
        operationGroupId: tx.id,
        accountId: tx.accountId,
        currency: accounts.find(account => account.id === tx.accountId)?.currency ?? "RUB",
        amount: tx.amount,
        exchangeRate: 1,
        baseAmount: tx.amount,
        direction: tx.type === "income" ? "in" : "out"
      },
      ...(tx.type === "transfer" && tx.destinationAccountId
        ? [{
            id: `${tx.id}-part-2`,
            operationGroupId: tx.id,
            accountId: tx.destinationAccountId,
            currency: accounts.find(account => account.id === tx.destinationAccountId)?.currency ?? "RUB",
            amount: tx.amount,
            exchangeRate: 1,
            baseAmount: tx.amount,
            direction: "in" as const
          }]
        : [])
    ]
  };
}

function normalizeInvestmentAsset(asset: Partial<InvestmentAsset> & {
  amount?: number;
  commission?: number;
  date?: string;
}): InvestmentAsset {
  const legacySales = asset.sales ?? (asset.saleAmount !== undefined && asset.saleAccountId && asset.saleDate ? [{ id: crypto.randomUUID(), quantity: asset.quantity, amount: asset.saleAmount, commission: asset.saleCommission ?? 0, currency: asset.saleCurrency ?? asset.currency ?? "RUB", commissionCurrency: asset.saleCommissionCurrency ?? asset.saleCurrency ?? asset.currency ?? "RUB", exchangeRate: asset.saleExchangeRate ?? 1, commissionExchangeRate: asset.saleCommissionExchangeRate ?? asset.saleExchangeRate ?? 1, accountExchangeRate: asset.saleAccountExchangeRate ?? 1, accountAmount: asset.saleAccountAmount ?? asset.saleAmount - (asset.saleCommission ?? 0), baseAmount: asset.saleBaseAmount ?? asset.saleAmount - (asset.saleCommission ?? 0), accountId: asset.saleAccountId, date: asset.saleDate, comment: asset.saleComment }] : []);
  return {
    id: asset.id ?? crypto.randomUUID(),
    assetType: asset.assetType ?? "stock",
    name: asset.name ?? "Актив",
    purchaseAmount: asset.purchaseAmount ?? asset.amount ?? 0,
    purchaseCommission: asset.purchaseCommission ?? asset.commission ?? 0,
    purchaseCommissionCurrency: asset.purchaseCommissionCurrency ?? asset.currency ?? "RUB",
    purchaseExchangeRate: asset.purchaseExchangeRate ?? 1,
    purchaseCommissionExchangeRate: asset.purchaseCommissionExchangeRate ?? asset.purchaseExchangeRate ?? 1,
    purchaseAccountExchangeRate: asset.purchaseAccountExchangeRate ?? 1,
    purchaseAccountAmount: asset.purchaseAccountAmount,
    purchaseBaseAmount: asset.purchaseBaseAmount,
    purchaseAccountId: asset.purchaseAccountId ?? seedState.accounts[0].id,
    quantity: asset.quantity,
    currentPrice: asset.currentPrice,
    currentPriceCurrency: asset.currentPriceCurrency,
    currentPriceExchangeRate: asset.currentPriceExchangeRate,
    currentPriceUpdatedAt: asset.currentPriceUpdatedAt,
    sales: legacySales,
    saleAmount: asset.saleAmount,
    saleCommission: asset.saleCommission,
    saleCurrency: asset.saleCurrency ?? asset.currency,
    saleCommissionCurrency: asset.saleCommissionCurrency ?? asset.saleCurrency ?? asset.currency,
    saleExchangeRate: asset.saleExchangeRate,
    saleCommissionExchangeRate: asset.saleCommissionExchangeRate,
    saleAccountExchangeRate: asset.saleAccountExchangeRate,
    saleAccountAmount: asset.saleAccountAmount,
    saleBaseAmount: asset.saleBaseAmount,
    saleAccountId: asset.saleAccountId,
    currency: asset.currency ?? "RUB",
    purchaseDate: asset.purchaseDate ?? asset.date ?? new Date().toISOString().slice(0, 10),
    saleDate: asset.saleDate,
    status: asset.status ?? "open",
    comment: asset.comment,
    saleComment: asset.saleComment,
    recordStatus: asset.recordStatus ?? "active",
    cancellation: asset.cancellation
  };
}

function cancellationInfo(reason: string) {
  const now=new Date();return { id: crypto.randomUUID(), cancelledAt: now.toISOString(), effectiveDate: now.toISOString().slice(0,10), reason: reason.trim() || "Отмена пользователем" };
}

function accountTypeFromIcon(icon: string): AccountType {
  if (icon === "💵") return "cash";
  if (icon === "💰") return "savings";
  if (icon === "🏦") return "deposit";
  if (icon === "📈") return "investment";
  return "debit";
}
