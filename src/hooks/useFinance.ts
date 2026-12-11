"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { emptyState, seedState } from "@/lib/seed";
import { Account, AccountTerms, AccountTermsChange, AccountTermsPatch, AccountType, AccountTypeDefinition, AuditAction, Budget, CalendarSettings, CategorizationRule, Category, ChangeDigestPreferences, ChatDefaults, DashboardWidgetId, EventAccountingMode, ExchangeRate, FinanceState, UserFinancialEvent, FinancialGoal, FinancialProduct, FinancialProductEvent, FinancialScenario, Forecast, ForecastOccurrencePatch, InvestmentAsset, NotificationPreferences, OperationDraft, ProductTermsChange, ProductTermsPatch, Scenario, Transaction } from "@/lib/types";
import { accountBalanceFromLedger, buildLedgerEntries } from "@/lib/ledger";
import { rateToRub } from "@/lib/currency";
import { forecastCharge } from "@/lib/forecastCurrency";
import { BackupMode, createBackup, FinanceBackup, backupToState, mergeBackup, validateBackup } from "@/lib/backup";
import { loadDeviceState, saveDeviceState } from "@/lib/deviceStorage";
import { defaultCategoryColor, defaultCategoryIcon } from "@/lib/categoryAppearance";
import { reimbursedExpenseAmount, remainingExpenseAmount, transactionBaseAmount } from "@/lib/money";
import { createDashboardSection, deleteDashboardSection, moveDashboardSection, normalizeDashboardSections } from "@/lib/dashboardSections";
import { normalizeCalendarSettings } from "@/lib/calendarSettings";
import { applyTransactionImport, TransactionImportPlan } from "@/lib/transactionImport";
import { clearUserData, UserDataKind } from "@/lib/dataCleanup";
import { DefaultImportCommitService } from "@/services/importCommitService";
import { DefaultImportRollbackService } from "@/services/importRollbackService";
import { SmartImportPreview } from "@/types/import";
import { markPwaValueAchieved } from "@/lib/pwaInstall";
import { canDeleteAccountTypeDefinition, changeAccountType, migrateAccount, normalizeAccountTypeDefinitions } from "@/lib/accountTypes";
import { learnCategoryDecision, removeStaleCategoryLearning, updateLearnedCategoryIcon } from "@/services/categoryLearningService";
import { hasProductTermsPatch, nonEmptyProductTermsPatch, validateProductTermsPatch } from "@/lib/productTerms";
import { diffAccountTerms, hasAccountTermsPatch, nonEmptyAccountTermsPatch, normalizeAccountTermsClear, resolveAccountTermsAtDate, validateAccountTermsPatch } from "@/lib/accountTerms";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "@/lib/financialNotifications";
import { resolveReviewItems } from "@/lib/reviewQueue";
import { convertDraftInState, createOperationDraft, normalizeOperationDraft, patchOperationDraft, type OperationDraftInput } from "@/lib/operationDrafts";
import { DEFAULT_CHANGE_DIGEST_PREFERENCES } from "@/lib/changeDigest";
import {applyCategorizationRuleToNewTransaction,applyCategorizationRuleToTransactions,resolveCategorizationRule,type CategorizationTransaction} from "@/lib/categorizationRules";
import { accountTransactionIds, deactivateLinkedTransactions, productTransactionIds, restoreLinkedTransactions } from "@/lib/productLifecycle";
import { isCreditCardCashWithdrawal, validateCreditCardOperation } from "@/lib/creditMath";
import { isValidCategoryParent, normalizeCategoryHierarchy } from "@/lib/categoryHierarchy";
import { paymentPartsError } from "@/services/operationValidator";
import {todayDateOnly} from "@/lib/dateOnly";
import {finokApiUrl} from "@/lib/apiUrl";

const STORAGE_KEY = "finok-state-v1";
const UPDATED_AT_KEY = "finok-updated-at-v1";
const SYNC_KEY_STORAGE = "finok-sync-key-v1";
const LOCAL_BACKUPS_KEY = "finok-safety-backups-v1";
const ACCOUNT_TERMS_V7_BACKUP_KEY = "finok-account-terms-v7-safety-backup";
const DRAFTS_V8_BACKUP_KEY = "finok-operation-drafts-v8-safety-backup";
const DIGEST_V9_BACKUP_KEY = "finok-change-digest-v9-safety-backup";
const SCENARIOS_V10_BACKUP_KEY = "finok-financial-scenarios-v10-safety-backup";
const OCCURRENCE_LINKS_V11_BACKUP_KEY = "finok-occurrence-links-v11-safety-backup";
const CREDIT_CARD_V12_BACKUP_KEY = "finok-credit-card-v12-safety-backup";
const CATEGORY_HIERARCHY_V13_BACKUP_KEY = "finok-category-hierarchy-v13-safety-backup";
const LAST_ACTIVE_KEY = "finok-last-active-at-v1";

type SyncStatus = "connecting" | "synced" | "offline" | "local";
type SyncDocument = { state: FinanceState; updatedAt: number };

function syncHeaders(key: string) { return { "X-FinOK-Sync-Key": key, "X-FinOK-Widget-Local-Date": todayDateOnly() }; }

export function useFinance() {
  const [state, setState] = useState<FinanceState>(emptyState);
  const [ready, setReady] = useState(false);
  const [syncKey, setSyncKey] = useState("");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("local");
  const [digestSinceAt,setDigestSinceAt]=useState<string>();
  const updatedAt = useRef(0);
  const skipNextUpload = useRef(false);
  const pendingUpload = useRef(false);
  const currentState = useRef(state);
  currentState.current = state;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const sessionStartedAt=new Date().toISOString();
      const previousActivity=localStorage.getItem(LAST_ACTIVE_KEY)??undefined;
      const adoptState=(input:FinanceState)=>{const normalized=normalizePersistedStateWithSafety(input);setDigestSinceAt(normalized.lastDigestViewedAt??previousActivity??normalized.lastActiveAt??sessionStartedAt);setState({...normalized,lastActiveAt:sessionStartedAt});localStorage.setItem(LAST_ACTIVE_KEY,sessionStartedAt)};
      const legacyState = localStorage.getItem(STORAGE_KEY);
      const deviceState = await loadDeviceState();
      let localState = deviceState;
      if (!localState && legacyState) {
        try {
          localState = JSON.parse(legacyState) as FinanceState;
        } catch {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
      const localUpdatedAt = Number(localStorage.getItem(UPDATED_AT_KEY) ?? 0);
      const configuredSyncKey = localStorage.getItem(SYNC_KEY_STORAGE) ?? "";
      setSyncKey(configuredSyncKey);
      if (cancelled) return;
      if (!configuredSyncKey) {
        if (localState) adoptState(localState);else{setDigestSinceAt(sessionStartedAt);setState(current=>({...current,lastActiveAt:sessionStartedAt}));localStorage.setItem(LAST_ACTIVE_KEY,sessionStartedAt)}
        updatedAt.current = localUpdatedAt;
        setReady(true);
        return;
      }
      try {
        const response = await fetch(finokApiUrl("/api/sync"), { cache: "no-store", headers: syncHeaders(configuredSyncKey) });
        if (!response.ok) throw new Error();
        const remote = await response.json() as SyncDocument | null;
        if (cancelled) return;
        if (remote && remote.updatedAt >= localUpdatedAt) {
          updatedAt.current = remote.updatedAt;
          adoptState(remote.state);
        } else if (localState) {
          updatedAt.current = localUpdatedAt;
          adoptState(localState);
        } else {
          setDigestSinceAt(sessionStartedAt);setState(current=>({...current,lastActiveAt:sessionStartedAt}));localStorage.setItem(LAST_ACTIVE_KEY,sessionStartedAt);
        }
        setSyncStatus("synced");
      } catch {
        if (cancelled) return;
        if (localState) setState(normalizePersistedStateWithSafety(localState));
        updatedAt.current = localUpdatedAt;
        setSyncStatus("offline");
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    void saveDeviceState(state).then(saved => {
      if (saved) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    });
    if (!syncKey) return;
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
        const response = await fetch(finokApiUrl("/api/sync"), {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...syncHeaders(syncKey) },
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
  }, [state, ready, syncKey]);

  useEffect(() => {
    if (!ready || !syncKey) return;
    const pull = async () => {
      try {
        const response = await fetch(finokApiUrl("/api/sync"), { cache: "no-store", headers: syncHeaders(syncKey) });
        if (!response.ok) throw new Error();
        const remote = await response.json() as SyncDocument | null;
        if (pendingUpload.current) {
          const upload = await fetch(finokApiUrl("/api/sync"), {
            method: "PUT",
            headers: { "Content-Type": "application/json", ...syncHeaders(syncKey) },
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
          setState(normalizePersistedStateWithSafety(remote.state));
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
  }, [ready, syncKey]);

  const configureSync = async (key: string) => {
    const normalized = key.trim();
    if (!normalized) {
      localStorage.removeItem(SYNC_KEY_STORAGE);
      setSyncKey("");
      setSyncStatus("local");
      return true;
    }
    if (normalized.length < 8) return false;
    localStorage.setItem(SYNC_KEY_STORAGE, normalized);
    setSyncKey(normalized);
    setSyncStatus("connecting");
    return true;
  };

  const syncNow = async () => {
    if (!syncKey) { setSyncStatus("local"); return; }
    setSyncStatus("connecting");
    try {
      const response = await fetch(finokApiUrl("/api/sync"), { cache: "no-store", headers: syncHeaders(syncKey) });
      if (!response.ok) throw new Error();
      const remote = await response.json() as SyncDocument | null;
      if (remote && remote.updatedAt > updatedAt.current) {
        updatedAt.current = remote.updatedAt;
        skipNextUpload.current = true;
        setState(normalizePersistedStateWithSafety(remote.state));
      } else {
        const timestamp = Date.now();
        const upload = await fetch(finokApiUrl("/api/sync"), { method: "PUT", headers: { "Content-Type": "application/json", ...syncHeaders(syncKey) }, body: JSON.stringify({ state: currentState.current, updatedAt: timestamp }) });
        if (!upload.ok) throw new Error();
        updatedAt.current = timestamp;
      }
      setSyncStatus("synced");
    } catch { setSyncStatus("offline"); }
  };

  const ledgerEntries = useMemo(() => buildLedgerEntries(state), [state.accounts,state.transactions,state.portfolio,state.products,state.adjustments]);
  const balances = useMemo(
    () => {const today=todayDateOnly();return Object.fromEntries(state.accounts.map(a => [a.id, accountBalanceFromLedger(a.initialBalance,a.id,ledgerEntries,today)]))},
    [state.accounts, ledgerEntries]
  );
  const accountBalanceAt=(accountId:string,date:string)=>{const account=state.accounts.find(item=>item.id===accountId);return account?accountBalanceFromLedger(account.initialBalance,accountId,ledgerEntries,date):0};

  const addTransaction = (tx: Omit<Transaction, "id">) => {
    const paymentError=tx.type==="expense"&&tx.parts?.length?paymentPartsError(tx.parts,tx.baseAmount??tx.amount,{accounts:currentState.current.accounts}):undefined;
    if(paymentError)return {ok:false as const,error:paymentError};
    const id = crypto.randomUUID();
    const validation=validateCreditCardOperation(currentState.current.accounts,currentState.current.transactions,{...tx,id});
    if(!validation.ok)return {ok:false as const,error:validation.error};
    setState(s => {if(tx.type==="reimbursement"){const expense=s.transactions.find(item=>item.id===tx.linkedExpenseId&&item.type==="expense");if(!expense||transactionBaseAmount({...tx,id})>remainingExpenseAmount(expense,s.transactions)+0.000001)return s;}const categorized=applyCategorizationRules(tx,s);const created=normalizeTransaction({ ...categorized, id }, s.accounts);return addAudit({ ...s, transactions: [created, ...s.transactions] },"transaction",id,"create",undefined,created,categorized.categoryId&&!tx.categoryId?"Категория назначена правилом":undefined); });
    markPwaValueAchieved();
    return {ok:true as const,id};
  };

  const suggestCategorizationRule=(transaction:CategorizationTransaction)=>{
    const current=currentState.current;
    return resolveCategorizationRule(current.categorizationRules??[],transaction,current.accounts).rule;
  };

  const saveOperationDraft=(input:OperationDraftInput|OperationDraft)=>{
    const draft="id" in input?normalizeOperationDraft(input,currentState.current.accounts,currentState.current.baseCurrency):createOperationDraft(input,currentState.current.accounts,currentState.current.baseCurrency);
    setState(s=>({...s,operationDrafts:[draft,...(s.operationDrafts??[]).filter(item=>item.id!==draft.id)]}));
    return draft.id;
  };
  const updateOperationDraft=(id:string,patch:Partial<OperationDraft>)=>setState(s=>({...s,operationDrafts:(s.operationDrafts??[]).map(item=>item.id===id?patchOperationDraft(item,patch,s.accounts,s.baseCurrency):item)}));
  const discardOperationDraft=(id:string)=>setState(s=>({...s,operationDrafts:(s.operationDrafts??[]).map(item=>item.id===id?{...item,status:"discarded" as const,updatedAt:new Date().toISOString()}:item)}));
  const mergeOperationDrafts=(targetId:string,sourceId:string)=>setState(s=>{const target=(s.operationDrafts??[]).find(item=>item.id===targetId),source=(s.operationDrafts??[]).find(item=>item.id===sourceId);if(!target||!source||target.id===source.id)return s;const merged=patchOperationDraft(target,Object.fromEntries(Object.entries(source).filter(([key,value])=>!["id","createdAt","updatedAt","status","missingFields","convertedOperationId"].includes(key)&&value!==undefined&&(target as unknown as Record<string,unknown>)[key]===undefined)) as Partial<OperationDraft>,s.accounts,s.baseCurrency);return{...s,operationDrafts:(s.operationDrafts??[]).map(item=>item.id===targetId?merged:item.id===sourceId?{...item,status:"discarded" as const,updatedAt:new Date().toISOString()}:item)}});
  const convertOperationDraft=(id:string)=>{
    const stableId=`draft-operation:${id}`;
    setState(s=>{
      let result:ReturnType<typeof convertDraftInState>;try{result=convertDraftInState(s,id)}catch{return s}if(!result.converted||!result.operationId)return result.state;const raw=result.state.transactions.find(item=>item.id===result.operationId)!;const categorized=applyCategorizationRules(raw,s);const created=normalizeTransaction(categorized,s.accounts);const next={...result.state,transactions:result.state.transactions.map(item=>item.id===created.id?created:item)};return addAudit(next,"transaction",created.id,"create",undefined,created,`Создано из черновика ${id}`)
    });
    markPwaValueAchieved();return stableId;
  };
  const setDraftReminderDays=(value:1|3|null)=>setState(s=>({...s,draftReminderDays:value}));
  const markChangeDigestItemsSeen=(ids:string[])=>setState(s=>{const now=new Date().toISOString(),readAt=Object.fromEntries(Object.entries(s.digestReadAt??{}).filter(([,value])=>Date.parse(value)>=Date.now()-7*24*60*60*1000));ids.forEach(id=>readAt[id]??=now);return {...s,digestReadAt:readAt,seenDigestItemIds:[...new Set([...(s.seenDigestItemIds??[]),...ids])].slice(-2000)}});
  const markChangeDigestViewed=(ids:string[])=>{const viewedAt=new Date().toISOString();setState(s=>{const readAt=Object.fromEntries(Object.entries(s.digestReadAt??{}).filter(([,value])=>Date.parse(value)>=Date.now()-7*24*60*60*1000));ids.forEach(id=>readAt[id]??=viewedAt);return {...s,lastDigestViewedAt:viewedAt,digestReadAt:readAt,seenDigestItemIds:[...new Set([...(s.seenDigestItemIds??[]),...ids])].slice(-2000)}});setDigestSinceAt(viewedAt)};
  const updateChangeDigestPreferences=(patch:Partial<ChangeDigestPreferences>)=>setState(s=>({...s,changeDigestPreferences:{...DEFAULT_CHANGE_DIGEST_PREFERENCES,...s.changeDigestPreferences,...patch,hiddenAccountIds:patch.hiddenAccountIds??s.changeDigestPreferences?.hiddenAccountIds??[]}}));

  const deleteTransaction = (id: string, reason = "Отмена пользователем") =>
    setState(s => {const previous=s.transactions.find(t=>t.id===id);if(previous?.type==="expense"&&reimbursedExpenseAmount(id,s.transactions)>0)return s;const next=previous?{...previous,recordStatus:"cancelled" as const,cancellation:cancellationInfo(reason)}:undefined;return next?addAudit({...s,transactions:s.transactions.map(t=>t.id===id?next:t)},"transaction",id,"cancel",previous,next,reason):s});

  // Archiving hides an operation from working lists but deliberately preserves
  // its ledger effect and stable references. Destructive cancellation stays a
  // separate, reasoned action.
  const archiveTransaction=(id:string,archived=true)=>setState(s=>{const previous=s.transactions.find(item=>item.id===id);if(!previous||previous.recordStatus==="cancelled"||previous.recordStatus==="refunded")return s;const next={...previous,recordStatus:archived?"archived" as const:"active" as const};return addAudit({...s,transactions:s.transactions.map(item=>item.id===id?next:item)},"transaction",id,archived?"archive":"restore",previous,next,archived?"Операция перемещена в архив":"Операция восстановлена из архива")});

  /** Permanent removal is guarded by stable relationship ids, never display text. */
  const permanentlyDeleteTransaction=(id:string)=>{
    const transaction=currentState.current.transactions.find(item=>item.id===id);
    if(!transaction)return{ok:false as const,error:"Операция не найдена"};
    if(currentState.current.transactions.some(item=>item.linkedExpenseId===id))return{ok:false as const,error:"Сначала удалите связанные возмещения."};
    const productLinked=currentState.current.products.some(product=>product.openingTransactionId===id||(product.events??[]).some(event=>event.transactionId===id||event.interestTransactionId===id));
    if(productLinked)return{ok:false as const,error:"Операция связана с финансовым продуктом. Удалите продукт через его lifecycle."};
    setState(s=>{const forecasts=s.forecasts.map(forecast=>({...forecast,occurrenceActions:forecast.occurrenceActions?.filter(action=>action.transactionId!==id)}));return {...s,transactions:s.transactions.filter(item=>item.id!==id),forecasts,auditEvents:(s.auditEvents??[]).filter(event=>!(event.entityType==="transaction"&&event.entityId===id))}});
    return{ok:true as const};
  };

  const refundTransaction=(id:string,date:string,reason:string)=>setState(s=>{const previous=s.transactions.find(item=>item.id===id);if(!previous||previous.type!=="expense"||previous.recordStatus==="cancelled"||previous.recordStatus==="refunded")return s;const refund={id:crypto.randomUUID(),refundedAt:new Date().toISOString(),effectiveDate:date,amount:previous.amount,reason:reason.trim()||"Возврат покупки"};const next={...previous,recordStatus:"refunded" as const,refund};return addAudit({...s,transactions:s.transactions.map(item=>item.id===id?next:item)},"transaction",id,"refund",previous,next,`Оформлен возврат: ${reason.trim()||"покупка возвращена"}`)});

  const updateTransaction = (id: string, tx: Omit<Transaction, "id" | "revisions">) => {
    const paymentError=tx.type==="expense"&&tx.parts?.length?paymentPartsError(tx.parts,tx.baseAmount??tx.amount,{accounts:currentState.current.accounts}):undefined;
    if(paymentError)return {ok:false as const,error:paymentError};
    const validation=validateCreditCardOperation(currentState.current.accounts,currentState.current.transactions.filter(item=>item.id!==id),{...tx,id});
    if(!validation.ok)return {ok:false as const,error:validation.error};
    setState(s => {
      const previous=s.transactions.find(item=>item.id===id);
      if(tx.type==="reimbursement"){const expense=s.transactions.find(item=>item.id===tx.linkedExpenseId&&item.type==="expense");if(!expense||transactionBaseAmount({...tx,id})>remainingExpenseAmount(expense,s.transactions.filter(item=>item.id!==id))+0.000001)return s;}
      if(tx.type==="expense"&&transactionBaseAmount({...tx,id})+0.000001<reimbursedExpenseAmount(id,s.transactions.filter(item=>item.id!==id)))return s;
      const transactions=s.transactions.map(oldTx => {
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
      });const next=transactions.find(item=>item.id===id);
      // The forecast owns metadata and the real transaction owns confirmed
      // money. Keep their relation by id and reflect an edit back into just
      // that confirmed occurrence, never by copying a second transaction.
      const now=new Date().toISOString();
      const forecasts=s.forecasts.map(forecast=>{const action=forecast.occurrenceActions?.find(item=>item.transactionId===id&&item.action==="completed");if(!action||!next)return forecast;const occurrencePatch:ForecastOccurrencePatch={type:next.type==="income"?"income":"expense",amount:next.amount,accountId:next.accountId,categoryId:next.categoryId,comment:next.comment};return {...forecast,occurrenceOverrides:[...(forecast.occurrenceOverrides??[]).filter(item=>item.occurrenceDate!==action.occurrenceDate),{id:crypto.randomUUID(),occurrenceDate:action.occurrenceDate,patch:occurrencePatch,updatedAt:now}]};});
      return addAudit({...s,transactions,forecasts},"transaction",id,"update",previous,next);
    });
    return {ok:true as const};
  };

  const updateForecastOccurrence=(forecastId:string,occurrenceDate:string,patch:ForecastOccurrencePatch,scope:"one"|"following")=>setState(s=>{
    const previous=s.forecasts.find(item=>item.id===forecastId);if(!previous)return s;
    const now=new Date().toISOString();
    const seriesPatch=patch;
    // Editing a date is represented by a versioned/one-off patch, not a new
    // operation or a mutable copy of the recurring schedule.
    const occurrenceActions=previous.occurrenceActions;
    const next=scope==="one"
      ? {...previous,occurrenceActions,occurrenceOverrides:[...(previous.occurrenceOverrides??[]).filter(item=>item.occurrenceDate!==occurrenceDate),{id:crypto.randomUUID(),occurrenceDate,patch:seriesPatch,updatedAt:now}]}
      : {...previous,occurrenceActions,changes:[...(previous.changes??[]).filter(item=>item.effectiveFrom!==occurrenceDate),{id:crypto.randomUUID(),effectiveFrom:occurrenceDate,patch:seriesPatch,updatedAt:now}]};
    // A completed occurrence owns a link to the one real transaction.  For a
    // series change we update that same transaction rather than creating a
    // second copy or attempting UI-level synchronisation.
    const linkedIds=scope==="following"?new Set((previous.occurrenceActions??[]).filter(action=>action.action==="completed"&&action.transactionId&&action.occurrenceDate>=occurrenceDate).map(action=>action.transactionId!)):new Set<string>();
    const transactions=s.transactions.map(transaction=>linkedIds.has(transaction.id)?patchConfirmedForecastTransaction(transaction,patch,s.accounts):transaction);
    const detail=scope==="one"?`Изменён один плановый occurrence: ${occurrenceDate}`:`Изменены occurrences с ${occurrenceDate}; обновлено подтверждённых операций: ${linkedIds.size}`;
    return addAudit({...s,forecasts:s.forecasts.map(item=>item.id===forecastId?next:item),transactions},"forecast",forecastId,"update",previous,next,detail);
  });

  const addAccount = (account: Omit<Account, "id">) => {const id=crypto.randomUUID();setState(s => {const created=migrateAccount({...account,id});return addAudit({...s,accounts:[...s.accounts,created]},"account",created.id,"create",undefined,created)});return id};

  /** Keeps the account id and all ledger links. Currency changes are refused while any history is attached. */
  const updateAccount = (id: string, patch: Partial<Omit<Account, "id">>) => {
    // Conditions are append-only temporal data. They are changed only through
    // addAccountTermsChange/cancelFutureAccountTermsChange, never by the
    // ordinary account form.
    const { baseTerms: _baseTerms, termsChanges: _termsChanges, ...accountPatch } = patch;
    const previous = currentState.current.accounts.find(account => account.id === id);
    if (!previous) return { ok: false as const, error: "Счёт не найден" };
    if (accountPatch.currency && accountPatch.currency !== previous.currency) {
      const linked = currentState.current.transactions.some(tx => tx.accountId === id || tx.destinationAccountId === id || tx.parts?.some(part => part.accountId === id))
        || (currentState.current.adjustments ?? []).some(item => item.accountId === id)
        || (currentState.current.reconciliations ?? []).some(item => item.accountId === id)
        || currentState.current.products.some(product => product.accountId === id || product.termsChanges?.some(change => change.patch.accountId === id));
      if (linked) return { ok: false as const, error: "Валюта не изменена: у счёта есть операции или связанные финансовые продукты. Конвертация не выполняется автоматически." };
    }
    setState(s => { const before=s.accounts.find(account=>account.id===id); const next=before?migrateAccount({...before,...accountPatch,id}):undefined; return next?addAudit({...s,accounts:s.accounts.map(account=>account.id===id?next:account)},"account",id,"update",before,next,"Редактирование данных счёта"):s; });
    return { ok: true as const };
  };

  /** One editor write: metadata update plus at most one append-only terms version. */
  const saveAccountEditor = (id:string, nextInput:Omit<Account,"id">) => {
    const current=currentState.current.accounts.find(account=>account.id===id);if(!current)return{ok:false as const,error:"Счёт не найден"};
    const today=todayDateOnly();const currentTerms=resolveAccountTermsAtDate(current.baseTerms,current.termsChanges,today);
    const changedType=(current.baseKind??"other")!==(nextInput.baseKind??"other");
    const linked=currentState.current.transactions.some(tx=>tx.accountId===id||tx.destinationAccountId===id||tx.parts?.some(part=>part.accountId===id));
    if(changedType&&linked)return{ok:false as const,error:"Тип нельзя изменить: у счёта есть операции. История и ledger останутся без изменений."};
    if(nextInput.currency!==current.currency&&linked)return{ok:false as const,error:"Валюта не изменена: у счёта есть операции. Конвертация не выполняется автоматически."};
    const kind=nextInput.baseKind??"other",diff=diffAccountTerms(kind,currentTerms,nextInput.baseTerms??{});
    if(hasAccountTermsPatch(diff.patch,diff.clear)){const error=validateAccountTermsPatch(kind,currentTerms,diff.patch,diff.clear);if(error)return{ok:false as const,error};}
    setState(s=>{const before=s.accounts.find(account=>account.id===id);if(!before)return s;const metadata={...nextInput};delete metadata.baseTerms;delete metadata.termsChanges;const change=hasAccountTermsPatch(diff.patch,diff.clear)?{id:crypto.randomUUID(),accountId:id,effectiveFrom:today,createdAt:new Date().toISOString(),patch:diff.patch,...(diff.clear.length?{clear:diff.clear}:{}),source:"user" as const,status:"active" as const}:undefined;const updated=migrateAccount({...before,...metadata,id,termsChanges:change?[...(before.termsChanges??[]),change]:before.termsChanges});return addAudit({...s,accounts:s.accounts.map(account=>account.id===id?updated:account)},"account",id,"update",before,updated,change?"Редактирование данных и условий счёта":"Редактирование данных счёта")});
    return{ok:true as const};
  };

  const archiveAccount = (id: string, archived: boolean) =>
    setState(s => {const previous=s.accounts.find(a=>a.id===id);if(!previous)return s;if(!archived&&previous.recordStatus==="deleted"){const next={...previous,archived:true,archivedAt:previous.archivedAt??new Date().toISOString(),recordStatus:"archived" as const,deactivatedTransactionStates:undefined};return addAudit({...s,accounts:s.accounts.map(a=>a.id===id?next:a),transactions:restoreLinkedTransactions(s.transactions,previous.deactivatedTransactionStates)},"account",id,"restore",previous,next,"Восстановлен в архив вместе со связанными операциями")}const next={...previous,archived,archivedAt:archived?new Date().toISOString():undefined,recordStatus:archived?"archived" as const:"active" as const};return addAudit({...s,accounts:s.accounts.map(a=>a.id===id?next:a)},"account",id,archived?"archive":"restore",previous,next)});

  const updateAccountInitialBalance = (id: string, initialBalance: number) =>
    setState(s=>{const previous=s.accounts.find(a=>a.id===id);const next=previous?{...previous,initialBalance}:undefined;return next?addAudit({...s,accounts:s.accounts.map(a=>a.id===id?next:a)},"account",id,"update",previous,next,"Изменение начального баланса"):s});

  const reconcileAccount = (input:{accountId:string;date:string;actualBalance:number;comment?:string;confirmed:boolean;createAdjustment:boolean}) => {
    const account=state.accounts.find(item=>item.id===input.accountId);if(!account)return;
    const calculatedBalance=accountBalanceFromLedger(account.initialBalance,account.id,ledgerEntries,input.date);const difference=input.actualBalance-calculatedBalance;const now=new Date().toISOString();
    setState(s=>{let next=s;let adjustmentId:string|undefined;if(input.confirmed&&input.createAdjustment&&Math.abs(difference)>0.000001){adjustmentId=crypto.randomUUID();const exchangeRate=rateToRub(account.currency,input.date,s.exchangeRates)??1;const adjustment={id:adjustmentId,accountId:account.id,actualBalance:input.actualBalance,calculatedBalance,amount:difference,currency:account.currency,exchangeRate,baseAmount:difference*exchangeRate,date:input.date,comment:input.comment,createdAt:now};next=addAudit({...next,adjustments:[...(next.adjustments??[]),adjustment]},"adjustment",adjustment.id,"create",undefined,adjustment,"Корректировка баланса");}
      const reconciliation={id:crypto.randomUUID(),accountId:account.id,date:input.date,actualBalance:input.actualBalance,calculatedBalance,difference,confirmed:input.confirmed,status:!input.confirmed?"not_reconciled" as const:Math.abs(difference)<=0.000001?"matched" as const:adjustmentId?"fixed" as const:"discrepancy" as const,adjustmentId,comment:input.comment,createdAt:now};return addAudit({...next,reconciliations:[reconciliation,...(next.reconciliations??[])]},"reconciliation",reconciliation.id,"create",undefined,reconciliation,"Сверка счёта");});
  };

  const deleteAccount = (id: string) => {
    const previous=currentState.current.accounts.find(account=>account.id===id);if(!previous)return false;
    setState(s=>{const account=s.accounts.find(item=>item.id===id);if(!account)return s;const linked=new Set(accountTransactionIds(s.transactions,id)),cancellation=cancellationInfo("Удалено пользователем"),changed=deactivateLinkedTransactions(s.transactions,linked,cancellation),next={...account,archived:true,archivedAt:new Date().toISOString(),recordStatus:"deleted" as const,deactivatedTransactionStates:changed.previous};return addAudit({...s,accounts:s.accounts.map(item=>item.id===id?next:item),transactions:changed.transactions},"account",id,"delete",account,next,"Удалён вместе со связанными операциями")});
    return true;
  };

  const permanentlyDeleteAccount=(id:string)=>{
    const account=currentState.current.accounts.find(item=>item.id===id);if(!account||account.recordStatus!=="deleted")return{ok:false as const,error:"Сначала переместите счёт в удалённые."};
    setState(s=>{const linked=new Set(accountTransactionIds(s.transactions,id));return {...s,accounts:s.accounts.filter(item=>item.id!==id),transactions:s.transactions.filter(item=>!linked.has(item.id)),forecasts:s.forecasts.filter(item=>item.accountId!==id),goals:s.goals.filter(item=>item.accountId!==id),adjustments:(s.adjustments??[]).filter(item=>item.accountId!==id),reconciliations:(s.reconciliations??[]).filter(item=>item.accountId!==id),auditEvents:(s.auditEvents??[]).filter(item=>!((item.entityType==="account"&&item.entityId===id)||(item.entityType==="transaction"&&linked.has(item.entityId))))};});
    return{ok:true as const};
  };

  const setSimplifiedAccountTypes = (enabled:boolean) => setState(s=>({...s,simplifiedAccountTypes:enabled}));
  const addAccountTypeDefinition = (input:Omit<AccountTypeDefinition,"id"|"isSystem"|"sortOrder"|"createdAt"|"updatedAt">) => {
    const id=`custom:${crypto.randomUUID()}`;
    const now=new Date().toISOString();
    setState(s=>({...s,accountTypeDefinitions:[...(s.accountTypeDefinitions??[]),{...input,id,isSystem:false,sortOrder:(s.accountTypeDefinitions??[]).length,createdAt:now,updatedAt:now}]}));
    return id;
  };
  const updateAccountTypeDefinition = (id:string,patch:Partial<Omit<AccountTypeDefinition,"id"|"isSystem"|"createdAt">>) => setState(s=>{const current=(s.accountTypeDefinitions??[]).find(item=>item.id===id);if(!current)return s;if(patch.baseKind&&patch.baseKind!==current.baseKind&&s.accounts.some(account=>account.accountTypeDefinitionId===id))return s;return{...s,accountTypeDefinitions:(s.accountTypeDefinitions??[]).map(item=>item.id===id?{...item,...patch,id,isSystem:item.isSystem,createdAt:item.createdAt,updatedAt:new Date().toISOString()}:item)}});
  const moveAccountTypeDefinition = (id:string,direction:-1|1) => setState(s=>{const definitions=[...(s.accountTypeDefinitions??[])].sort((a,b)=>a.sortOrder-b.sortOrder);const index=definitions.findIndex(item=>item.id===id);const target=index+direction;if(index<0||target<0||target>=definitions.length)return s;[definitions[index],definitions[target]]=[definitions[target],definitions[index]];return{...s,accountTypeDefinitions:definitions.map((item,sortOrder)=>({...item,sortOrder,updatedAt:new Date().toISOString()}))}});
  const deleteAccountTypeDefinition = (id:string) => {const definition=currentState.current.accountTypeDefinitions?.find(item=>item.id===id);if(!definition)return{ok:false as const,usageCount:0,error:"Тип не найден"};const result=canDeleteAccountTypeDefinition(definition,currentState.current.accounts);if(!result.ok)return result;setState(s=>({...s,accountTypeDefinitions:(s.accountTypeDefinitions??[]).filter(item=>item.id!==id)}));return result};
  const reassignAccountTypeDefinition = (fromId:string,toId:string,confirmed=false) => {
    const count=currentState.current.accounts.filter(account=>account.accountTypeDefinitionId===fromId).length;
    if(!confirmed)return{ok:false as const,previewCount:count,error:"Требуется подтверждение переназначения"};
    const target=currentState.current.accountTypeDefinitions?.find(item=>item.id===toId);
    if(!target)return{ok:false as const,previewCount:count,error:"Тип назначения не найден"};
    setState(s=>{const accounts=s.accounts.map(account=>account.accountTypeDefinitionId===fromId?changeAccountType(account,target):account);return addAudit({...s,accounts},"accountTypeDefinition",fromId,"update",{fromId,count},{toId,count},"Массовое переназначение типов после preview и подтверждения")});
    return{ok:true as const,previewCount:count};
  };
  const addAccountTermsChange = (accountId:string,patch:AccountTermsPatch,effectiveFrom:string,clear:Array<keyof AccountTerms>=[],note?:string) => {
    const account=currentState.current.accounts.find(item=>item.id===accountId);
    if(!account||!isCalendarDate(effectiveFrom))return{ok:false as const,error:"Укажите корректную дату применения"};
    const kind=account.baseKind??"other",clean=nonEmptyAccountTermsPatch(patch,kind),cleanClear=normalizeAccountTermsClear(clear,kind);
    const error=validateAccountTermsPatch(kind,account.baseTerms??{},clean,cleanClear);if(error)return{ok:false as const,error};
    for(const linkedId of [clean.paymentAccountId,clean.interestPayoutAccountId])if(linkedId&&!currentState.current.accounts.some(item=>item.id===linkedId))return{ok:false as const,error:"Выберите существующий связанный счёт"};
    const today=todayDateOnly(),created:AccountTermsChange={id:crypto.randomUUID(),accountId,effectiveFrom,createdAt:new Date().toISOString(),patch:clean,...(cleanClear.length?{clear:cleanClear}:{}),source:"user",status:effectiveFrom>today?"scheduled":"active",...(note?.trim()?{note:note.trim()}: {})};
    setState(s=>{const before=s.accounts.find(item=>item.id===accountId),next=before?{...before,termsChanges:[...(before.termsChanges??[]),created]}:undefined;return next?addAudit({...s,accounts:s.accounts.map(item=>item.id===accountId?next:item)},"accountTermsChange",created.id,"create",undefined,created,"Изменение условий счёта"):s});
    return{ok:true as const,change:created};
  };
  const cancelFutureAccountTermsChange=(accountId:string,changeId:string,today=todayDateOnly())=>{
    const change=currentState.current.accounts.find(item=>item.id===accountId)?.termsChanges?.find(item=>item.id===changeId);
    if(!change||change.status==="cancelled"||change.effectiveFrom<=today)return{ok:false as const,error:"Отменить можно только будущее изменение"};
    setState(s=>{const before=s.accounts.find(item=>item.id===accountId),next=before?{...before,termsChanges:(before.termsChanges??[]).map(item=>item.id===changeId?{...item,status:"cancelled" as const,updatedAt:new Date().toISOString()}:item)}:undefined;return next?addAudit({...s,accounts:s.accounts.map(item=>item.id===accountId?next:item)},"accountTermsChange",changeId,"cancel",before,next,"Отмена будущего изменения условий"):s});
    return{ok:true as const};
  };
  const updateFutureAccountTermsChange=(accountId:string,changeId:string,patch:AccountTermsPatch,effectiveFrom:string,clear:Array<keyof AccountTerms>=[],note?:string)=>{
    const account=currentState.current.accounts.find(item=>item.id===accountId);const existing=account?.termsChanges?.find(item=>item.id===changeId),today=todayDateOnly();
    if(!account||!existing||existing.status==="cancelled"||existing.effectiveFrom<=today)return{ok:false as const,error:"Изменить можно только будущее изменение"};
    if(!isCalendarDate(effectiveFrom)||effectiveFrom<=today)return{ok:false as const,error:"Для запланированного изменения укажите будущую дату"};
    const kind=account.baseKind??"other",clean=nonEmptyAccountTermsPatch(patch,kind),cleanClear=normalizeAccountTermsClear(clear,kind);
    const error=validateAccountTermsPatch(kind,account.baseTerms??{},clean,cleanClear);if(error)return{ok:false as const,error};
    for(const accountIdValue of [clean.paymentAccountId,clean.interestPayoutAccountId])if(accountIdValue&&!currentState.current.accounts.some(item=>item.id===accountIdValue))return{ok:false as const,error:"Выберите существующий связанный счёт"};
    setState(s=>{const before=s.accounts.find(item=>item.id===accountId),next=before?{...before,termsChanges:(before.termsChanges??[]).map(item=>item.id===changeId?{...item,effectiveFrom,patch:clean,clear:cleanClear,status:"scheduled" as const,note,updatedAt:new Date().toISOString()}:item)}:undefined;return next?addAudit({...s,accounts:s.accounts.map(item=>item.id===accountId?next:item)},"accountTermsChange",changeId,"update",before,next,"Изменение запланированных условий счёта"):s});
    return{ok:true as const};
  };

  const addCategory = (category: Omit<Category, "id">) => {const id=crypto.randomUUID();setState(s => {const created={...category,id,showSeparatelyInAnalytics:category.parentId?category.showSeparatelyInAnalytics??true:true,order:category.order??s.categories.length};if(!isValidCategoryParent([...s.categories,created],id,created.parentId))return s;return addAudit({...s,categories:[...s.categories,created]},"category",created.id,"create",undefined,created)});return id};
  const learnCategoryMapping=(sourceText:string,targetCategoryId:string,source:"chat"|"receipt"|"ai"|"manual"="manual")=>setState(s=>{const target=s.categories.find(item=>item.id===targetCategoryId);if(!target||!sourceText.trim())return s;return{...s,categoryLearning:learnCategoryDecision(s.categoryLearning??[],{sourceText,type:target.type,targetCategoryId,icon:target.icon,source})}});

  const updateCategory=(id:string,patch:Partial<Omit<Category,"id">>)=>{let updated=false;setState(s=>{const previous=s.categories.find(item=>item.id===id);const parentWasPatched=Object.prototype.hasOwnProperty.call(patch,"parentId");const next=previous?{...previous,...patch,showSeparatelyInAnalytics:(parentWasPatched?!patch.parentId:!previous.parentId)?true:patch.showSeparatelyInAnalytics??previous.showSeparatelyInAnalytics??true}:undefined;if(!next||!isValidCategoryParent(s.categories.map(item=>item.id===id?next:item),id,next.parentId))return s;updated=true;const categoryLearning=patch.icon?updateLearnedCategoryIcon(s.categoryLearning??[],id,patch.icon):s.categoryLearning??[];return addAudit({...s,categoryLearning,categories:s.categories.map(item=>item.id===id?next:item)},"category",id,"update",previous,next)});return updated};
  const archiveCategory=(id:string,archived:boolean)=>setState(s=>{const previous=s.categories.find(item=>item.id===id);const next=previous?{...previous,archived}:undefined;return next?addAudit({...s,categories:s.categories.map(item=>item.id===id?next:item)},"category",id,archived?"archive":"restore",previous,next):s});
  const permanentlyDeleteCategory=(id:string)=>setState(s=>{
    const category=s.categories.find(item=>item.id===id);
    if(!category?.archived)return s;
    const transactionIds=new Set(s.transactions.filter(item=>item.categoryId===id&&!item.allocations?.some(allocation=>allocation.categoryId!==id)).map(item=>item.id));
    const categories=s.categories.filter(item=>item.id!==id).map(item=>item.parentId===id?{...item,parentId:undefined}:item);
    const transactions=s.transactions.filter(item=>!transactionIds.has(item.id)).map(item=>{const allocations=item.allocations?.filter(allocation=>allocation.categoryId!==id);return allocations?.length?{...item,allocations,categoryId:allocations[0].categoryId}:item});
    const forecasts=s.forecasts.filter(item=>item.categoryId!==id);
    const budgets=s.budgets.filter(item=>item.categoryId!==id);
    const events=(s.events??[]).map(item=>item.categoryId===id?{...item,categoryId:undefined}:item);
    const categoryLearning=removeStaleCategoryLearning((s.categoryLearning??[]).filter(item=>item.targetCategoryId!==id),categories);
    const auditEvents=(s.auditEvents??[]).filter(item=>!(item.entityType==="category"&&item.entityId===id)&&!(item.entityType==="transaction"&&transactionIds.has(item.entityId)));
    return addAudit({...s,categories,transactions,forecasts,budgets,events,categoryLearning,auditEvents},"category",id,"delete",category,undefined,"Категория и связанные операции удалены навсегда");
  });
  const mergeCategory=(sourceId:string,targetId?:string)=>setState(s=>{const source=s.categories.find(item=>item.id===sourceId),target=targetId?s.categories.find(item=>item.id===targetId):undefined;if(!source||(targetId&&(!target||target.type!==source.type||target.id===source.id)))return s;const replacementParentId=target?.id??source.parentId;const categories=normalizeCategoryHierarchy(s.categories.map(item=>item.id===sourceId?{...item,archived:true}:item.parentId===sourceId?{...item,parentId:replacementParentId}:item));const transactions=s.transactions.map(item=>({...item,categoryId:item.categoryId===sourceId?targetId:item.categoryId,allocations:item.allocations?.flatMap(allocation=>allocation.categoryId!==sourceId?[allocation]:targetId?[{...allocation,categoryId:targetId}]:[])}));const forecasts=s.forecasts.map(item=>item.categoryId===sourceId?{...item,categoryId:targetId}:item);const budgets=targetId?s.budgets.map(item=>item.categoryId===sourceId?{...item,categoryId:targetId}:item):s.budgets.filter(item=>item.categoryId!==sourceId);const events=(s.events??[]).map(item=>item.categoryId===sourceId?{...item,categoryId:targetId}:item);const remapped=(s.categoryLearning??[]).map(rule=>rule.targetCategoryId===sourceId&&target?{...rule,targetCategoryId:target.id,icon:target.icon,updatedAt:new Date().toISOString()}:rule);const rules=(s.categorizationRules??[]).flatMap(rule=>rule.categoryId!==sourceId?[rule]:target?[{...rule,categoryId:target.id}]:[]);const categoryLearning=removeStaleCategoryLearning(remapped,categories);return addAudit({...s,categoryLearning,categorizationRules:rules,categories,transactions,forecasts,budgets,events},"category",sourceId,"archive",source,{...source,archived:true},targetId?"Категории объединены":"Операции перенесены в «Без категории»")});
  const moveCategory=(id:string,direction:-1|1)=>setState(s=>{const category=s.categories.find(item=>item.id===id);if(!category)return s;const ordered=s.categories.filter(item=>!item.archived&&item.type===category.type).sort((a,b)=>(a.order??0)-(b.order??0)||a.name.localeCompare(b.name,"ru"));const index=ordered.findIndex(item=>item.id===id),target=index+direction;if(index<0||target<0||target>=ordered.length)return s;[ordered[index],ordered[target]]=[ordered[target],ordered[index]];const orderById=new Map(ordered.map((item,order)=>[item.id,order]));return{...s,categories:s.categories.map(item=>orderById.has(item.id)?{...item,order:orderById.get(item.id)!}:item)}});
  const reorderCategories=(type:Category["type"],orderedIds:string[])=>setState(s=>{const active=s.categories.filter(item=>!item.archived&&item.type===type),ids=new Set(orderedIds);if(active.length!==orderedIds.length||active.some(item=>!ids.has(item.id)))return s;const orderById=new Map(orderedIds.map((id,index)=>[id,index]));return addAudit({...s,categories:s.categories.map(item=>orderById.has(item.id)?{...item,order:orderById.get(item.id)!}:item)},"category","order","update",undefined,orderedIds,"Изменена последовательность категорий")});

  const upsertCategorizationRule=(rule:Omit<CategorizationRule,"id">|CategorizationRule)=>{const id="id" in rule?rule.id:crypto.randomUUID();setState(s=>{const previous=(s.categorizationRules??[]).find(item=>item.id===id);const next={...rule,id};return addAudit({...s,categorizationRules:previous?(s.categorizationRules??[]).map(item=>item.id===id?next:item):[...(s.categorizationRules??[]),next]},"categorizationRule",id,previous?"update":"create",previous,next)});return id};
  const deleteCategorizationRule=(id:string)=>setState(s=>({...s,categorizationRules:(s.categorizationRules??[]).filter(item=>item.id!==id)}));
  const applyCategorizationRuleToHistory=(rule:CategorizationRule,mode:"uncategorized"|"all")=>{const current=currentState.current;const preview=applyCategorizationRuleToTransactions(rule,current.transactions,current.accounts,mode);if(!preview.affected)return 0;setState(s=>{const liveRule=(s.categorizationRules??[]).find(item=>item.id===rule.id)??rule;const applied=applyCategorizationRuleToTransactions(liveRule,s.transactions,s.accounts,mode);return addAudit({...s,transactions:applied.transactions},"categorizationRule",liveRule.id,"update",undefined,{mode,affected:applied.affected,categoryId:liveRule.categoryId},`Применено к ${applied.affected} операциям`) });return preview.affected};

  const setCategoryExpenseKind = (id: string, expenseKind: "fixed" | "variable") =>
    setState(s => ({ ...s, categories: s.categories.map(category => category.id === id ? { ...category, expenseKind } : category) }));

  const addEvent=(event:Omit<UserFinancialEvent,"id"|"createdAt"|"status">)=>{const id=crypto.randomUUID();setState(s=>{let categories=s.categories;let categoryId=event.categoryId;const existing=categories.find(item=>item.name.toLocaleLowerCase("ru-RU")==="события");if(!categoryId){if(existing)categoryId=existing.id;else{categoryId=crypto.randomUUID();categories=[...categories,{id:categoryId,name:"События",type:"expense" as const,icon:"🗓️",color:"#6D5DFC",order:categories.length}]}}const created={...event,categoryId,id,status:"active" as const,createdAt:new Date().toISOString()};return addAudit({...s,categories,events:[...(s.events??[]),created]},"event",created.id,"create",undefined,created)});return id};
  const updateEvent=(id:string,patch:Partial<Pick<UserFinancialEvent,"name"|"date"|"description"|"categoryId">>)=>setState(s=>{const previous=(s.events??[]).find(item=>item.id===id);const next=previous?{...previous,...patch}:undefined;return next?addAudit({...s,events:(s.events??[]).map(item=>item.id===id?next:item)},"event",id,"update",previous,next):s});
  const archiveEvent=(id:string,archived:boolean)=>setState(s=>{const previous=(s.events??[]).find(item=>item.id===id);const next=previous?{...previous,status:archived?"archived" as const:"active" as const}:undefined;return next?addAudit({...s,events:(s.events??[]).map(item=>item.id===id?next:item)},"event",id,archived?"archive":"restore",previous,next):s});
  const deleteEvent=(id:string)=>setState(s=>({...s,events:(s.events??[]).filter(item=>item.id!==id),transactions:s.transactions.map(item=>item.eventId===id?{...item,eventId:undefined}:item)}));
  const setEventAccountingMode=(eventAccountingMode:EventAccountingMode)=>setState(s=>({...s,eventAccountingMode}));
  const resolveReviewQueue=(ids:string[],resolution:string,status:"resolved"|"ignored"="resolved")=>setState(s=>({...s,reviewItems:resolveReviewItems(s.reviewItems??[],ids,resolution,status)}));
  const setNotificationPreferences=(notificationPreferences:NotificationPreferences)=>setState(s=>({...s,notificationPreferences}));
  const setProductNotificationPreferences=(sourceId:string,patch:Partial<NotificationPreferences>)=>setState(s=>({...s,productNotificationPreferences:{...(s.productNotificationPreferences??{}),[sourceId]:{...(s.productNotificationPreferences?.[sourceId]??{}),...patch}}}));
  const addDashboardSection=(name:string,template:string)=>setState(s=>({...s,dashboardSections:createDashboardSection(s.dashboardSections??[],name,template,crypto.randomUUID())}));
  const renameDashboardSection=(id:string,name:string)=>setState(s=>({...s,dashboardSections:normalizeDashboardSections(s.dashboardSections).map(item=>item.id===id&&!item.system?{...item,name:name.trim()||item.name}:item)}));
  const moveDashboardSectionBy=(id:string,direction:-1|1)=>setState(s=>({...s,dashboardSections:moveDashboardSection(s.dashboardSections??[],id,direction)}));
  const removeDashboardSection=(id:string)=>setState(s=>({...s,dashboardSections:deleteDashboardSection(s.dashboardSections??[],id)}));
  const updateDashboardSectionWidgets=(id:string,widgets:DashboardWidgetId[])=>setState(s=>({...s,dashboardSections:normalizeDashboardSections(s.dashboardSections).map(item=>item.id===id?{...item,widgets}:item)}));
  const setCalendarSettings=(calendarSettings:CalendarSettings)=>setState(s=>({...s,calendarSettings:normalizeCalendarSettings(calendarSettings)}));
  const setTransactionEvent=(transactionId:string,eventId?:string)=>setState(s=>({...s,transactions:s.transactions.map(item=>item.id===transactionId&&(item.type==="income"||item.type==="expense")?{...item,eventId}:item)}));

  const addGoal = (goal: Omit<FinancialGoal, "id">) =>
    setState(s => {const created={...goal,id:crypto.randomUUID()};return addAudit({...s,goals:[...s.goals,created]},"goal",created.id,"create",undefined,created)});

  const setGoalSavedAmount = (id: string, amount: number) => {
    if (!Number.isFinite(amount) || amount < 0) return;
    setState(state => {
      const previous = state.goals.find(goal => goal.id === id);
      if (!previous || previous.manualSavedAmount === amount) return state;

      const updated = { ...previous, manualSavedAmount: amount };
      const goals = state.goals.map(goal => goal.id === id ? updated : goal);
      return addAudit({ ...state, goals }, "goal", id, "update", previous, updated);
    });
  };

  const deleteGoal = (id: string) =>
    setState(s => ({ ...s, goals: s.goals.filter(goal => goal.id !== id) }));

  const addScenario=(scenario:Omit<Scenario,"id"|"createdAt">)=>setState(s=>{const created={...scenario,id:crypto.randomUUID(),createdAt:new Date().toISOString()};return addAudit({...s,scenarios:[...(s.scenarios??[]),created]},"scenario",created.id,"create",undefined,created)});
  const deleteScenario=(id:string)=>setState(s=>({...s,scenarios:(s.scenarios??[]).filter(item=>item.id!==id)}));
  const saveFinancialScenario=(scenario:FinancialScenario)=>{const saved=cloneFinancialScenario({...scenario,status:"saved" as const,updatedAt:new Date().toISOString()});setState(s=>{const previous=(s.financialScenarios??[]).find(item=>item.id===saved.id);return addAudit({...s,financialScenarios:[saved,...(s.financialScenarios??[]).filter(item=>item.id!==saved.id)]},"financialScenario",saved.id,previous?"update":"create",previous,saved,"Сохранён безопасный сценарий без изменения ledger")});return cloneFinancialScenario(saved)};
  const discardFinancialScenario=(id:string)=>setState(s=>{const previous=(s.financialScenarios??[]).find(item=>item.id===id);if(!previous)return s;const discarded=cloneFinancialScenario({...previous,status:"discarded" as const,updatedAt:new Date().toISOString()});return addAudit({...s,financialScenarios:(s.financialScenarios??[]).map(item=>item.id===id?discarded:item)},"financialScenario",id,"cancel",previous,discarded,"Сценарий отклонён без изменения ledger")});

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

  const setAccountRecentOperationsLimit=(value:number)=>setState(s=>({...s,accountRecentOperationsLimit:Math.max(0,Math.min(10,Math.trunc(value)||0))}));

  const setBaseCurrency = (baseCurrency: string) =>
    setState(s => ({ ...s, baseCurrency }));

  const setChatDefaults = (chatDefaults: ChatDefaults) =>
    setState(s => ({ ...s, chatDefaults }));

  const upsertExchangeRate = (rate: Omit<ExchangeRate, "id">) =>
    setState(s => {
      const existing = s.exchangeRates.find(item => item.currency === rate.currency && item.date === rate.date);
      const next=existing?{...rate,id:existing.id}:{...rate,id:crypto.randomUUID()};const state={...s,exchangeRates:existing?s.exchangeRates.map(item=>item.id===existing.id?next:item):[...s.exchangeRates,next]};return addAudit(state,"exchangeRate",next.id,existing?"update":"create",existing,next,"Изменение курса");
    });

  const deleteExchangeRate = (id: string) =>
    setState(s => ({ ...s, exchangeRates: s.exchangeRates.filter(rate => rate.id !== id) }));

  const setReserveAccountIds = (reserveAccountIds: string[]) =>
    setState(s => ({ ...s, reserveAccountIds }));

  const addForecast = (forecast: Omit<Forecast, "id">) => {const id=crypto.randomUUID();setState(s => {const created={...forecast,id};return addAudit({...s,forecasts:[created,...s.forecasts]},"forecast",created.id,"create",undefined,created)});return id};
  const updateForecast = (id:string,patch:Partial<Omit<Forecast,"id">>) => setState(s=>{const previous=s.forecasts.find(item=>item.id===id);if(!previous)return s;const next={...previous,...patch,id};return addAudit({...s,forecasts:s.forecasts.map(item=>item.id===id?next:item)},"forecast",id,"update",previous,next,"Изменение прогноза")});

  const resolveForecastOccurrence=(forecastId:string,occurrenceDate:string,action:"completed"|"skipped"|"postponed",actualAmount?:number,actualDate?:string)=>setState(s=>{const forecast=s.forecasts.find(item=>item.id===forecastId);const existing=forecast?.occurrenceActions?.find(item=>item.occurrenceDate===occurrenceDate);if(!forecast||(existing&&existing.action!=="postponed"))return s;let transactionId:string|undefined;let transactions=s.transactions;if(action==="completed"){const account=s.accounts.find(item=>item.id===forecast.accountId);if(!account)return s;const amount=actualAmount??forecast.amount;const date=actualDate??existing?.actualDate??occurrenceDate;const charge=forecastCharge(forecast,amount,account,date,s.exchangeRates,s.baseCurrency);if(!charge.ok)return s;transactionId=crypto.randomUUID();const transaction=normalizeTransaction({id:transactionId,type:forecast.type,amount:charge.accountAmount,baseAmount:charge.baseAmount,accountId:forecast.accountId,categoryId:forecast.categoryId,date,title:forecast.comment,comment:"Создано из повторяющегося прогноза",parts:[{id:`${transactionId}-part-1`,operationGroupId:transactionId,accountId:forecast.accountId,currency:account.currency,amount:charge.accountAmount,inputAmount:amount,inputCurrency:charge.currency,conversionRate:charge.sourceRate/charge.accountRate,exchangeRate:charge.accountRate,baseAmount:charge.baseAmount,direction:forecast.type==="income"?"in":"out"}]},s.accounts);transactions=[transaction,...transactions]}
    const decision={id:existing?.id??crypto.randomUUID(),occurrenceDate,action,actualAmount,actualDate:actualDate??existing?.actualDate,transactionId,createdAt:new Date().toISOString()};const next={...forecast,occurrenceActions:[...(forecast.occurrenceActions??[]).filter(item=>item.occurrenceDate!==occurrenceDate),decision]};return addAudit({...s,transactions,forecasts:s.forecasts.map(item=>item.id===forecastId?next:item)},"forecast",forecastId,"update",forecast,next,action==="completed"?"Создана фактическая операция":action==="postponed"?"Событие перенесено":"Событие пропущено")});

  const deleteForecast = (id: string) =>
    setState(s => ({ ...s, forecasts: s.forecasts.filter(forecast => forecast.id !== id) }));

  const setSubscriptionStatus=(id:string,subscriptionStatus:"active"|"paused"|"cancelled")=>setState(s=>{const previous=s.forecasts.find(item=>item.id===id);const next=previous?{...previous,subscriptionStatus}:undefined;return next?addAudit({...s,forecasts:s.forecasts.map(item=>item.id===id?next:item)},"forecast",id,"update",previous,next,"Изменение статуса подписки"):s});

  const addProduct = (product: Omit<FinancialProduct, "id">) =>
    setState(s => {
      const productId = crypto.randomUUID();
      const transactionId = crypto.randomUUID();
      const account = s.accounts.find(item => item.id === product.accountId);
      if (!account) return s;
      const exchangeRate = rateToRub(account.currency, product.startDate, s.exchangeRates) ?? 1;
      const direction = product.type === "loan" ? "in" as const : "out" as const;
      const transaction: Transaction = { id: transactionId, type: "transfer", amount: product.principal, baseAmount: product.principal * exchangeRate, accountId: account.id, title: product.type === "loan" ? `Получение кредита: ${product.name}` : `Открытие вклада: ${product.name}`, date: product.startDate, comment: "Создано банковским продуктом", parts: [{ id: crypto.randomUUID(), operationGroupId: transactionId, accountId: account.id, currency: account.currency, amount: product.principal, inputAmount: product.principal, inputCurrency: product.currency, conversionRate: 1, exchangeRate, baseAmount: product.principal * exchangeRate, direction }] };
      const created={...product,id:productId,openingTransactionId:transactionId,events:[]};return addAudit({ ...s, products: [created, ...s.products], transactions: [transaction, ...s.transactions] },"product",productId,"create",undefined,created);
    });

  // active -> deleted: keep a reversible product snapshot and deactivate only its stable linked operations.
  const deleteProduct = (id: string, reason = "Удалено пользователем") =>
    setState(s=>{const previous=s.products.find(p=>p.id===id);if(!previous)return s;const cancellation=cancellationInfo(reason),linked=new Set(productTransactionIds(previous)),changed=deactivateLinkedTransactions(s.transactions,linked,cancellation);const next={...previous,archived:true,archivedAt:new Date().toISOString(),recordStatus:"deleted" as const,cancellation:undefined,deactivatedTransactionStates:changed.previous};return addAudit({...s,products:s.products.map(p=>p.id===id?next:p),transactions:changed.transactions},"product",id,"delete",previous,next,reason)});

  const permanentlyDeleteProduct=(id:string)=>{
    const product=currentState.current.products.find(item=>item.id===id);
    if(!product||product.recordStatus!=="deleted")return{ok:false as const,error:"Сначала переместите продукт в удалённые."};
    setState(s=>{const previous=s.products.find(item=>item.id===id);if(!previous)return s;const linked=new Set(productTransactionIds(previous));return {...s,products:s.products.filter(item=>item.id!==id),transactions:s.transactions.filter(item=>!linked.has(item.id)),auditEvents:(s.auditEvents??[]).filter(item=>!(item.entityType==="product"&&item.entityId===id)&&!(item.entityType==="transaction"&&linked.has(item.entityId)))};});
    return{ok:true as const};
  };

  const archiveProduct = (id: string, archived: boolean) =>
    setState(s=>{const previous=s.products.find(p=>p.id===id);if(!previous)return s;if(!archived&&previous.recordStatus==="deleted"){const next={...previous,archived:true,archivedAt:previous.archivedAt??new Date().toISOString(),recordStatus:"archived" as const,deactivatedTransactionStates:undefined};return addAudit({...s,products:s.products.map(p=>p.id===id?next:p),transactions:restoreLinkedTransactions(s.transactions,previous.deactivatedTransactionStates)},"product",id,"restore",previous,next,"Восстановлен в архив вместе со связанными операциями")}const next={...previous,archived,recordStatus:archived?"archived" as const:"active" as const,archivedAt:archived?new Date().toISOString():undefined};return addAudit({...s,products:s.products.map(p=>p.id===id?next:p)},"product",id,archived?"archive":"restore",previous,next)});

  const addProductTermsChange = (productId: string, patch: ProductTermsPatch, effectiveFrom: string) => {
    const product = currentState.current.products.find(item => item.id === productId);
    if (!product || !isCalendarDate(effectiveFrom)) return { ok: false as const, error: "Укажите корректную дату применения" };
    const clean = nonEmptyProductTermsPatch(patch, product.type);
    const error = validateProductTermsPatch(product, clean);
    if (error) return { ok: false as const, error };
    if (clean.accountId && !currentState.current.accounts.some(account => account.id === clean.accountId && account.currency === (clean.currency ?? product.currency))) return { ok: false as const, error: "Выберите существующий счёт в валюте продукта" };
    const created: ProductTermsChange = { id: crypto.randomUUID(), productId, effectiveFrom, createdAt: new Date().toISOString(), patch: clean, source: "user",status:effectiveFrom>todayDateOnly()?"scheduled":"active" };
    setState(s => { const before=s.products.find(item=>item.id===productId); const next=before?{...before,termsChanges:[...(before.termsChanges??[]),created]}:undefined; return next?addAudit({...s,products:s.products.map(item=>item.id===productId?next:item)},"product",productId,"update",before,next,"Изменение условий продукта"):s; });
    return { ok: true as const, change: created };
  };

  const cancelFutureProductTermsChange = (productId: string, changeId: string, today = todayDateOnly()) => {
    const product = currentState.current.products.find(item=>item.id===productId); const change=product?.termsChanges?.find(item=>item.id===changeId);
    if (!product || !change || change.effectiveFrom <= today || change.cancelledAt) return { ok: false as const, error: "Можно отменить только будущее изменение" };
    setState(s=>{const before=s.products.find(item=>item.id===productId);const next=before?{...before,termsChanges:(before.termsChanges??[]).map(item=>item.id===changeId?{...item,status:"cancelled" as const,cancelledAt:new Date().toISOString(),updatedAt:new Date().toISOString()}:item)}:undefined;return next?addAudit({...s,products:s.products.map(item=>item.id===productId?next:item)},"product",productId,"update",before,next,"Отмена будущего изменения условий"):s});
    return { ok: true as const };
  };

  const addProductEvent = (productId: string, event: Omit<FinancialProductEvent, "id" | "transactionId" | "interestTransactionId">) =>
    setState(s => {
      const product=s.products.find(item=>item.id===productId);const account=s.accounts.find(item=>item.id===(event.accountId??product?.accountId));if(!product)return s;
      const created:Transaction[]=[];let transactionId:string|undefined;let interestTransactionId:string|undefined;
      if(event.type!=="deposit_interest"&&account){const exchangeRate=rateToRub(account.currency,event.date,s.exchangeRates)??1;const principal=event.type==="deposit_contribution"?event.amount:event.principalAmount;if(principal>0){transactionId=crypto.randomUUID();created.push({id:transactionId,type:"transfer",amount:principal,baseAmount:principal*exchangeRate,accountId:account.id,title:event.type==="deposit_contribution"?`Пополнение вклада: ${product.name}`:event.type==="early_repayment"?`Досрочное погашение: ${product.name}`:`Тело платежа: ${product.name}`,date:event.date,comment:event.comment??"Создано банковским продуктом",parts:[{id:crypto.randomUUID(),operationGroupId:transactionId,accountId:account.id,currency:account.currency,amount:principal,inputAmount:principal,inputCurrency:product.currency,conversionRate:1,exchangeRate,baseAmount:principal*exchangeRate,direction:"out"}]});}if(event.interestAmount>0){interestTransactionId=crypto.randomUUID();created.push({id:interestTransactionId,type:"expense",amount:event.interestAmount,baseAmount:event.interestAmount*exchangeRate,accountId:account.id,title:`Проценты по кредиту: ${product.name}`,date:event.date,comment:event.comment??"Создано банковским продуктом",parts:[{id:crypto.randomUUID(),operationGroupId:interestTransactionId,accountId:account.id,currency:account.currency,amount:event.interestAmount,inputAmount:event.interestAmount,inputCurrency:product.currency,conversionRate:1,exchangeRate,baseAmount:event.interestAmount*exchangeRate,direction:"out"}]});}}
      const saved={...event,id:crypto.randomUUID(),transactionId,interestTransactionId};return{...s,products:s.products.map(item=>item.id===productId?{...item,events:[...(item.events??[]),saved]}:item),transactions:[...created,...s.transactions]};
    });

  const addInvestmentAsset = (asset: Omit<InvestmentAsset, "id" | "status">) => {
    const id = crypto.randomUUID();
    setState(s => {const created={...asset,id,status:"open" as const};return addAudit({...s,portfolio:[created,...s.portfolio]},"investment",id,"create",undefined,created)});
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

  const updateInvestmentPrice = (id: string, price: Partial<InvestmentAsset>) =>
    setState(s=>{const previous=s.portfolio.find(a=>a.id===id);const next=previous?{...previous,...price}:undefined;return next?addAudit({...s,portfolio:s.portfolio.map(a=>a.id===id?next:a)},"investment",id,"update",previous,next,"Изменение текущей цены"):s});

  const deleteInvestmentAsset = (id: string, reason = "Отмена инвестиционной записи") =>
    setState(s=>{const previous=s.portfolio.find(a=>a.id===id);const next=previous?{...previous,recordStatus:"cancelled" as const,cancellation:cancellationInfo(reason)}:undefined;return next?addAudit({...s,portfolio:s.portfolio.map(a=>a.id===id?next:a)},"investment",id,"cancel",previous,next,reason):s});

  const upsertBudget = (budget: Omit<Budget, "id">) =>
    setState(s => {
      const old = s.budgets.find(b => b.categoryId === budget.categoryId && b.month === budget.month);
      const next={...budget,id:old?.id??crypto.randomUUID()};return addAudit({
        ...s,
        budgets: old?s.budgets.map(b=>b.id===old.id?next:b):[...s.budgets,next]
      },"budget",next.id,old?"update":"create",old,next,"Изменение бюджета");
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
    a.download = `finok-${todayDateOnly()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportBackup = () => {
    const backup=createBackup(state);const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json;charset=utf-8"});const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=`finok-backup-${todayDateOnly()}.json`;link.click();URL.revokeObjectURL(url);
  };

  const importBackup = (backup: FinanceBackup, mode: BackupMode) => {
    const safety=createBackup(state);let old:FinanceBackup[]=[];try{const parsed=JSON.parse(localStorage.getItem(LOCAL_BACKUPS_KEY)??"[]");if(Array.isArray(parsed))old=parsed}catch{old=[]}localStorage.setItem(LOCAL_BACKUPS_KEY,JSON.stringify([safety,...old].slice(0,3)));
    const next=normalizeState(mode==="replace"?backupToState(backup):mergeBackup(state,backup));setState(addAudit(next,"backup",backup.exportedAt,"import",undefined,{mode,exportedAt:backup.exportedAt},mode==="replace"?"Замена данных":"Объединение данных"));
  };
  const importTransactions=(plan:TransactionImportPlan)=>{
    const safety=createBackup(currentState.current);let old:FinanceBackup[]=[];try{const parsed=JSON.parse(localStorage.getItem(LOCAL_BACKUPS_KEY)??"[]");if(Array.isArray(parsed))old=parsed}catch{old=[]}localStorage.setItem(LOCAL_BACKUPS_KEY,JSON.stringify([safety,...old].slice(0,3)));
    if(plan.importMeta)localStorage.setItem(`finok-import-backup:${plan.importMeta.batchId}`,JSON.stringify(safety));
    setState(s=>{const started=performance.now();let next=applyTransactionImport(s,plan);const writeMs=performance.now()-started;if(plan.importMeta?.performance)next={...next,importBatches:(next.importBatches??[]).map(batch=>batch.id===plan.importMeta?.batchId?{...batch,performance:{...plan.importMeta!.performance!,writeMs,totalMs:plan.importMeta!.performance!.totalMs+writeMs}}:batch)};return addAudit(next,"transactionImport",crypto.randomUUID(),"import",undefined,{operations:plan.transactions.length,adjustments:plan.adjustments.length,accounts:plan.accounts.length,accountUpdates:plan.accountUpdates?.length??0,categories:plan.categories.length,categoryUpdates:plan.categoryUpdates?.length??0,recognized:plan.recognizedRows,skipped:plan.issues.length,duplicates:plan.duplicates},"Импорт операций из CSV/TSV")});markPwaValueAchieved()
  };

  const commitSmartImport=(preview:SmartImportPreview)=>{
    const current=currentState.current;
    const backup=createBackup(current);
    const backupKey=`finok-import-backup:${preview.batchId}`;
    localStorage.setItem(backupKey,JSON.stringify(backup));
    const result=new DefaultImportCommitService().commit(current,preview);
    if(result.ok){setState(normalizeState(result.state));markPwaValueAchieved()}
    else localStorage.removeItem(backupKey);
    return result;
  };

  const rollbackSmartImport=(batchId:string)=>{
    const current=currentState.current;const batch=(current.importBatches??[]).find(item=>item.id===batchId&&item.status==="completed");
    if(batch){try{const raw=localStorage.getItem(batch.backupKey);if(raw){const backup=JSON.parse(raw) as FinanceBackup;const validation=validateBackup(backup);if(validation.ok){const affected=(current.importBatches??[]).filter(item=>item.status==="completed"&&item.createdAt>=batch.createdAt);const affectedIds=new Set(affected.map(item=>item.id));const restored=backupToState(backup);const rolledAt=new Date().toISOString();const log=(current.importBatches??[]).map(item=>affectedIds.has(item.id)?{...item,status:"rolled_back" as const,rolledBackAt:rolledAt,rolledBackWithBatchIds:[...affectedIds]}:item);const existing=new Set(log.map(item=>item.id));const importBatches=[...log,...(restored.importBatches??[]).filter(item=>!existing.has(item.id))];const next=addAudit({...restored,importBatches},"importBatch",batchId,"cancel",undefined,{restoredFrom:batch.backupKey,affected:[...affectedIds]},"Восстановлено полное состояние до импорта");setState(normalizeState(next));return{ok:true as const,state:next,batchId}}}}catch{/* entity rollback remains a safe fallback */}}
    const result=new DefaultImportRollbackService().rollback(currentState.current,batchId);
    if(result.ok)setState(normalizeState(result.state));
    return result;
  };

  const clearFinancialData = async () => {
    localStorage.removeItem(LOCAL_BACKUPS_KEY);
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter(key => key.startsWith("finok-")).map(key => caches.delete(key)));
    }
    setState(s => ({
      ...s,
      accounts: [],
      transactions: [],
      budgets: [],
      forecasts: [],
      products: [],
      portfolio: [],
      goals: [],
      reserveAccountIds: [],
      auditEvents: [],
      adjustments: [],
      reconciliations: [],
      scenarios: []
      ,financialScenarios: []
      ,events: []
      ,chatMessages: []
      ,importBatches: []
      ,localPatterns: []
      ,categoryLearning: []
      ,operationDrafts: []
      ,seenDigestItemIds: []
      ,lastDigestViewedAt: undefined
    }));
  };
  const clearSelectedUserData=(kinds:UserDataKind[])=>setState(current=>clearUserData(current,kinds));

  const setChatMessages = (messages: NonNullable<FinanceState["chatMessages"]> | ((current: NonNullable<FinanceState["chatMessages"]>) => NonNullable<FinanceState["chatMessages"]>)) =>
    setState(s => ({ ...s, chatMessages: typeof messages === "function" ? messages(s.chatMessages??[]) : messages }));
  const deleteChatMessage = (id:string) => setState(s=>({...s,chatMessages:(s.chatMessages??[]).filter(item=>item.id!==id)}));
  const clearChatMessages = () => setState(s=>({...s,chatMessages:[]}));
  const startUserMode = () => setState(s=>({...s,stateSchemaVersion:12,dataMode:"user",onboardingCompleted:true}));
  const startDemoMode = () => setState(normalizeState(seedState));
  const leaveDemoMode = () => setState(normalizeState({...emptyState,dataMode:"user",onboardingCompleted:true}));

  return {
    state,
    ready,
    syncStatus,
    syncKey,
    configureSync,
    syncNow,
    balances,
    accountBalanceAt,
    ledgerEntries,
    addTransaction,
    suggestCategorizationRule,
    saveOperationDraft,
    updateOperationDraft,
    discardOperationDraft,
    mergeOperationDrafts,
    convertOperationDraft,
    setDraftReminderDays,
    markChangeDigestItemsSeen,
    markChangeDigestViewed,
    updateChangeDigestPreferences,
    digestSinceAt,
    deleteTransaction,
    archiveTransaction,
    permanentlyDeleteTransaction,
    refundTransaction,
    updateTransaction,
    updateForecastOccurrence,
    addAccount,
    updateAccount,
    saveAccountEditor,
    archiveAccount,
    updateAccountInitialBalance,
    reconcileAccount,
    deleteAccount,
    permanentlyDeleteAccount,
    setSimplifiedAccountTypes,
    addAccountTypeDefinition,
    updateAccountTypeDefinition,
    moveAccountTypeDefinition,
    deleteAccountTypeDefinition,
    reassignAccountTypeDefinition,
    addAccountTermsChange,
    cancelFutureAccountTermsChange,
    updateFutureAccountTermsChange,
    addCategory,
    updateCategory,
    archiveCategory,
    permanentlyDeleteCategory,
    mergeCategory,
    moveCategory,
    reorderCategories,
    upsertCategorizationRule,
    deleteCategorizationRule,
    applyCategorizationRuleToHistory,
    setCategoryExpenseKind,
    addEvent,
    updateEvent,
    archiveEvent,
    deleteEvent,
    setEventAccountingMode,
    resolveReviewQueue,
    setNotificationPreferences,
    setProductNotificationPreferences,
    setTransactionEvent,
    addGoal,
    setGoalSavedAmount,
    deleteGoal,
    addScenario,
    deleteScenario,
    saveFinancialScenario,
    discardFinancialScenario,
    setDashboardWidgetVisible,
    showAllDashboardWidgets,
    setShowArchivedData,
    setAccountRecentOperationsLimit,
    setBaseCurrency,
    setChatDefaults,
    upsertExchangeRate,
    deleteExchangeRate,
    setReserveAccountIds,
    addForecast,
    updateForecast,
    resolveForecastOccurrence,
    deleteForecast,
    setSubscriptionStatus,
    addProduct,
    deleteProduct,
    permanentlyDeleteProduct,
    archiveProduct,
    addProductTermsChange,
    cancelFutureProductTermsChange,
    addProductEvent,
    addInvestmentAsset,
    sellInvestmentAsset,
    updateInvestmentPrice,
    deleteInvestmentAsset,
    upsertBudget,
    exportCsv,
    exportBackup,
    importBackup
    ,importTransactions
    ,learnCategoryMapping
    ,commitSmartImport
    ,rollbackSmartImport
    ,clearFinancialData,clearSelectedUserData
    ,setChatMessages
    ,deleteChatMessage
    ,clearChatMessages
    ,startUserMode,startDemoMode,leaveDemoMode
    ,addDashboardSection,renameDashboardSection,moveDashboardSectionBy,removeDashboardSection,updateDashboardSectionWidgets,setCalendarSettings
  };
}

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function normalizePersistedStateWithSafety(state:FinanceState):FinanceState{
  if((state.stateSchemaVersion??0)<7&&typeof window!=="undefined"&&!localStorage.getItem(ACCOUNT_TERMS_V7_BACKUP_KEY)){
    try{
      const safety=createBackup(state);let previous:FinanceBackup[]=[];
      const parsed=JSON.parse(localStorage.getItem(LOCAL_BACKUPS_KEY)??"[]");if(Array.isArray(parsed))previous=parsed;
      localStorage.setItem(LOCAL_BACKUPS_KEY,JSON.stringify([safety,...previous].slice(0,3)));
      localStorage.setItem(ACCOUNT_TERMS_V7_BACKUP_KEY,safety.exportedAt);
    }catch(error){console.error("Не удалось создать safety backup перед миграцией условий счетов",error)}
  }
  if((state.stateSchemaVersion??0)<8&&typeof window!=="undefined"&&!localStorage.getItem(DRAFTS_V8_BACKUP_KEY)){
    try{const safety=createBackup(state);let previous:FinanceBackup[]=[];const parsed=JSON.parse(localStorage.getItem(LOCAL_BACKUPS_KEY)??"[]");if(Array.isArray(parsed))previous=parsed;localStorage.setItem(LOCAL_BACKUPS_KEY,JSON.stringify([safety,...previous].slice(0,3)));localStorage.setItem(DRAFTS_V8_BACKUP_KEY,safety.exportedAt)}catch(error){console.error("Не удалось создать safety backup перед миграцией черновиков",error)}
  }
  if((state.stateSchemaVersion??0)<9&&typeof window!=="undefined"&&!localStorage.getItem(DIGEST_V9_BACKUP_KEY)){
    try{const safety=createBackup(state);let previous:FinanceBackup[]=[];const parsed=JSON.parse(localStorage.getItem(LOCAL_BACKUPS_KEY)??"[]");if(Array.isArray(parsed))previous=parsed;localStorage.setItem(LOCAL_BACKUPS_KEY,JSON.stringify([safety,...previous].slice(0,3)));localStorage.setItem(DIGEST_V9_BACKUP_KEY,safety.exportedAt)}catch(error){console.error("Не удалось создать safety backup перед миграцией отчёта изменений",error)}
  }
  if((state.stateSchemaVersion??0)<10&&typeof window!=="undefined"&&!localStorage.getItem(SCENARIOS_V10_BACKUP_KEY)){
    try{const safety=createBackup(state);let previous:FinanceBackup[]=[];const parsed=JSON.parse(localStorage.getItem(LOCAL_BACKUPS_KEY)??"[]");if(Array.isArray(parsed))previous=parsed;localStorage.setItem(LOCAL_BACKUPS_KEY,JSON.stringify([safety,...previous].slice(0,3)));localStorage.setItem(SCENARIOS_V10_BACKUP_KEY,safety.exportedAt)}catch(error){console.error("Не удалось создать safety backup перед миграцией финансовых сценариев",error)}
  }
  if((state.stateSchemaVersion??0)<11&&typeof window!=="undefined"&&!localStorage.getItem(OCCURRENCE_LINKS_V11_BACKUP_KEY)){
    try{const safety=createBackup(state);let previous:FinanceBackup[]=[];const parsed=JSON.parse(localStorage.getItem(LOCAL_BACKUPS_KEY)??"[]");if(Array.isArray(parsed))previous=parsed;localStorage.setItem(LOCAL_BACKUPS_KEY,JSON.stringify([safety,...previous].slice(0,3)));localStorage.setItem(OCCURRENCE_LINKS_V11_BACKUP_KEY,safety.exportedAt)}catch(error){console.error("Не удалось создать safety backup перед миграцией связей прогноза",error)}
  }
  if((state.stateSchemaVersion??0)<12&&typeof window!=="undefined"&&!localStorage.getItem(CREDIT_CARD_V12_BACKUP_KEY)){
    try{const safety=createBackup(state);let previous:FinanceBackup[]=[];const parsed=JSON.parse(localStorage.getItem(LOCAL_BACKUPS_KEY)??"[]");if(Array.isArray(parsed))previous=parsed;localStorage.setItem(LOCAL_BACKUPS_KEY,JSON.stringify([safety,...previous].slice(0,3)));localStorage.setItem(CREDIT_CARD_V12_BACKUP_KEY,safety.exportedAt)}catch(error){console.error("Не удалось создать safety backup перед миграцией кредитных карт",error)}
  }
  if((state.stateSchemaVersion??0)<13&&typeof window!=="undefined"&&!localStorage.getItem(CATEGORY_HIERARCHY_V13_BACKUP_KEY)){
    try{const safety=createBackup(state);let previous:FinanceBackup[]=[];const parsed=JSON.parse(localStorage.getItem(LOCAL_BACKUPS_KEY)??"[]");if(Array.isArray(parsed))previous=parsed;localStorage.setItem(LOCAL_BACKUPS_KEY,JSON.stringify([safety,...previous].slice(0,3)));localStorage.setItem(CATEGORY_HIERARCHY_V13_BACKUP_KEY,safety.exportedAt)}catch(error){console.error("Не удалось создать safety backup перед миграцией иерархии категорий",error)}
  }
  return normalizeState(state);
}

function normalizeState(state: Partial<FinanceState>): FinanceState {
  const accounts = (state.accounts ?? []).map(account => migrateAccount({
    ...account,
    type: account.type ?? accountTypeFromIcon(account.icon),
    recordStatus:account.recordStatus ?? (account.archived ? "archived" : "active")
  }));
  const events=(state.events??[]).map(event=>({...event,status:event.status??"active" as const}));
  const eventIds=new Set(events.map(event=>event.id));

  return {
    stateSchemaVersion: 13,
    dataMode: state.dataMode ?? "user",
    onboardingCompleted: state.onboardingCompleted ?? true,
    accounts,
    accountTypeDefinitions:normalizeAccountTypeDefinitions(state.accountTypeDefinitions),
    simplifiedAccountTypes:state.simplifiedAccountTypes??false,
    categories: normalizeCategoryHierarchy((state.categories ?? emptyState.categories).map((category,index)=>({...category,icon:category.icon||defaultCategoryIcon(category.type),color:category.color??defaultCategoryColor(category.type,index),order:category.order??index,archived:category.archived??false}))),
    transactions: (state.transactions ?? []).map(tx => {const normalized=normalizeTransaction(tx,accounts);return normalized.eventId&&(!eventIds.has(normalized.eventId)||(normalized.type!=="income"&&normalized.type!=="expense"))?{...normalized,eventId:undefined}:normalized}),
    budgets: state.budgets ?? [],
    forecasts: state.forecasts ?? [],
    products: (state.products ?? []).map(product => ({ ...product, capitalization: product.capitalization ?? "capitalized", events: product.events ?? [], termsChanges:(product.termsChanges??[]).map(change=>({...change,status:change.status??(change.cancelledAt?"cancelled":change.effectiveFrom>todayDateOnly()?"scheduled":"active")})), recordStatus: product.recordStatus ?? (product.archived ? "archived" : "active") })),
    portfolio: (state.portfolio ?? []).map(normalizeInvestmentAsset),
    goals: state.goals ?? [],
    hiddenDashboardWidgets: state.hiddenDashboardWidgets ?? [],
    showArchivedData: state.showArchivedData ?? true,
    accountRecentOperationsLimit:Math.max(0,Math.min(10,Math.trunc(state.accountRecentOperationsLimit??3))),
    baseCurrency: state.baseCurrency ?? "RUB",
    exchangeRates: state.exchangeRates ?? [],
    reserveAccountIds: state.reserveAccountIds ?? [],
    auditEvents: state.auditEvents ?? [],
    adjustments: state.adjustments ?? [],
    reconciliations: state.reconciliations ?? [],
    categorizationRules: state.categorizationRules ?? [],
    scenarios: state.scenarios ?? [],
    financialScenarios:(state.financialScenarios??[]).filter(item=>item&&typeof item.id==="string"&&item.baselineSnapshot&&item.input).map(item=>({...item,status:item.status??"saved",updatedAt:item.updatedAt??item.createdAt})),
    chatMessages: (state.chatMessages ?? []).map(item=>({...item,createdAt:item.createdAt??new Date().toISOString()})),
    chatDefaults: {
      accountId: accounts.some(item=>item.id===state.chatDefaults?.accountId&&!item.archived) ? state.chatDefaults?.accountId : undefined,
      currency: state.chatDefaults?.currency ?? state.baseCurrency ?? "RUB",
      mode: state.chatDefaults?.mode??"auto"
    },
    events,
    eventAccountingMode:state.eventAccountingMode??"by_operations",
    dashboardSections:normalizeDashboardSections(state.dashboardSections),
    calendarSettings:normalizeCalendarSettings(state.calendarSettings)
    ,importBatches:state.importBatches??[]
    ,localPatterns:state.localPatterns??[]
    ,categoryLearning:state.categoryLearning??[]
    ,aiSettings:{plan:state.aiSettings?.plan??"free",localPatternLearning:state.aiSettings?.localPatternLearning??true,cloudProcessingConsent:state.aiSettings?.cloudProcessingConsent??false,monthlyReceiptLimit:state.aiSettings?.monthlyReceiptLimit}
    ,reviewItems:state.reviewItems??[]
    ,notificationPreferences:{...DEFAULT_NOTIFICATION_PREFERENCES,...state.notificationPreferences}
    ,productNotificationPreferences:state.productNotificationPreferences??{}
    ,operationDrafts:(state.operationDrafts??[]).map(draft=>normalizeOperationDraft(draft,accounts,state.baseCurrency??"RUB"))
    ,draftReminderDays:state.draftReminderDays===3?3:state.draftReminderDays===null?null:1
    ,lastDigestViewedAt:validIso(state.lastDigestViewedAt)?state.lastDigestViewedAt:undefined
    ,lastActiveAt:validIso(state.lastActiveAt)?state.lastActiveAt:undefined
    ,seenDigestItemIds:Array.isArray(state.seenDigestItemIds)?state.seenDigestItemIds.filter((value):value is string=>typeof value==="string").slice(-2000):[]
    ,digestReadAt:Object.fromEntries(Object.entries(state.digestReadAt??{}).filter(([id,value])=>typeof id==="string"&&typeof value==="string"&&Date.parse(value)>=Date.now()-7*24*60*60*1000))
    ,changeDigestPreferences:{...DEFAULT_CHANGE_DIGEST_PREFERENCES,...state.changeDigestPreferences,minimumAmount:Number.isFinite(state.changeDigestPreferences?.minimumAmount)?Math.max(0,state.changeDigestPreferences!.minimumAmount):DEFAULT_CHANGE_DIGEST_PREFERENCES.minimumAmount,hiddenAccountIds:(state.changeDigestPreferences?.hiddenAccountIds??[]).filter(id=>accounts.some(account=>account.id===id))}
  };
}

function validIso(value:unknown):value is string{return typeof value==="string"&&!Number.isNaN(Date.parse(value))}
function cloneFinancialScenario<T extends FinancialScenario>(scenario:T):T{return structuredClone(scenario)}

function normalizeTransaction(tx: Transaction, accounts: Account[]): Transaction {
  if (tx.parts?.length) {
    const normalized={
      ...tx,
      recordStatus: tx.recordStatus ?? "active",
      baseAmount: tx.baseAmount ?? tx.parts
        .filter(part => tx.type !== "transfer" || part.direction === "out")
        .reduce((sum, part) => sum + Math.abs(part.baseAmount), 0),
      parts: tx.parts.map(part => ({
        ...part,
        operationGroupId: part.operationGroupId ?? tx.id
      })),
      allocations: tx.allocations?.map(allocation=>({...allocation,exchangeRate:allocation.exchangeRate??1,baseAmount:allocation.baseAmount??allocation.amount}))
    };
    return {...normalized,cashWithdrawal:isCreditCardCashWithdrawal(normalized,accounts)};
  }

  const normalized={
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
        direction: tx.type === "income" || tx.type === "reimbursement" ? "in" as const : "out" as const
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
  return {...normalized,cashWithdrawal:isCreditCardCashWithdrawal(normalized,accounts)};
}

/** Applies a dated recurring-rule patch to its already confirmed source transaction. */
function patchConfirmedForecastTransaction(transaction:Transaction,patch:ForecastOccurrencePatch,accounts:Account[]):Transaction{
  const nextType=patch.type??transaction.type;
  const previousAmount=transaction.amount||1;
  const ratio=patch.amount===undefined?1:patch.amount/previousAmount;
  const nextAccountId=patch.accountId??transaction.accountId;
  const account=accounts.find(item=>item.id===nextAccountId);
  const next:Transaction={...transaction,type:nextType,amount:patch.amount??transaction.amount,baseAmount:patch.amount===undefined?transaction.baseAmount:(transaction.baseAmount??transaction.amount)*ratio,accountId:nextAccountId,categoryId:patch.categoryId??transaction.categoryId,title:patch.comment??transaction.title,comment:patch.comment??transaction.comment,parts:transaction.parts?.map((part,index)=>index===0?{...part,accountId:nextAccountId,currency:account?.currency??part.currency,amount:part.amount*ratio,inputAmount:part.inputAmount===undefined?undefined:part.inputAmount*ratio,baseAmount:part.baseAmount*ratio,direction:nextType==="income"?"in":"out"}:{...part,amount:part.amount*ratio,inputAmount:part.inputAmount===undefined?undefined:part.inputAmount*ratio,baseAmount:part.baseAmount*ratio})};
  return normalizeTransaction(next,accounts);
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
    currentPriceChange:asset.currentPriceChange,exchangeId:asset.exchangeId,ticker:asset.ticker,isin:asset.isin,figi:asset.figi,providerInstrumentId:asset.providerInstrumentId,quoteProvider:asset.quoteProvider??"auto",quoteSource:asset.quoteSource,quoteError:asset.quoteError,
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
    purchaseDate: asset.purchaseDate ?? asset.date ?? todayDateOnly(),
    saleDate: asset.saleDate,
    status: asset.status ?? "open",
    comment: asset.comment,
    saleComment: asset.saleComment,
    recordStatus: asset.recordStatus ?? "active",
    cancellation: asset.cancellation
    ,importBatchId:asset.importBatchId
  };
}

function cancellationInfo(reason: string) {
  const now=new Date();return { id: crypto.randomUUID(), cancelledAt: now.toISOString(), effectiveDate: todayDateOnly(now), reason: reason.trim() || "Отмена пользователем" };
}

function addAudit(state: FinanceState, entityType: string, entityId: string, action: AuditAction, previousValue?: unknown, nextValue?: unknown, details?: string): FinanceState {
  return { ...state, auditEvents: [{ id: crypto.randomUUID(), entityType, entityId, action, previousValue, nextValue, createdAt: new Date().toISOString(), details }, ...(state.auditEvents ?? [])] };
}

function applyCategorizationRules<T extends Omit<Transaction,"id">>(transaction:T,state:FinanceState):T {return applyCategorizationRuleToNewTransaction(transaction,state.categorizationRules??[],state.accounts)}

function accountTypeFromIcon(icon: string): AccountType {
  if (icon === "💵") return "cash";
  if (icon === "💰") return "savings_account";
  if (icon === "🏦") return "deposit";
  if (icon === "📈") return "brokerage";
  return "debit_card";
}
