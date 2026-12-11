"use client";

import { FormEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Plus, Download, Trash2, WalletCards, SlidersHorizontal, SendHorizontal, Cloud, CloudOff, ArrowLeftRight, CalendarClock, ArrowLeft, ChevronRight, Mic, Square, LoaderCircle, Camera, Paperclip, Search, X, House, List, ListChecks, MoreHorizontal, Settings, Bell } from "lucide-react";
import { useFinance } from "@/hooks/useFinance";
import { applyEventAccounting, expenseCompensationSummary, formatCompactMoney, formatMoney, investmentPurchaseDebit, investmentSaleCredit, isActiveAnalyticsTransaction, isEffectiveOperation, isPlannedOperation, netExpenseTransactions, transactionBaseAmount, transactionScopedBaseAmount } from "@/lib/money";
import { TransactionForm } from "@/components/TransactionForm";
import { TransactionEditor } from "@/components/TransactionEditor";
import { Analytics } from "@/components/Analytics";
import { AccountForm, ACCOUNT_TYPES, type AccountFormInitialValues } from "@/components/AccountForm";
import { ForecastForm, repeatLabel } from "@/components/ForecastForm";
import { ProductForm, interestFrequencyLabel, productTypeLabel } from "@/components/ProductForm";
import { PortfolioPurchaseForm, portfolioAssetIcon, portfolioAssetTypeLabel } from "@/components/PortfolioPurchaseForm";
import { PortfolioSaleForm } from "@/components/PortfolioSaleForm";
import { PortfolioPriceForm } from "@/components/PortfolioPriceForm";
import { BudgetHistoryChart, OverviewInsights } from "@/components/OverviewInsights";
import { AccountSettings, AccountTypeSettings, OverviewSettings } from "@/components/SettingsPanel";
import { PortfolioOverview } from "@/components/PortfolioOverview";
import { AdvancedAnalytics, DepositGrowthChart, ForecastBalanceChart } from "@/components/AdvancedAnalytics";
import { CurrencySettings } from "@/components/CurrencySettings";
import { CurrencyAnalytics } from "@/components/CurrencyAnalytics";
import { ProductEventForm } from "@/components/ProductEventForm";
import { ProductTermsForm } from "@/components/ProductTermsForm";
import { BackupPanel } from "@/components/BackupPanel";
import { ActualDepositChart, AggregateDepositGrowthChart, LoanRepaymentChart } from "@/components/ProductAnalytics";
import { CategoryArchive, CategoryManager, CategoryOrderManager, CategorizationRuleManager } from "@/components/CategoryManager";
import { AssistantRules } from "@/components/AssistantRules";
import { FinancialPlanning } from "@/components/FinancialPlanning";
import { OverviewMobileControls } from "@/components/OverviewMobileControls";
import { MobileSettings } from "@/components/MobileSettings";
import { calculateProductValue, isActiveProduct } from "@/lib/productMath";
import { productTermsChangeSummary, productTermsDisplayStatus, resolveProductTermsAtDate } from "@/lib/productTerms";
import { accountTermsChangeSummary, accountTermsDisplayStatus, resolveAccountTermsAtDate } from "@/lib/accountTerms";
import {creditCardSnapshot, creditWarnings, generatePlannedPayments, getGracePeriodState, installmentWarning, loanPaymentPreview, withdrawalUsage} from "@/lib/creditMath";
import {generateFinancialEvents, unifiedFinancialEvents} from "@/lib/financialEvents";
import {generateInAppNotifications} from "@/lib/financialNotifications";
import {reviewSummary} from "@/lib/reviewQueue";
import { convertCurrency, SUPPORTED_CURRENCIES } from "@/lib/currency";
import { forecastAmountInCurrency, forecastCurrency } from "@/lib/forecastCurrency";
import { Account, AccountReconciliation, AuditEvent, CategorizationRule, Category, CategoryLearningRule, ChatMessage, DashboardWidgetId, FinancialProduct, FinancialProductType, FinancialScenario, Forecast, InterestFrequency, InvestmentAsset, PortfolioAssetType, ScenarioInput, Transaction, TransactionType } from "@/lib/types";
import { PendingOperation, PendingOperationFields } from "@/types/operations";
import { parseChatOperationBatchMessage, parseChatOperationMessage } from "@/services/chatOperationParser";
import { CategoryMatcher } from "@/services/categoryMatcher";
import { draftFromPendingOperation, mergePendingOperation } from "@/services/pendingOperationService";
import { MISSING_FIELD_LABELS } from "@/services/operationValidator";
import { commitPendingOperation } from "@/services/operationCommitService";
import { parseWithAi } from "@/services/aiChatService";
import { chooseChatRoute, type ChatRoute } from "@/services/chatRouting";
import { parseReceiptDraft } from "@/services/receiptService";
import { applyCategorizationRulesToReceiptDraft, findReceiptDuplicate, receiptSourceHash, type ReceiptDraft } from "@/lib/receiptDraft";
import { loadChatImagePreview, removeChatImagePreview, saveChatImagePreview } from "@/lib/chatImageStore";
import { ChatEntityCommand, commandSummary, parseEntityCommand } from "@/services/chatEntityCommands";
import { EventManager } from "@/components/EventManager";
import { canonicalAccountType, creditAccountBalancePresentation, definitionForAccount, isCreditAccount, isLiquidAccount } from "@/lib/accountTypes";
import { TransactionImportPanel } from "@/components/TransactionImportPanel";
import { SmartImportWizard } from "@/components/SmartImportWizard";
import { useMarketQuotes } from "@/hooks/useMarketQuotes";
import { exchangeName } from "@/lib/quotes";
import { userDataCounts } from "@/lib/dataCleanup";
import { useUnsavedForm } from "@/hooks/useUnsavedForm";
import { BottomSheet } from "@/components/BottomSheet";
import {MobileSheet, ModalScrollLock} from "@/components/MobileSheet";
import {FinokDateField,FinokDateWheelPicker} from "@/components/FinokDateWheelPicker";
import { useEdgeSwipeBack } from "@/hooks/useEdgeSwipeBack";
import { CashCatIcon } from "@/components/CashCatIcon";
import { OperationDrafts } from "@/components/OperationDrafts";
import {ChangeDigest} from "@/components/ChangeDigest";
import {generateChangeDigest,unreadActiveChangeDigest} from "@/lib/changeDigest";
import {forecastMonthlyAmount,forecastOccurrences} from "@/lib/forecastOccurrences";
import {forecastCashFlows} from "@/lib/forecastProjection";
import {compactText} from "@/lib/compactText";
import {buildScenarioBaseline,createFinancialScenario,parseFinancialScenarioMessage,recalculateFinancialScenario} from "@/lib/financialScenarios";
import {FinancialScenarioCard} from "@/components/FinancialScenarioCard";
import { ChatTimeline } from "@/components/ChatTimeline";
import {PushNotificationControl} from "@/components/PushNotificationControl";
import {todayDateOnly} from "@/lib/dateOnly";
import {visibleOperationDrafts} from "@/lib/operationDrafts";
import {getCombinedAccountHistory} from "@/lib/accountHistory";
import {parseFinOKDeepLink} from "@/lib/finokDeepLinks";
import {finokApiUrl} from "@/lib/apiUrl";
import {useIOSDeepLinks,useIOSWidgetSync} from "@/hooks/useIOSWidgets";

const ALL_DASHBOARD_WIDGETS: DashboardWidgetId[] = ["categories", "cashflow", "expenseKinds", "investments", "goals", "budget", "savingsRate", "budgetForecast", "budgetPace", "calendar", "weekday", "categoryStats", "expenseChange", "fixedRatio", "anomalies", "netWorth", "currencyAllocation", "capitalStructure", "runway", "currencyEffect"];
type PrimaryTab="today"|"operations"|"plan"|"money"|"more";

function TodayNotificationButton({state,balances,sinceAt,onClick}:{state:ReturnType<typeof useFinance>["state"];balances:Record<string,number>;sinceAt?:string;onClick:()=>void}){
  const today=todayDateOnly();
  const sevenDaysAgo=new Date(Date.now()-7*24*60*60*1000).toISOString();const count=unreadActiveChangeDigest(generateChangeDigest(state,{since:sevenDaysAgo,today,balances,preferences:state.changeDigestPreferences}),state.digestReadAt,new Date().toISOString()).length;
  return <button type="button" className="today-notification-button" aria-label={count?`Уведомления: ${count}`:"Уведомления"} onClick={onClick}><Bell size={19}/>{count>0&&<b>{count>99?"99+":count}</b>}</button>
}

export default function Home() {
  const finance = useFinance();
  const marketQuotes=useMarketQuotes(finance.state.portfolio,finance.updateInvestmentPrice);
  const [showTransactionForm, setShowTransactionForm] = useState(false);
  const [moneyView,setMoneyView]=useState<"accounts"|"debts"|"deposits"|"investments"|"archive">("accounts");
  const [nativeAccountId,setNativeAccountId]=useState<string|null>(null);
  const [planView,setPlanView]=useState<"subscriptions"|"goals"|"forecast">("forecast");
  const [planFullEventsOpen,setPlanFullEventsOpen]=useState(false);
  const [moreTarget,setMoreTarget]=useState<SettingsSection|null>(null);
  const [assistantIntent,setAssistantIntent]=useState<"text"|"receipt"|undefined>();
  const [assistantRuleDraft,setAssistantRuleDraft]=useState<Partial<Pick<CategorizationRule,"text"|"categoryId">>|undefined>();
  const [initialEventId,setInitialEventId]=useState<string|undefined>();
  const [quickTransaction,setQuickTransaction]=useState<{accountId:string;type:"income"|"expense"|"transfer"}|null>(null);
  const [editingTransactionId, setEditingTransactionId] = useState<string | null>(null);
  const [notificationsOpen,setNotificationsOpen]=useState(false);
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [accountFormInitialDefinitionId,setAccountFormInitialDefinitionId]=useState<string>();
  const [accountFormInitialValues,setAccountFormInitialValues]=useState<AccountFormInitialValues>();
  const openAccountForm=(definitionId?:string,initialValues?:AccountFormInitialValues)=>{setAccountFormInitialDefinitionId(definitionId);setAccountFormInitialValues(initialValues);setShowAccountForm(true)};
  const openLoanFromScenario=(scenario:FinancialScenario)=>{
    if(scenario.type!=="new_loan"||!scenario.result||!(scenario.status==="calculated"||scenario.status==="saved"))return;
    const currency=scenario.input.currency??scenario.baselineSnapshot.baseCurrency,amount=Math.max(0,scenario.input.amount??0),upfront=Math.max(0,scenario.input.upfrontPayment??0),principal=Math.max(0,amount-upfront);
    if(principal<=0)return;
    const commission=Math.max(0,scenario.input.commission??0),commissionLabel=scenario.input.commissionType==="percent"?`${commission}% от тела кредита`:formatMoney(commission,currency);
    const commissionNotice=commission>0?`Комиссия ${commissionLabel} учтена только в сценарном расчёте. Она не создастся отдельной операцией автоматически — проверьте договор и внесите её отдельно при необходимости.`:"Комиссия в сценарии принята равной нулю и не создаётся отдельной операцией автоматически.";
    setMoreTarget(null);setMoneyView("debts");setTab("money");
    openAccountForm("system:loan",{name:"Кредит по сценарию",currency,initialBalance:-principal,comment:`Создано из сценария Кэша. Первый взнос: ${formatMoney(upfront,currency)}. ${commissionNotice}`,scenarioNotice:commissionNotice,loan:{principal,annualRate:scenario.input.annualRate??0,termMonths:scenario.input.termMonths??0,paymentType:scenario.input.paymentType??"annuity",startDate:scenario.input.startDate??scenario.baselineSnapshot.asOfDate,firstPaymentDate:scenario.result.paymentSchedule?.[0]?.date,plannedPaymentAmount:scenario.result.currency===currency?scenario.result.monthlyPayment:undefined}});
  };
  const [showForecastForm, setShowForecastForm] = useState(false);
  const [showProductForm, setShowProductForm] = useState<FinancialProductType | null>(null);
  const [showPortfolioForm, setShowPortfolioForm] = useState(false);
  const [sellingAssetId, setSellingAssetId] = useState<string | null>(null);
  const [pricingAssetId, setPricingAssetId] = useState<string | null>(null);
  const [overviewSectionId,setOverviewSectionId]=useState("main");
  const [todayAnalyticsOpen,setTodayAnalyticsOpen]=useState(false);
  const [showTransactionFilters, setShowTransactionFilters] = useState(false);
  const [operationsView,setOperationsView]=useState<"actual"|"drafts">("actual");
  const [transactionSearch, setTransactionSearch] = useState("");
  const [tab, setTabState] = useState<PrimaryTab>("today");
  const contentRef=useRef<HTMLElement>(null);
  const tabScroll=useRef<Record<PrimaryTab,number>>({today:0,operations:0,plan:0,money:0,more:0});
  const setTab=(next:PrimaryTab)=>{const scroller=contentRef.current;if(next!=="plan")setPlanFullEventsOpen(false);if(next===tab){(scroller??window).scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});return}tabScroll.current[tab]=scroller?.scrollTop??window.scrollY;setTabState(next);history.replaceState(history.state,"",`${location.pathname}${location.search}#${next}`)};
  useLayoutEffect(()=>{contentRef.current?.scrollTo({top:tabScroll.current[tab]??0,behavior:"auto"})},[tab]);
  useEffect(()=>{const hash=location.hash.slice(1);const aliases:Record<string,PrimaryTab>={overview:"today",accounts:"money",portfolio:"money",products:"money",archive:"money",transactions:"operations",chat:"more",settings:"more",forecast:"plan",today:"today",operations:"operations",plan:"plan",money:"money",more:"more"};const fromHash=aliases[hash];if(fromHash)setTabState(fromHash);if(hash==="chat")setMoreTarget("assistant");if(hash==="forecast")setPlanView("forecast");if(hash==="portfolio")setMoneyView("investments");if(hash==="products")setMoneyView("debts");if(hash==="archive")setMoneyView("archive")},[]);
  const month = todayDateOnly().slice(0, 7);
  const [budgetMonth, setBudgetMonth] = useState(month);
  const today = todayDateOnly();
  const [overviewFrom, setOverviewFrom] = useState(`${month}-01`);
  const [overviewTo, setOverviewTo] = useState(today);
  const [overviewAccountId, setOverviewAccountId] = useState("all");
  const [overviewCategoryId, setOverviewCategoryId] = useState("all");
  const [transactionFrom, setTransactionFrom] = useState("");
  const [transactionTo, setTransactionTo] = useState("");
  const [transactionAccountId, setTransactionAccountId] = useState("all");
  const [transactionCategoryId, setTransactionCategoryId] = useState("all");
  const [transactionType, setTransactionType] = useState("all");
  const [transactionMinAmount, setTransactionMinAmount] = useState("");
  const [transactionMaxAmount, setTransactionMaxAmount] = useState("");
  const [transactionsView,setTransactionsView]=useState<"actual"|"planned">("actual");
  useIOSWidgetSync(finance.state,finance.ready,finance.syncKey);
  useIOSDeepLinks(value=>{
    const target=parseFinOKDeepLink(value);
    if(!target)return;
    if(target.kind==="operationsToday"){
      const date=todayDateOnly();setTransactionsView("actual");setOperationsView("actual");setTransactionFrom(date);setTransactionTo(date);setTab("operations");
    }else if(target.kind==="operation"){
      setTransactionsView("actual");setOperationsView("actual");setEditingTransactionId(target.id);setTab("operations");
    }else if(target.kind==="accounts"){
      setMoneyView("accounts");setNativeAccountId(null);setTab("money");
    }else{
      setMoneyView("accounts");setNativeAccountId(target.id);setTab("money");
    }
  });
  const sellingAsset = sellingAssetId ? finance.state.portfolio.find(asset => asset.id === sellingAssetId) : undefined;
  const pricingAsset = pricingAssetId ? finance.state.portfolio.find(asset => asset.id === pricingAssetId) : undefined;
  const editingTransaction = editingTransactionId ? finance.state.transactions.find(tx => tx.id === editingTransactionId) : undefined;
  const overviewSections=finance.state.dashboardSections??[];const activeOverviewSection=overviewSections.find(item=>item.id===overviewSectionId)??overviewSections[0];
  const visibleDashboardWidgets = (activeOverviewSection?.widgets??ALL_DASHBOARD_WIDGETS).filter(widget => !finance.state.hiddenDashboardWidgets.includes(widget));
  const activeAccounts = finance.state.accounts.filter(account => !account.archived);
  const analyticsAccounts = finance.state.showArchivedData ? finance.state.accounts : activeAccounts;
  const analyticsAccountIds = new Set(analyticsAccounts.map(account => account.id));
  const operationTransactions = finance.state.transactions.filter(tx=>isEffectiveOperation(tx,today)&&(finance.state.showArchivedData||transactionAccountIds(tx).every(id => analyticsAccountIds.has(id))));
  const productTransactionCancellations = new Map(
    finance.state.products
      .filter(product => product.recordStatus === "cancelled" && product.cancellation)
      .flatMap(product => [product.openingTransactionId, ...(product.events ?? []).map(event => event.transactionId)]
        .filter((id): id is string => Boolean(id))
        .map(id => [id, product.cancellation!] as const))
  );
  const accountedTransactions=applyEventAccounting(netExpenseTransactions(operationTransactions),finance.state.events??[],finance.state.eventAccountingMode??"by_operations");
  const visibleTransactions = accountedTransactions.flatMap(tx => transactionAnalyticsEntries(tx, productTransactionCancellations.get(tx.id)));
  const visiblePortfolio = finance.state.showArchivedData ? finance.state.portfolio : finance.state.portfolio.filter(asset => analyticsAccountIds.has(asset.purchaseAccountId) && (!asset.saleAccountId || analyticsAccountIds.has(asset.saleAccountId)));

  const budgetTransactions = useMemo(
    () => visibleTransactions.filter(t => t.date.startsWith(budgetMonth)),
    [visibleTransactions, budgetMonth]
  );

  const overviewTransactions = useMemo(
    () => visibleTransactions.filter(tx => {
      const matchesPeriod = (!overviewFrom || tx.date >= overviewFrom) && (!overviewTo || tx.date <= overviewTo);
      const matchesAccount = overviewAccountId === "all" || transactionHasAccountEntry(tx, overviewAccountId);
      const matchesCategory = overviewCategoryId === "all" || tx.categoryId === overviewCategoryId;
      return matchesPeriod && matchesAccount && matchesCategory;
    }),
    [visibleTransactions, overviewFrom, overviewTo, overviewAccountId, overviewCategoryId]
  );

  const overviewAccounts = useMemo(
    () => overviewAccountId === "all"
      ? analyticsAccounts
      : analyticsAccounts.filter(account => account.id === overviewAccountId),
    [analyticsAccounts, overviewAccountId]
  );

  const filteredTransactions = useMemo(
    () => finance.state.transactions.filter(tx => {
      const matchesView=transactionsView==="actual"?isEffectiveOperation(tx,today):isPlannedOperation(tx,today);
      const minAmount = parseOptionalAmount(transactionMinAmount);
      const maxAmount = parseOptionalAmount(transactionMaxAmount);
      const matchesPeriod = (!transactionFrom || tx.date >= transactionFrom) && (!transactionTo || tx.date <= transactionTo);
      const matchesAccount = transactionAccountId === "all" || transactionHasAccountEntry(tx, transactionAccountId);
      const matchesCategory = transactionCategoryId === "all" || tx.categoryId === transactionCategoryId;
      const matchesType = transactionType === "all" || tx.type === transactionType;
      const amount = transactionScopedBaseAmount(tx, transactionAccountId);
      const matchesAmount = (minAmount === undefined || amount >= minAmount) && (maxAmount === undefined || amount <= maxAmount);
      const search = transactionSearch.trim().toLocaleLowerCase("ru-RU");
      const accountNames = transactionAccountIds(tx).map(id => finance.state.accounts.find(account => account.id === id)?.name ?? "").join(" ");
      const categoryName = finance.state.categories.find(category => category.id === tx.categoryId)?.name ?? "";
      const matchesSearch = !search || [tx.title, tx.comment, accountNames, categoryName, transactionTypeLabel(tx.type)].some(value => value?.toLocaleLowerCase("ru-RU").includes(search));

      return matchesView && matchesPeriod && matchesAccount && matchesCategory && matchesType && matchesAmount && matchesSearch;
    }).sort((left,right)=>transactionsView==="planned"?left.date.localeCompare(right.date)||left.id.localeCompare(right.id):right.date.localeCompare(left.date)||right.id.localeCompare(left.id)),
    [
      finance.state.transactions,
      transactionFrom,
      transactionTo,
      transactionAccountId,
      transactionCategoryId,
      transactionType,
      transactionMinAmount,
      transactionMaxAmount,
      transactionSearch,
      finance.state.accounts,
      finance.state.categories,
      transactionsView,
      today
    ]
  );
  const filteredOperationDrafts=useMemo(()=>visibleOperationDrafts(finance.state.operationDrafts??[]).filter(draft=>{
    const minAmount=parseOptionalAmount(transactionMinAmount),maxAmount=parseOptionalAmount(transactionMaxAmount),amount=draft.amount??0;
    const matchesPeriod=(!transactionFrom||Boolean(draft.date&&draft.date>=transactionFrom))&&(!transactionTo||Boolean(draft.date&&draft.date<=transactionTo));
    const matchesAccount=transactionAccountId==="all"||draft.sourceAccountId===transactionAccountId||draft.destinationAccountId===transactionAccountId;
    const matchesCategory=transactionCategoryId==="all"||draft.categoryId===transactionCategoryId;
    const matchesType=transactionType==="all"||draft.operationType===transactionType;
    const matchesAmount=(minAmount===undefined||amount>=minAmount)&&(maxAmount===undefined||amount<=maxAmount);
    const search=transactionSearch.trim().toLocaleLowerCase("ru-RU"),accountNames=[draft.sourceAccountId,draft.destinationAccountId].map(id=>finance.state.accounts.find(account=>account.id===id)?.name??"").join(" "),categoryName=finance.state.categories.find(category=>category.id===draft.categoryId)?.name??"";
    const matchesSearch=!search||[draft.description,accountNames,categoryName,draft.operationType].some(value=>value?.toLocaleLowerCase("ru-RU").includes(search));
    return matchesPeriod&&matchesAccount&&matchesCategory&&matchesType&&matchesAmount&&matchesSearch;
  }),[finance.state.operationDrafts,finance.state.accounts,finance.state.categories,transactionFrom,transactionTo,transactionAccountId,transactionCategoryId,transactionType,transactionMinAmount,transactionMaxAmount,transactionSearch]);

  const income = overviewTransactions
    .filter(t => t.type === "income")
    .reduce((sum, t) => sum + (convertCurrency(transactionScopedBaseAmount(t, overviewAccountId), "RUB", finance.state.baseCurrency, t.date, finance.state.exchangeRates) ?? 0), 0);

  const expense = overviewTransactions
    .filter(t => t.type === "expense")
    .reduce((sum, t) => sum + (convertCurrency(transactionScopedBaseAmount(t, overviewAccountId), "RUB", finance.state.baseCurrency, t.date, finance.state.exchangeRates) ?? 0), 0);

  const totalBalance = overviewAccounts.reduce(
    (sum, account) => sum + (convertCurrency(finance.balances[account.id] ?? 0, account.currency, finance.state.baseCurrency, today, finance.state.exchangeRates) ?? 0),
    0
  );
  const transactionFilterCount = [transactionFrom, transactionTo, transactionAccountId !== "all", transactionCategoryId !== "all", transactionType !== "all", transactionMinAmount, transactionMaxAmount].filter(Boolean).length;

  const title = tab === "today" ? "Сегодня" : tab === "operations" ? "Операции" : tab === "plan" ? "План" : tab === "money" ? "Деньги" : "Настройки";
  const draftAttentionCount=(finance.state.operationDrafts??[]).filter(item=>item.status!=="converted"&&item.status!=="discarded").length;
  const canQuickAddOperation=tab==="operations";
  const openQuickExpense=()=>{if(!activeAccounts.length){openAccountForm();return}setQuickTransaction({accountId:activeAccounts[0].id,type:"expense"});setShowTransactionForm(true)};
  const openDigestTarget=(url:string)=>{if(url.startsWith("#operations"))setTab("operations");else if(url.startsWith("#plan"))setTab("plan");else if(url.startsWith("#money"))setTab("money")};

  if (!finance.ready) return <main className="loading">Загрузка…</main>;
  if(finance.state.dataMode==="uninitialized"||!finance.state.onboardingCompleted)return <Onboarding finance={finance} onManual={()=>{finance.startUserMode();openAccountForm()}}/>;

  return (
    <main className={`app-shell ${canQuickAddOperation?"has-quick-add":""}`}>
      <aside className="sidebar">
        <div className="brand"><WalletCards size={27} /> FinOK</div>
        <nav className="desktop-nav" aria-label="Основная навигация">
          <button className={tab === "today" ? "active" : ""} onClick={() => setTab("today")}><House /><span>Сегодня</span></button>
          <button className={tab === "money" ? "active" : ""} onClick={() => setTab("money")}><WalletCards /><span>Деньги</span></button>
          <button className={tab === "plan" ? "active" : ""} onClick={() => setTab("plan")}><CalendarClock /><span>План</span></button>
          <button className={tab === "operations" ? "active" : ""} onClick={() => setTab("operations")}><List /><span>Операции</span>{draftAttentionCount>0&&<em className="nav-attention" aria-hidden="true">{draftAttentionCount}</em>}</button>
          <button className={tab === "more" ? "active" : ""} onClick={() => setTab("more")}><Settings /><span>Настройки</span></button>
        </nav>
        <nav className="mobile-nav" aria-label="Основная мобильная навигация">
          <button className={tab === "today" ? "active" : ""} onClick={() => setTab("today")}><House /><span>Сегодня</span></button>
          <button className={tab === "money" ? "active" : ""} onClick={() => setTab("money")}><WalletCards /><span>Деньги</span></button>
          <button className={tab === "plan" ? "active" : ""} onClick={() => setTab("plan")}><CalendarClock /><span>План</span></button>
          <button className={tab === "operations" ? "active" : ""} onClick={() => setTab("operations")}><List /><span>Операции</span>{draftAttentionCount>0&&<em className="nav-attention" aria-hidden="true">{draftAttentionCount}</em>}</button>
          <button className={tab === "more" ? "active" : ""} onClick={() => setTab("more")}><Settings /><span>Настройки</span></button>
        </nav>
      </aside>

      <section className="content" ref={contentRef}>
        {finance.state.dataMode==="demo"&&<div className="demo-banner"><span><b>Демо-данные</b><small>Это пример, а не ваши финансовые записи.</small></span><button onClick={()=>{if(confirm("Завершить демо и начать с пустых данных?")){finance.leaveDemoMode();openAccountForm()}}}>Начать со своих данных</button></div>}
        {!planFullEventsOpen&&<header className="app-header">
          <div>
            <span className="eyebrow">Личные финансы</span>
            <h1>{title}</h1>
          </div>
          {tab==="today"&&<TodayNotificationButton state={finance.state} balances={finance.balances} sinceAt={finance.digestSinceAt} onClick={()=>setNotificationsOpen(true)}/>}<span className={`sync-status ${finance.syncStatus}`} title={finance.syncStatus === "local" ? "Данные хранятся на этом устройстве" : finance.syncStatus === "synced" ? "Данные синхронизированы" : "Изменения сохранятся при восстановлении связи"}>
            {finance.syncStatus === "offline" ? <CloudOff size={16} /> : <Cloud size={16} />}
            {finance.syncStatus === "local" ? "На устройстве" : finance.syncStatus === "connecting" ? "Подключение…" : finance.syncStatus === "synced" ? "Синхронизировано" : "Офлайн"}
          </span>
        </header>}

        {tab === "today" && (
          <>
            <ChangeDigest state={finance.state} balances={finance.balances} sinceAt={finance.digestSinceAt} onMarkSeen={finance.markChangeDigestItemsSeen} onMarkViewed={finance.markChangeDigestViewed} onPreferences={finance.updateChangeDigestPreferences} onNavigate={openDigestTarget} hideCard open={notificationsOpen} onOpenChange={setNotificationsOpen}/>
            <TodayDashboard
              finance={finance}
              onOpenTransaction={(id)=>setEditingTransactionId(id)}
              onOpenOperations={()=>setTab("operations")}
              onOpenPlan={()=>setTab("plan")}
              onOpenMoney={()=>setTab("money")}
              onAddOperation={openQuickExpense}
            />
            <details className="today-analytics" open={todayAnalyticsOpen} onToggle={event=>setTodayAnalyticsOpen(event.currentTarget.open)}>
              <summary>Подробная аналитика</summary>
              <div className="today-analytics-content">
            <OverviewMobileControls
              sectionId={activeOverviewSection?.id??"main"}
              sections={overviewSections}
              onSection={setOverviewSectionId}
              onAddSection={finance.addDashboardSection}
              onRenameSection={finance.renameDashboardSection}
              onMoveSection={finance.moveDashboardSectionBy}
              onDeleteSection={id=>{finance.removeDashboardSection(id);if(id===overviewSectionId)setOverviewSectionId("main")}}
              onSectionWidgets={finance.updateDashboardSectionWidgets}
              from={overviewFrom}
              to={overviewTo}
              accountId={overviewAccountId}
              categoryId={overviewCategoryId}
              accounts={analyticsAccounts}
              categories={finance.state.categories}
              calendarSettings={finance.state.calendarSettings!}
              onApply={filter => {
                setOverviewFrom(filter.from);
                setOverviewTo(filter.to);
                setOverviewAccountId(filter.accountId);
                setOverviewCategoryId(filter.categoryId);
              }}
            />

            <div className="summary-grid">
              <article className="summary primary-card">
                <span>Общий баланс</span>
                <strong>{formatMoney(totalBalance, finance.state.baseCurrency)}</strong>
              </article>
              <article className="summary">
                <span>Доходы за период</span>
                <strong className="income">{formatMoney(income, finance.state.baseCurrency)}</strong>
              </article>
              <article className="summary">
                <span>Расходы за период</span>
                <strong className="expense">{formatMoney(expense, finance.state.baseCurrency)}</strong>
              </article>
            </div>

            {visibleDashboardWidgets.includes("categories") && <section className="panel overview-category-chart">
              <div className="panel-title"><div><h2>Расходы по категориям</h2><small>Процентное содержание за выбранный период</small></div><span>{overviewTransactions.length}</span></div>
              <Analytics transactions={overviewTransactions} categories={finance.state.categories} accountId={overviewAccountId} />
            </section>}

            <OverviewInsights
              accounts={analyticsAccounts}
              balances={finance.balances}
              categories={finance.state.categories}
              goals={finance.state.goals.filter(goal => analyticsAccountIds.has(goal.accountId))}
              portfolio={visiblePortfolio.filter(asset=>asset.recordStatus!=="cancelled")}
              transactions={visibleTransactions}
              periodTransactions={overviewTransactions}
              onAddGoal={finance.addGoal}
              onSetGoalSavedAmount={finance.setGoalSavedAmount}
              onDeleteGoal={finance.deleteGoal}
              onSetExpenseKind={finance.setCategoryExpenseKind}
              visibleWidgets={visibleDashboardWidgets}
            />

            <AdvancedAnalytics transactions={visibleTransactions} categories={finance.state.categories} budgets={finance.state.budgets} anchorMonth={budgetMonth} visibleWidgets={visibleDashboardWidgets} calendarSettings={finance.state.calendarSettings!} onSelectDate={date => { setTransactionFrom(date); setTransactionTo(date); setTab("operations"); }} />

            <FinancialPlanning state={{...finance.state,transactions:visibleTransactions}} balances={finance.balances} onAddScenario={finance.addScenario} onDeleteScenario={finance.deleteScenario}/>

            <CurrencyAnalytics accounts={analyticsAccounts} transactions={visibleTransactions} categories={finance.state.categories} products={finance.state.products.filter(product=>product.recordStatus!=="cancelled")} portfolio={visiblePortfolio.filter(asset=>asset.recordStatus!=="cancelled")} ledgerEntries={finance.ledgerEntries.filter(entry=>analyticsAccountIds.has(entry.accountId)&&entry.date<=today)} balances={finance.balances} baseCurrency={finance.state.baseCurrency} rates={finance.state.exchangeRates} reserveAccountIds={finance.state.reserveAccountIds} visible={new Set(visibleDashboardWidgets)} />

            {visibleDashboardWidgets.includes("budget") && <section className="panel overview-budgets">
              <div className="panel-title budget-title"><div><h2>Бюджет по категориям</h2><small>Лимиты можно менять для любого прошлого или будущего месяца</small></div><label>Период<input type="month" value={budgetMonth} onChange={e => { if (e.target.value) setBudgetMonth(e.target.value); }} /></label></div>
              <BudgetHistoryChart budgets={finance.state.budgets} transactions={visibleTransactions} anchorMonth={budgetMonth} />
              <div className="budgets">
                {finance.state.categories.filter(c => c.type === "expense").map(category => {
                  const budget = finance.state.budgets.find(b => b.categoryId === category.id && b.month === budgetMonth);
                  const spent = budgetTransactions.filter(t => t.type === "expense" && t.categoryId === category.id).reduce((s, t) => s + transactionBaseAmount(t), 0);
                  const limit = budget?.limit ?? 0;
                  const progress = limit ? Math.min(100, spent / limit * 100) : 0;
                  return <div className="budget" key={`${category.id}-${budgetMonth}`}><div className="budget-head"><span>{category.icon} {category.name}</span><span>{formatMoney(spent)} / {limit ? formatMoney(limit) : "лимит не задан"}</span></div><div className="progress"><i style={{ width: `${progress}%` }} /></div><div className="budget-edit"><input type="number" min="0" placeholder="Установить лимит" defaultValue={limit || ""} onBlur={e => { const value = Number(e.target.value); if (value >= 0) finance.upsertBudget({ categoryId: category.id, month: budgetMonth, limit: value }); }} /><span>{limit ? `${Math.round(spent / limit * 100)}% выполнено` : "Введите лимит"}</span></div></div>;
                })}
              </div>
            </section>}
              </div>
            </details>
          </>
        )}

        {tab === "money" && (
          <MoneyWorkspace
            finance={finance}
            view={moneyView}
            onView={setMoneyView}
            openAccountId={nativeAccountId}
            onOpenAccountHandled={()=>setNativeAccountId(null)}
            onAdd={() => openAccountForm()}
            onQuickTransaction={(accountId,type)=>{setQuickTransaction({accountId,type});setShowTransactionForm(true)}}
            onAddProduct={type => setShowProductForm(type)}
            onBuyAsset={() => setShowPortfolioForm(true)}
            onSellAsset={setSellingAssetId}
            onPriceAsset={setPricingAssetId}
            marketQuotes={marketQuotes}
          />
        )}

        {tab === "operations" && (
          <>
            <div className="subtabs operation-view-tabs" role="tablist" aria-label="Представление операций">
              <button type="button" role="tab" aria-selected={transactionsView==="actual"} className={transactionsView==="actual"?"active":""} onClick={()=>{setTransactionsView("actual");setOperationsView("actual")}}>Все операции</button>
              <button type="button" role="tab" aria-selected={transactionsView==="planned"} className={transactionsView==="planned"?"active":""} onClick={()=>{setTransactionsView("planned");setOperationsView("actual")}}>Планы</button>
            </div>
            <div className="transaction-tools">
              <label className="transaction-search"><Search size={18}/><input type="search" value={transactionSearch} onChange={event=>setTransactionSearch(event.target.value)} placeholder="Поиск по названию, счёту или категории" aria-label="Поиск операций"/>{transactionSearch&&<button type="button" aria-label="Очистить поиск" onClick={()=>setTransactionSearch("")}><X size={16}/></button>}</label>
              <button
                className={showTransactionFilters || transactionFilterCount ? "small-button active" : "small-button"}
                onClick={() => setShowTransactionFilters(true)}
              >
                <SlidersHorizontal size={16} /> Фильтры {transactionFilterCount>0&&<b>{transactionFilterCount}</b>}
              </button>
            </div>

            {transactionFilterCount>0&&<div className="active-filter-chips" aria-label="Активные фильтры">
              {transactionFrom&&<button onClick={()=>setTransactionFrom("")}>От {formatDate(transactionFrom)} <X size={13}/></button>}
              {transactionTo&&<button onClick={()=>setTransactionTo("")}>До {formatDate(transactionTo)} <X size={13}/></button>}
              {transactionAccountId!=="all"&&<button onClick={()=>setTransactionAccountId("all")}>{finance.state.accounts.find(account=>account.id===transactionAccountId)?.name??"Счёт"} <X size={13}/></button>}
              {transactionCategoryId!=="all"&&<button onClick={()=>setTransactionCategoryId("all")}>{finance.state.categories.find(category=>category.id===transactionCategoryId)?.name??"Категория"} <X size={13}/></button>}
              {transactionType!=="all"&&<button onClick={()=>setTransactionType("all")}>{transactionTypeLabel(transactionType as TransactionType)} <X size={13}/></button>}
              {(transactionMinAmount||transactionMaxAmount)&&<button onClick={()=>{setTransactionMinAmount("");setTransactionMaxAmount("")}}>Сумма {transactionMinAmount||"0"}–{transactionMaxAmount||"∞"} <X size={13}/></button>}
            </div>}

            <BottomSheet open={showTransactionFilters} onClose={()=>setShowTransactionFilters(false)} title="Фильтры операций" description="Поиск по периоду, счёту, категории и сумме" className="transaction-filter-sheet">
                <div className="filter-grid transaction-filter-grid">
                  <label>С даты
                    <FinokDateField value={transactionFrom} onChange={setTransactionFrom} label="С даты" />
                  </label>
                  <label>По дату
                    <FinokDateField value={transactionTo} onChange={setTransactionTo} label="По дату" />
                  </label>
                  <label>Счёт
                    <select value={transactionAccountId} onChange={e => setTransactionAccountId(e.target.value)}>
                      <option value="all">Все счета</option>
                      {analyticsAccounts.map(account => (
                        <option key={account.id} value={account.id}>{account.icon} {account.name}{account.archived ? " (архив)" : ""}</option>
                      ))}
                    </select>
                  </label>
                  <label>Категория
                    <select value={transactionCategoryId} onChange={e => setTransactionCategoryId(e.target.value)}>
                      <option value="all">Все категории</option>
                      {finance.state.categories.map(category => (
                        <option key={category.id} value={category.id}>{category.icon} {category.name}</option>
                      ))}
                    </select>
                  </label>
                  <label>Тип
                    <select value={transactionType} onChange={e => setTransactionType(e.target.value)}>
                      <option value="all">Все типы</option>
                      <option value="expense">Расход</option>
                      <option value="income">Доход</option>
                      <option value="reimbursement">Возмещение расхода</option>
                      <option value="transfer">Перевод</option>
                    </select>
                  </label>
                  <label>Сумма от
                    <input inputMode="decimal" value={transactionMinAmount} onChange={e => setTransactionMinAmount(e.target.value)} placeholder="0,00" />
                  </label>
                  <label>Сумма до
                    <input inputMode="decimal" value={transactionMaxAmount} onChange={e => setTransactionMaxAmount(e.target.value)} placeholder="0,00" />
                  </label>
                </div>
                <div className="overview-sheet-actions">
                  <button onClick={() => {
                      setTransactionFrom("");
                      setTransactionTo("");
                      setTransactionAccountId("all");
                      setTransactionCategoryId("all");
                      setTransactionType("all");
                      setTransactionMinAmount("");
                      setTransactionMaxAmount("");
                    }}>Сбросить</button>
                  <button className="primary" onClick={()=>setShowTransactionFilters(false)}>Применить</button>
                </div>
            </BottomSheet>

            <Transactions
              finance={finance}
              transactions={filteredTransactions}
              view={transactionsView}
              accountContextId={transactionAccountId}
              draftCount={draftAttentionCount}
              operationsView={operationsView}
              onOperationsView={setOperationsView}
              draftsContent={<OperationDrafts open={transactionsView==="actual"&&operationsView==="drafts"} embedded onClose={()=>setOperationsView("actual")} drafts={filteredOperationDrafts} accounts={finance.state.accounts} categories={finance.state.categories} transactions={finance.state.transactions} baseCurrency={finance.state.baseCurrency} reminderDays={finance.state.draftReminderDays??1} onUpdate={finance.updateOperationDraft} onDiscard={finance.discardOperationDraft} onConvert={finance.convertOperationDraft} onMerge={finance.mergeOperationDrafts} onReminder={finance.setDraftReminderDays}/>}
              onOpen={(id, accountId) => {
                void accountId;
                setEditingTransactionId(id);
              }}
            />
          </>
        )}

        {tab === "plan" && <PlanWorkspace finance={finance} view={planView} onView={setPlanView} fullEventsOpen={planFullEventsOpen} onFullEventsChange={setPlanFullEventsOpen} onAddForecast={()=>setShowForecastForm(true)}/>}

        {tab === "more" && (
          <SettingsWorkspace finance={finance} initialSection={moreTarget} assistantIntent={assistantIntent} initialRuleDraft={assistantRuleDraft} onRuleDraftConsumed={()=>setAssistantRuleDraft(undefined)} onCreateLoanFromScenario={openLoanFromScenario}/>
        )}

      </section>

      {canQuickAddOperation&&<button className="quick-add-accessory" onClick={openQuickExpense} aria-haspopup="dialog"><Plus size={19}/> Добавить</button>}

      {showTransactionForm && (
        <TransactionForm
          accounts={activeAccounts}
          categories={finance.state.categories}
          transactions={finance.state.transactions}
          events={finance.state.events??[]}
          initialAccountId={quickTransaction?.accountId}
          initialEventId={initialEventId}
          onSubmit={finance.addTransaction}
          onSaveDraft={finance.saveOperationDraft}
          onClose={() => {setShowTransactionForm(false);setQuickTransaction(null);setInitialEventId(undefined)}}
        />
      )}

      {editingTransaction && (
        <TransactionEditor
          transaction={editingTransaction}
          accounts={activeAccounts}
          categories={finance.state.categories}
          auditEvents={(finance.state.auditEvents??[]).filter(event=>event.entityType==="transaction"&&event.entityId===editingTransaction.id)}
          onSave={tx => finance.updateTransaction(editingTransaction.id, tx)}
          transactions={finance.state.transactions}
          onCreateCompensation={finance.addTransaction}
          onCreateCategorizationRule={()=>{const raw=editingTransaction.title??editingTransaction.comment??"";const text=raw.replace(/\s+\d{3,}.*$/," ").trim()||raw.trim();setAssistantRuleDraft({text,categoryId:editingTransaction.categoryId});setEditingTransactionId(null);setMoreTarget("assistant");setTab("more")}}
          onArchive={() => {finance.archiveTransaction(editingTransaction.id);setEditingTransactionId(null)}}
          onRestore={() => finance.archiveTransaction(editingTransaction.id,false)}
          onDelete={() => {if(!confirm(`Удалить операцию «${editingTransaction.title??editingTransaction.comment??"без названия"}» навсегда?`))return;const result=finance.permanentlyDeleteTransaction(editingTransaction.id);if(!result.ok){alert(result.error);return}setEditingTransactionId(null)}}
          onClose={() => setEditingTransactionId(null)}
        />
      )}

      {showAccountForm && (
        <AccountForm
          initialDefinitionId={accountFormInitialDefinitionId}
          initialValues={accountFormInitialValues}
          typeDefinitions={finance.state.accountTypeDefinitions}
          simplifiedAccountTypes={finance.state.simplifiedAccountTypes}
          onCreateTypeDefinition={finance.addAccountTypeDefinition}
          onSubmit={finance.addAccount}
          onClose={() => {setShowAccountForm(false);setAccountFormInitialDefinitionId(undefined);setAccountFormInitialValues(undefined)}}
        />
      )}

      {showForecastForm && (
        <ForecastForm
          accounts={activeAccounts}
          categories={finance.state.categories}
          baseCurrency={finance.state.baseCurrency}
          rates={finance.state.exchangeRates}
          onSubmit={finance.addForecast}
          onClose={() => setShowForecastForm(false)}
        />
      )}

      {showProductForm && (
        <ProductForm
          initialType={showProductForm}
          accounts={activeAccounts}
          onSubmit={finance.addProduct}
          onClose={() => setShowProductForm(null)}
        />
      )}

      {showPortfolioForm && (
        <PortfolioPurchaseForm
          accounts={activeAccounts}
          portfolio={finance.state.portfolio}
          onSubmit={finance.addInvestmentAsset}
          onClose={() => setShowPortfolioForm(false)}
        />
      )}

      {sellingAssetId && sellingAsset && (
        <PortfolioSaleForm
          asset={sellingAsset}
          accounts={activeAccounts}
          onSubmit={sale => finance.sellInvestmentAsset(sellingAssetId, sale)}
          onClose={() => setSellingAssetId(null)}
        />
      )}
      {pricingAssetId && pricingAsset && <PortfolioPriceForm asset={pricingAsset} onSubmit={price=>finance.updateInvestmentPrice(pricingAssetId,price)} onClose={()=>setPricingAssetId(null)}/>}
    </main>
  );
}

function Onboarding({finance,onManual}:{finance:ReturnType<typeof useFinance>;onManual:()=>void}){
  const [path,setPath]=useState<"choice"|"import">("choice");
  const [imported,setImported]=useState(false);
  if(path==="import")return <main className="onboarding-shell onboarding-import"><header><button onClick={()=>setPath("choice")}><ArrowLeft size={20}/>Назад</button><span><b>Импорт данных</b><small>Сначала проверьте preview — ничего не запишется без подтверждения.</small></span></header><SmartImportWizard state={finance.state} onCommit={preview=>{const result=finance.commitSmartImport(preview);if(result.ok)setImported(true);return result}} onRollback={finance.rollbackSmartImport} onMoneyOkImport={finance.importTransactions} onMoneyOkImported={()=>setImported(true)}/>{imported&&<button className="primary onboarding-continue" onClick={finance.startUserMode}>Перейти к моим финансам</button>}</main>;
  return <main className="onboarding-shell"><section className="onboarding-card"><span className="onboarding-logo"><WalletCards size={30}/></span><div><span className="eyebrow">FinOK</span><h1>Начните со своих денег</h1><p>Выберите удобный способ. Настроить бюджеты, цели и инвестиции можно позже.</p></div><div className="onboarding-options"><button className="primary" onClick={()=>setPath("import")}><Download/><span><b>Импортировать данные</b><small>CSV, JSON и неизвестные таблицы с проверкой</small></span></button><button onClick={onManual}><Plus/><span><b>Добавить вручную</b><small>Начать с первого счёта</small></span></button><button onClick={finance.startDemoMode}><House/><span><b>Посмотреть демо</b><small>Отдельный пример, не ваши данные</small></span></button></div><small className="onboarding-trust">Данные сохраняются на этом устройстве. AI ничего не записывает без подтверждения.</small></section></main>;
}

function TodayDashboard({finance,onOpenTransaction,onOpenOperations,onOpenPlan,onOpenMoney,onAddOperation}:{finance:ReturnType<typeof useFinance>;onOpenTransaction:(id:string)=>void;onOpenOperations:()=>void;onOpenPlan:()=>void;onOpenMoney:()=>void;onAddOperation:()=>void}){
  const today=todayDateOnly();const month=today.slice(0,7);const [year,monthNumber]=month.split("-").map(Number);const monthEnd=`${month}-${String(new Date(year,monthNumber,0).getDate()).padStart(2,"0")}`;
  const activeAccounts=finance.state.accounts.filter(account=>!account.archived);const liquidAccounts=activeAccounts.filter(isLiquidAccount);
  const toBase=(amount:number,currency:string,date=today)=>convertCurrency(amount,currency,finance.state.baseCurrency,date,finance.state.exchangeRates)??0;
  const cash=liquidAccounts.reduce((sum,account)=>sum+toBase(finance.balances[account.id]??0,account.currency),0);
  const creditDebt=activeAccounts.filter(isCreditAccount).reduce((sum,account)=>sum+Math.max(0,-toBase(finance.balances[account.id]??0,account.currency)),0);
  const productDebt=finance.state.products.filter(product=>product.type==="loan"&&!product.archived&&product.recordStatus!=="cancelled").reduce((sum,product)=>sum+toBase(calculateProductValue(product,today).total,product.currency),0);
  const deposits=finance.state.products.filter(product=>product.type==="deposit"&&!product.archived&&product.recordStatus!=="cancelled").reduce((sum,product)=>sum+toBase(calculateProductValue(product,today).total,product.currency),0);
  const debt=creditDebt+productDebt;
  // Compensation is a real incoming movement but it reduces its linked expense,
  // never the income total.  Reuse the shared analytical projection everywhere.
  const currentTransactions=netExpenseTransactions(finance.state.transactions.filter(tx=>isEffectiveOperation(tx,today)&&tx.date.startsWith(month)));
  const amountInBase=(tx:Transaction)=>toBase(transactionBaseAmount(tx),"RUB",tx.date);
  const monthIncome=currentTransactions.filter(tx=>tx.type==="income").reduce((sum,tx)=>sum+amountInBase(tx),0);const monthExpense=currentTransactions.filter(tx=>tx.type==="expense").reduce((sum,tx)=>sum+amountInBase(tx),0);const monthResult=monthIncome-monthExpense;
  const previousDate=new Date(year,monthNumber-2,Math.min(Number(today.slice(8,10)),new Date(year,monthNumber-1,0).getDate()));const previousFrom=`${previousDate.getFullYear()}-${String(previousDate.getMonth()+1).padStart(2,"0")}-01`;const previousTo=`${previousDate.getFullYear()}-${String(previousDate.getMonth()+1).padStart(2,"0")}-${String(previousDate.getDate()).padStart(2,"0")}`;
  const previousTransactions=netExpenseTransactions(finance.state.transactions.filter(tx=>isEffectiveOperation(tx,today)&&tx.date>=previousFrom&&tx.date<=previousTo));const previousExpense=previousTransactions.filter(tx=>tx.type==="expense").reduce((sum,tx)=>sum+amountInBase(tx),0);const canCompare=currentTransactions.filter(tx=>tx.type==="expense").length>=2&&previousTransactions.filter(tx=>tx.type==="expense").length>=2;
  const occurrences=forecastOccurrences(finance.state.forecasts,today,monthEnd).filter(item=>!item.forecast.occurrenceActions?.some(action=>action.occurrenceDate===item.date&&(action.action==="completed"||action.action==="skipped")));
  const expectedIncome=occurrences.filter(item=>item.forecast.type==="income").reduce((sum,item)=>{const account=activeAccounts.find(account=>account.id===item.forecast.accountId);return sum+toBase(item.forecast.amount,account?.currency??finance.state.baseCurrency,item.date)},0);const expectedExpense=occurrences.filter(item=>item.forecast.type==="expense").reduce((sum,item)=>{const account=activeAccounts.find(account=>account.id===item.forecast.accountId);return sum+toBase(item.forecast.amount,account?.currency??finance.state.baseCurrency,item.date)},0);const expectedEnd=cash+expectedIncome-expectedExpense;
  const budgets=finance.state.budgets.filter(item=>item.month===month).map(budget=>{const spent=currentTransactions.filter(tx=>tx.type==="expense"&&tx.categoryId===budget.categoryId).reduce((sum,tx)=>sum+transactionBaseAmount(tx),0);return{budget,spent,ratio:budget.limit>0?spent/budget.limit:0}}).sort((a,b)=>b.ratio-a.ratio);const topBudget=budgets[0];
  const uncategorized=finance.state.transactions.filter(tx=>isEffectiveOperation(tx,today)&&(tx.type==="expense"||tx.type==="income")&&!tx.categoryId).length;
  const attention:Array<{id:string;title:string;text:string;action:string;onClick:()=>void}>=[];
  if(occurrences.length&&expectedEnd<0)attention.push({id:"negative",title:"К концу месяца может не хватить денег",text:`Ожидаемый остаток: ${formatMoney(expectedEnd,finance.state.baseCurrency)}`,action:"Посмотреть план",onClick:onOpenPlan});
  if(topBudget&&topBudget.ratio>1){const category=finance.state.categories.find(item=>item.id===topBudget.budget.categoryId);attention.push({id:"budget",title:`Бюджет «${category?.name??"Категория"}» превышен`,text:`Потрачено ${formatMoney(topBudget.spent)} из ${formatMoney(topBudget.budget.limit)}`,action:"Открыть бюджет",onClick:onOpenPlan})}
  const pendingSoon=occurrences.find(item=>item.date<=addDays(today,7));if(pendingSoon)attention.push({id:"pending",title:pendingSoon.date===today?"Сегодня ожидается платёж":"Скоро ожидается платёж",text:`${pendingSoon.forecast.comment??"Плановое событие"} · ${formatMoney(pendingSoon.forecast.amount,activeAccounts.find(account=>account.id===pendingSoon.forecast.accountId)?.currency)}`,action:"Проверить",onClick:onOpenPlan});
  if(uncategorized)attention.push({id:"category",title:`Без категории: ${uncategorized}`,text:"Уточните категории, чтобы аналитика была точнее.",action:"Показать операции",onClick:onOpenOperations});
  const recent=[...finance.state.transactions].filter(tx=>isEffectiveOperation(tx,today)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
  if(!activeAccounts.length)return <div className="today-dashboard"><section className="today-empty"><span>👋</span><h2>Добавьте первый счёт</h2><p>После этого FinOK покажет, сколько денег доступно и что изменилось за месяц.</p><button className="primary" onClick={onOpenMoney}>Перейти к счетам</button></section></div>;
  return <div className="today-dashboard">
    <section className="today-money"><div className="today-money-head"><span>Деньги на счетах</span><button type="button" className="today-money-add" onClick={onAddOperation}>＋ Добавить</button>{occurrences.length>0&&<small>Ожидаемо к концу месяца {formatMoney(expectedEnd,finance.state.baseCurrency)}</small>}</div><strong>{formatMoney(cash,finance.state.baseCurrency)}</strong><div className="today-money-breakdown"><span><small>Вклады</small><b>{formatMoney(deposits,finance.state.baseCurrency)}</b></span><span><small>Обязательства</small><b className={debt>0?"expense":""}>{formatMoney(debt,finance.state.baseCurrency)}</b></span><span><small>Чистое состояние</small><b>{formatMoney(cash+deposits-debt,finance.state.baseCurrency)}</b></span></div></section>
    <section className="today-month"><div><span>Результат месяца</span><strong className={monthResult>=0?"income":"expense"}>{monthResult>=0?"+":""}{formatMoney(monthResult,finance.state.baseCurrency)}</strong></div><div className="today-month-values"><span>Доходы <b>{formatMoney(monthIncome,finance.state.baseCurrency)}</b></span><span>Расходы <b>{formatMoney(monthExpense,finance.state.baseCurrency)}</b></span></div>{canCompare&&<p>{monthExpense<=previousExpense?`В этом месяце потрачено на ${formatMoney(previousExpense-monthExpense,finance.state.baseCurrency)} меньше, чем за сопоставимый период прошлого.`:`В этом месяце потрачено на ${formatMoney(monthExpense-previousExpense,finance.state.baseCurrency)} больше, чем за сопоставимый период прошлого.`}</p>}</section>
    <section className="today-recent"><div className="panel-title"><div><h2>Последние операции</h2><small>Три последних движения</small></div><div className="today-recent-actions"><button onClick={onOpenOperations}>Все</button></div></div>{recent.map(tx=>{const account=finance.state.accounts.find(item=>item.id===tx.accountId);const category=finance.state.categories.find(item=>item.id===tx.categoryId);return <button className="today-transaction" key={tx.id} onClick={()=>onOpenTransaction(tx.id)}><span className="transaction-icon">{category?.icon??(tx.type==="income"?"💰":tx.type==="reimbursement"?"↩️":tx.type==="transfer"?"⇄":"🧾")}</span><span><b>{tx.title||tx.comment||category?.name||transactionTypeLabel(tx.type)}</b><small>{formatDate(tx.date)} · {account?.name??"Счёт не найден"}</small></span><strong className={tx.type}>{tx.type==="income"||tx.type==="reimbursement"?"+":tx.type==="expense"?"−":""}{formatMoney(tx.amount,account?.currency)}</strong></button>})}</section>
    {topBudget&&<section className="today-budget"><div><span>Актуальный бюджет</span><b>{finance.state.categories.find(item=>item.id===topBudget.budget.categoryId)?.name??"Категория"}</b></div><div className="progress"><i style={{width:`${Math.min(100,topBudget.ratio*100)}%`}}/></div><small>{formatMoney(topBudget.spent)} из {formatMoney(topBudget.budget.limit)} · {Math.round(topBudget.ratio*100)}%</small><button onClick={onOpenPlan}>Открыть бюджет</button></section>}
  </div>;
}

function MoneyWorkspace({finance,view,onView,...actions}:{finance:ReturnType<typeof useFinance>;view:"accounts"|"debts"|"deposits"|"investments"|"archive";onView:(value:"accounts"|"debts"|"deposits"|"investments"|"archive")=>void;openAccountId?:string|null;onOpenAccountHandled?:()=>void;onAdd:()=>void;onQuickTransaction:(accountId:string,type:"income"|"expense"|"transfer")=>void;onAddProduct:(type:FinancialProductType)=>void;onBuyAsset:()=>void;onSellAsset:(id:string)=>void;onPriceAsset:(id:string)=>void;marketQuotes:ReturnType<typeof useMarketQuotes>}){
  const tabs=[['accounts','Счета'],['debts','Долги'],['deposits','Вклады'],['investments','Инвестиции'],['archive','Архив']] as const;
  return <><div className="subtabs money-tabs" aria-label="Разделы денег">{tabs.map(([id,label])=><button className={view===id?"active":""} onClick={()=>onView(id)} key={id}>{label}</button>)}</div><Accounts finance={finance} mode={view} {...actions}/></>;
}

function PlanWorkspace({finance,view,onView,onAddForecast,fullEventsOpen,onFullEventsChange}:{finance:ReturnType<typeof useFinance>;view:"subscriptions"|"goals"|"forecast";onView:(value:"subscriptions"|"goals"|"forecast")=>void;onAddForecast:()=>void;fullEventsOpen:boolean;onFullEventsChange:(open:boolean)=>void}){
  const tabs=[['forecast','Прогноз'],['subscriptions','Подписки'],['goals','Цели']] as const;const active=finance.state.accounts.filter(item=>!item.archived);
  if(view==="forecast"&&fullEventsOpen)return <Forecasts finance={finance} onAdd={onAddForecast} fixedTab="events" fullEventsOpen onFullEventsChange={onFullEventsChange}/>;
  return <><div className="subtabs plan-tabs" aria-label="Разделы плана">{tabs.map(([id,label])=><button className={view===id?"active":""} onClick={()=>{onFullEventsChange(false);onView(id)}} key={id}>{label}</button>)}</div>
    {view==="subscriptions"&&<Forecasts finance={finance} onAdd={onAddForecast} fixedTab="subscriptions"/>} {view==="goals"&&<OverviewInsights accounts={active} balances={finance.balances} categories={finance.state.categories} goals={finance.state.goals} portfolio={finance.state.portfolio} transactions={finance.state.transactions} periodTransactions={finance.state.transactions} onAddGoal={finance.addGoal} onSetGoalSavedAmount={finance.setGoalSavedAmount} onDeleteGoal={finance.deleteGoal} onSetExpenseKind={finance.setCategoryExpenseKind} visibleWidgets={["goals"]}/>} {view==="forecast"&&<Forecasts finance={finance} onAdd={onAddForecast} fixedTab="events" onFullEventsChange={onFullEventsChange}/>}
  </>;
}

function UpcomingEvents({finance,onAdd}:{finance:ReturnType<typeof useFinance>;onAdd:()=>void}){
  const [showAll,setShowAll]=useState(false);
  const today=todayDateOnly();
  const horizon=showAll?365:90;
  const items=forecastOccurrences(finance.state.forecasts.filter(item=>!finance.state.accounts.find(account=>account.id===item.accountId)?.archived),today,addDays(today,horizon)).sort((a,b)=>a.date.localeCompare(b.date));
  const financialEvents=useMemo(()=>unifiedFinancialEvents(generateFinancialEvents(finance.state.accounts,finance.state.transactions,today,horizon,finance.balances),finance.state.events??[],today),[finance.state.accounts,finance.state.transactions,finance.state.events,finance.balances,today,horizon]);
  const notifications=useMemo(()=>generateInAppNotifications(financialEvents,today,finance.state.notificationPreferences,finance.state.productNotificationPreferences),[financialEvents,today,finance.state.notificationPreferences,finance.state.productNotificationPreferences]);
  const groups=[{label:"Сегодня",items:items.filter(item=>item.date===today)},{label:"Ближайшие 7 дней",items:items.filter(item=>item.date>today&&item.date<=addDays(today,7))},{label:"Позже",items:items.filter(item=>item.date>addDays(today,7))}].filter(group=>group.items.length);
  const priority=items.find(item=>!item.forecast.occurrenceActions?.some(action=>action.occurrenceDate===item.date&&(action.action==="completed"||action.action==="skipped")));
  const priorityKey=priority?`${priority.forecast.id}-${priority.date}`:"";
  if(!items.length&&!financialEvents.length)return <><ReviewQueue finance={finance}/><section className="purpose-empty"><span>🗓️</span><h2>Запланируйте первое событие</h2><p>Здесь появятся ожидаемые платежи и их влияние на будущий баланс.</p><button className="primary" onClick={onAdd}><Plus size={18}/> Создать событие</button></section><NotificationSettings finance={finance}/></>;
  return <div className="upcoming-groups"><ReviewQueue finance={finance}/><div className="plan-summary"><span>Ближайшие события</span><strong>{items.length+financialEvents.filter(item=>item.status!=="cancelled").length}</strong><button className="small-button" onClick={()=>setShowAll(value=>!value)}>{showAll?"Свернуть":"Показать все"}</button><button className="small-button" onClick={onAdd}><Plus size={16}/> Добавить</button></div>{financialEvents.length>0&&<section className="panel generated-events" data-testid="generated-events"><div className="panel-title"><div><h2>Из условий продуктов</h2><small>Детерминированный расчёт · повторный запуск не создаёт дубли</small></div><span>{financialEvents.length}</span></div>{financialEvents.slice(0,showAll?financialEvents.length:5).map(item=>{const account=finance.state.accounts.find(value=>value.id===item.sourceId);return <article className="generated-event-row" key={item.deduplicationKey}><span className={`event-status ${item.status}`}>{item.status==="due"?"Сегодня":item.status==="overdue"?"Просрочено":item.status==="completed"?"Выполнено":"Запланировано"}</span><div><b>{item.title}</b><small>{formatDate(item.date)}{item.description?` · ${item.description}`:""}</small><small>Источник: {account?.name??(item.generated?"условия продукта":"ручное событие")}</small></div>{item.amount!==undefined&&<strong>{formatMoney(item.amount,account?.currency)}</strong>}</article>})}</section>}{groups.map((group,index)=><section className="panel" key={group.label}><div className="panel-title"><h2>{group.label}</h2><span>{group.items.length}</span></div>{group.items.slice(0,showAll?group.items.length:index===2?5:3).map(item=>{const key=`${item.forecast.id}-${item.date}`;const account=finance.state.accounts.find(value=>value.id===item.forecast.accountId);const category=finance.state.categories.find(value=>value.id===item.forecast.categoryId);const decision=item.forecast.occurrenceActions?.find(action=>action.occurrenceDate===item.date);const resolved=decision?.action==="completed"||decision?.action==="skipped";const featured=key===priorityKey&&!resolved;const postpone=(date:string)=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"postponed",undefined,date);return <div className={`upcoming-row ${featured?"featured":""}`} key={key}><span className="transaction-icon">{category?.icon??"🧾"}</span><span><b>{item.forecast.comment||category?.name||"Плановое событие"}</b><small>{formatDate(item.date)} · {account?.name??"Счёт не найден"}</small></span><strong className={item.forecast.type}>{item.forecast.type==="income"?"+":"−"}{formatMoney(item.forecast.amount,account?.currency)}</strong>{resolved?<em>{decision?.action==="completed"?"Подтверждено":"Пропущено"}</em>:featured?<div className="upcoming-actions"><button className="primary-button" onClick={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"completed",item.forecast.amount,item.date)}>Подтвердить</button><OccurrenceMenu onConfirm={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"completed",item.forecast.amount,item.date)} onPostpone={postpone} postponeDate={addDays(item.date,1)} onSkip={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"skipped")} primaryVisible/></div>:<OccurrenceMenu onConfirm={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"completed",item.forecast.amount,item.date)} onPostpone={postpone} postponeDate={addDays(item.date,1)} onSkip={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"skipped")}/>}</div>})}</section>)}<NotificationSettings finance={finance}/></div>;
}

function useDatePickerPrompt(){const [pending,setPending]=useState<{value:string;onConfirm:(value:string)=>void}|null>(null);return{chooseDate:(value:string,onConfirm:(value:string)=>void)=>setPending({value,onConfirm}),datePicker:<FinokDateWheelPicker open={Boolean(pending)} value={pending?.value??""} title="Выберите дату" onCancel={()=>setPending(null)} onConfirm={value=>{pending?.onConfirm(value);setPending(null)}}/>}}

function ReviewQueue({finance}:{finance:ReturnType<typeof useFinance>}){const pending=(finance.state.reviewItems??[]).filter(item=>item.status==="pending"),summary=reviewSummary(pending);if(!pending.length)return null;const duplicateIds=pending.filter(item=>item.type==="duplicate_source_rows").map(item=>item.id);return <details className="panel review-queue" data-testid="review-queue"><summary><span><b>Нужно проверить</b><small>{summary.critical?`Критичных: ${summary.critical}`:"Нерешённые вопросы импорта и расчётов"}</small></span><em>{summary.total}</em></summary><div className="review-queue-actions">{duplicateIds.length>0&&<button onClick={()=>finance.resolveReviewQueue(duplicateIds,"Дубликаты подтверждены")}>Подтвердить дубли</button>}<button onClick={()=>finance.resolveReviewQueue(pending.map(item=>item.id),"Оставлено без изменения","ignored")}>Оставить нерешённым</button></div><div>{pending.map(item=><article key={item.id}><span className={item.severity}>{item.severity==="critical"?"Критично":item.severity==="warning"?"Проверить":"Информация"}</span><div><b>{item.title}</b><small>{item.description}</small></div><button onClick={()=>finance.resolveReviewQueue([item.id],"Подтверждено пользователем")}>Готово</button></article>)}</div></details>}

function NotificationSettings({finance}:{finance:ReturnType<typeof useFinance>}){const settings=finance.state.notificationPreferences!;return <details className="panel notification-settings"><summary>Настройки уведомлений</summary><div><label className="check-row"><input type="checkbox" checked={settings.enabled} onChange={event=>finance.setNotificationPreferences({...settings,enabled:event.target.checked})}/>Внутренние уведомления</label><label>За сколько дней<input inputMode="numeric" value={settings.daysBefore.join(", ")} onChange={event=>finance.setNotificationPreferences({...settings,daysBefore:event.target.value.split(/[,\s]+/).map(Number).filter(value=>Number.isInteger(value)&&value>=0)})}/></label><label className="check-row"><input type="checkbox" checked={settings.onDueDate} onChange={event=>finance.setNotificationPreferences({...settings,onDueDate:event.target.checked})}/>В день события</label><label className="check-row"><input type="checkbox" checked={settings.onOverdue} onChange={event=>finance.setNotificationPreferences({...settings,onOverdue:event.target.checked})}/>При просрочке</label><PushNotificationControl syncKey={finance.syncKey} preferences={settings}/></div></details>}

function OccurrenceMenu({onConfirm,onPostpone,onSkip,postponeDate,primaryVisible=false}:{onConfirm:()=>void;onPostpone:(date:string)=>void;onSkip:()=>void;postponeDate:string;primaryVisible?:boolean}){const {chooseDate,datePicker}=useDatePickerPrompt();return <>{<details className="occurrence-compact-menu"><summary aria-label="Дополнительные действия">•••</summary><div>{!primaryVisible&&<button onClick={onConfirm}>Подтвердить</button>}<button onClick={()=>chooseDate(postponeDate,onPostpone)}>Перенести</button><button onClick={onSkip}>Пропустить</button></div></details>}{datePicker}</>}

function BudgetPlan({finance}:{finance:ReturnType<typeof useFinance>}){
  const [selectedMonth,setSelectedMonth]=useState(todayDateOnly().slice(0,7));const transactions=finance.state.transactions.filter(tx=>tx.recordStatus!=="cancelled"&&tx.date.startsWith(selectedMonth));const expenses=finance.state.categories.filter(item=>item.type==="expense"&&!item.archived);
  return <section className="panel plan-budget"><div className="panel-title"><div><h2>Бюджет месяца</h2><small>Лимиты по категориям и фактические расходы</small></div><input aria-label="Месяц бюджета" type="month" value={selectedMonth} onChange={event=>setSelectedMonth(event.target.value)}/></div><div className="budgets">{expenses.map(category=>{const budget=finance.state.budgets.find(item=>item.categoryId===category.id&&item.month===selectedMonth);const spent=transactions.filter(tx=>tx.type==="expense"&&tx.categoryId===category.id).reduce((sum,tx)=>sum+transactionBaseAmount(tx),0);const limit=budget?.limit??0;const progress=limit?Math.min(100,spent/limit*100):0;return <div className="budget" key={category.id}><div className="budget-head"><span>{category.icon} {category.name}</span><span>{formatMoney(spent)} / {limit?formatMoney(limit):"лимит не задан"}</span></div><div className="progress"><i style={{width:`${progress}%`}}/></div><div className="budget-edit"><input aria-label={`Лимит ${category.name}`} inputMode="decimal" placeholder="Установить лимит" defaultValue={limit||""} onBlur={event=>{const value=Number(event.target.value);if(value>=0)finance.upsertBudget({categoryId:category.id,month:selectedMonth,limit:value})}}/><span>{limit?`${Math.round(spent/limit*100)}% использовано`:"Добавьте лимит, если он нужен"}</span></div></div>})}</div></section>;
}

type SettingsSection="assistant"|"data"|"security"|"automation"|"accounts"|"references"|"appearance";
function LegacySettingsWorkspace({finance}:{finance:ReturnType<typeof useFinance>}){
  type LegacySection="overview"|"accounts"|"operations"|"chat"|"forecast"|"data"|"additional";
  const [section,setSection]=useState<LegacySection|null>(null);
  const sections:Array<{id:LegacySection;label:string;description:string}>=[
    {id:"overview",label:"Обзор",description:"Графики и аналитические блоки"},
    {id:"accounts",label:"Счета",description:"Валюты, курсы, резервы и архив"},
    {id:"operations",label:"Операции",description:"Управление категориями"},
    {id:"chat",label:"Чат",description:"Распознавание и правила автокатегоризации"},
    {id:"forecast",label:"Прогноз",description:"Повторяющиеся события и подписки"},
    {id:"data",label:"Данные и безопасность",description:"Импорт, экспорт и резервные копии"},
    {id:"additional",label:"Приложение",description:"Синхронизация, уведомления и журнал"}
  ];
  if(section)return <div className="settings-section-screen"><header className="settings-screen-head"><button className="settings-back" onClick={()=>setSection(null)}><ArrowLeft size={20}/>Назад</button><div><h1>{sections.find(item=>item.id===section)?.label}</h1><small>{sections.find(item=>item.id===section)?.description}</small></div></header><div className="settings-section-content">{section==="overview"&&<><CalendarPreferences finance={finance}/><OverviewSettings hiddenWidgets={finance.state.hiddenDashboardWidgets} onChange={finance.setDashboardWidgetVisible} onShowAll={finance.showAllDashboardWidgets}/></>} {section==="accounts"&&<><CurrencySettings baseCurrency={finance.state.baseCurrency} rates={finance.state.exchangeRates} accounts={finance.state.accounts} reserveAccountIds={finance.state.reserveAccountIds} onBaseCurrency={finance.setBaseCurrency} onRate={finance.upsertExchangeRate} onDeleteRate={finance.deleteExchangeRate} onReserveAccounts={finance.setReserveAccountIds}/><AccountSettings showArchivedData={finance.state.showArchivedData} onShowArchivedDataChange={finance.setShowArchivedData} recentOperationsLimit={finance.state.accountRecentOperationsLimit} onRecentOperationsLimitChange={finance.setAccountRecentOperationsLimit}/></>} {section==="operations"&&<div className="operation-settings-accordions"><details open><summary>Учёт событий</summary><EventAccountingSettings finance={finance}/></details><details><summary>Категории</summary><CategoryManager categories={finance.state.categories} accounts={finance.state.accounts} rules={finance.state.categorizationRules??[]} onAdd={finance.addCategory} onUpdate={finance.updateCategory} onArchive={finance.archiveCategory} onMerge={finance.mergeCategory} onMove={finance.moveCategory} onRule={finance.upsertCategorizationRule} onDeleteRule={finance.deleteCategorizationRule}/></details></div>} {section==="chat"&&<><SettingsInfo title="Умный чат и голос" text="Простые операции обрабатываются бесплатно на устройстве, неоднозначные — экономичной моделью, сложные составные запросы — наиболее точной. При отсутствии сети или оплаты всегда работает локальный парсер."/><ChatDefaultsSettings finance={finance}/><CategorizationRuleManager categories={finance.state.categories} accounts={finance.state.accounts} rules={finance.state.categorizationRules??[]} onAdd={finance.addCategory} onUpdate={finance.updateCategory} onArchive={finance.archiveCategory} onMerge={finance.mergeCategory} onMove={finance.moveCategory} onRule={finance.upsertCategorizationRule} onDeleteRule={finance.deleteCategorizationRule}/></>} {section==="forecast"&&<SettingsInfo title="Настройки прогноза" text="Правила прогнозов, повторяющиеся события и подписки находятся во вкладке «Операции → Прогноз». Реальные операции создаются только после подтверждения."/>} {section==="data"&&<><SettingsInfo title="Данные под вашим контролем" text="Импорт сначала показывает план изменений. Экспорт не изменяет данные, а резервную копию можно проверить до восстановления."/><SmartImportWizard state={finance.state} onCommit={finance.commitSmartImport} onRollback={finance.rollbackSmartImport} onMoneyOkImport={finance.importTransactions}/><section className="panel settings-panel data-export-panel"><div className="panel-title"><div><h2>Экспорт операций</h2><small>Скачайте операции в CSV для Excel, Numbers или Google Таблиц.</small></div></div><button className="primary data-export-button" onClick={finance.exportCsv}><Download size={18}/>Экспортировать CSV</button></section><details className="legacy-import"><summary>Ручной импорт CSV/TSV</summary><TransactionImportPanel state={finance.state} onImport={finance.importTransactions}/></details><BackupPanel state={finance.state} onExport={finance.exportBackup} onImport={finance.importBackup}/></>} {section==="additional"&&<><MobileSettings forecasts={finance.state.forecasts} syncStatus={finance.syncStatus} syncKey={finance.syncKey} dataCounts={userDataCounts(finance.state)} onConfigureSync={finance.configureSync} onSync={finance.syncNow} onClearUserData={finance.clearSelectedUserData}/><AuditHistory events={finance.state.auditEvents??[]} title="Журнал всех изменений"/></>}</div></div>;
  return <div className="settings-workspace"><section className="panel settings-menu"><div className="panel-title"><div><h2>Настройки</h2><small>Выберите раздел</small></div></div><nav className="settings-section-list">{sections.map(item=><button onClick={()=>setSection(item.id)} key={item.id}>{item.id==="chat"&&<CashCatIcon className="settings-section-icon"/>}<span><b>{item.label}</b><small>{item.description}</small></span><ChevronRight size={20}/></button>)}</nav></section></div>
}
function SettingsWorkspace({finance,initialSection,assistantIntent,initialRuleDraft,onRuleDraftConsumed,onCreateLoanFromScenario}:{finance:ReturnType<typeof useFinance>;initialSection?:SettingsSection|null;assistantIntent?:"text"|"receipt";initialRuleDraft?:Partial<Pick<CategorizationRule,"text"|"categoryId">>;onRuleDraftConsumed?:()=>void;onCreateLoanFromScenario?:(scenario:FinancialScenario)=>void}){
  const [section,setSection]=useState<SettingsSection|null>(initialSection??null);
  const [categorySetupOpen,setCategorySetupOpen]=useState(false);
  useEffect(()=>{if(initialSection)setSection(initialSection)},[initialSection]);
  const edgeSwipe=useEdgeSwipeBack(()=>setSection(null),Boolean(section));
  const sections:Array<{id:SettingsSection;label:string;description:string}>=[
    {id:"assistant",label:"Помощник",description:"Текст, голос, чеки и история"},
    {id:"data",label:"Мои данные",description:"Импорт, backup, восстановление и экспорт"},
    {id:"security",label:"Безопасность и синхронизация",description:"Хранение, приватность и состояние данных"},
    {id:"automation",label:"Автоматизация",description:"AI, правила и автокатегоризация"},
    {id:"accounts",label:"Счета",description:"Типы счетов, поля и архив"},
    {id:"references",label:"Справочники",description:"Категории, валюты и курсы"},
    {id:"appearance",label:"Настройки аналитики",description:"Аналитика и календарь"}
  ];
  if(section==="references"&&categorySetupOpen)return <CategorySetupScreen finance={finance} onBack={()=>setCategorySetupOpen(false)}/>;
  if(section)return <div className={`settings-section-screen edge-swipe-surface ${section==="assistant"?"assistant-screen chat-screen":""}`} data-scroll-lock-overlay={section==="assistant"?"":undefined} {...edgeSwipe}>{section==="assistant"&&<ModalScrollLock/>}<header className="settings-screen-head"><button className="settings-back" aria-label="Назад" onClick={()=>setSection(null)}><ArrowLeft size={20}/><span>Назад</span></button><div><h1>{sections.find(item=>item.id===section)?.label}</h1><small>{sections.find(item=>item.id===section)?.description}</small></div></header><div className="settings-section-content">
    {section==="assistant"&&<Chat finance={finance} initialAction={assistantIntent} initialRuleDraft={initialRuleDraft} onRuleDraftConsumed={onRuleDraftConsumed} onCreateLoanFromScenario={onCreateLoanFromScenario}/>}
    {section==="data"&&<><SettingsInfo title="Данные под вашим контролем" text="Импорт и восстановление всегда показывают проверку до записи. Экспорт не изменяет данные."/><SmartImportWizard state={finance.state} onCommit={finance.commitSmartImport} onRollback={finance.rollbackSmartImport} onMoneyOkImport={finance.importTransactions}/><BackupPanel state={finance.state} onExport={finance.exportBackup} onImport={finance.importBackup}/><section className="panel settings-panel data-export-panel"><div className="panel-title"><div><h2>Экспорт операций</h2><small>CSV для Excel, Numbers или Google Таблиц.</small></div></div><button className="small-button data-export-button" onClick={finance.exportCsv}><Download size={18}/>Экспортировать CSV</button></section><details className="legacy-import"><summary>Ручной импорт CSV/TSV</summary><TransactionImportPanel state={finance.state} onImport={finance.importTransactions}/></details></>}
    {section==="security"&&<><SettingsInfo title="Безопасность и синхронизация" text="Проверьте, где хранятся данные и когда они синхронизировались в последний раз."/><MobileSettings forecasts={finance.state.forecasts} syncStatus={finance.syncStatus} syncKey={finance.syncKey} dataCounts={userDataCounts(finance.state)} onConfigureSync={finance.configureSync} onSync={finance.syncNow} onClearUserData={finance.clearSelectedUserData}/><AuditHistory events={finance.state.auditEvents??[]} title="Журнал всех изменений"/></>}
    {section==="automation"&&<><SettingsInfo title="Безопасный автоматический режим" text="FinOK выбирает подходящий способ распознавания. Финансовые записи создаются только после preview и подтверждения."/><ChatDefaultsSettings finance={finance}/><EventAccountingSettings finance={finance}/><SettingsInfo title="Правила помощника" text="Автокатегоризация теперь находится прямо в Помощнике, рядом с перепиской."/></>}
    {section==="accounts"&&<><AccountTypeSettings accounts={finance.state.accounts} definitions={finance.state.accountTypeDefinitions??[]} simplified={finance.state.simplifiedAccountTypes??false} onSimplified={finance.setSimplifiedAccountTypes} onAdd={finance.addAccountTypeDefinition} onUpdate={finance.updateAccountTypeDefinition} onMove={finance.moveAccountTypeDefinition} onDelete={finance.deleteAccountTypeDefinition} onReassign={finance.reassignAccountTypeDefinition}/><AccountSettings showArchivedData={finance.state.showArchivedData} onShowArchivedDataChange={finance.setShowArchivedData} recentOperationsLimit={finance.state.accountRecentOperationsLimit} onRecentOperationsLimitChange={finance.setAccountRecentOperationsLimit}/></>}
    {section==="references"&&<><CategoryManager categories={finance.state.categories} accounts={finance.state.accounts} rules={finance.state.categorizationRules??[]} onAdd={finance.addCategory} onUpdate={finance.updateCategory} onArchive={finance.archiveCategory} onMerge={finance.mergeCategory} onMove={finance.moveCategory} onRule={finance.upsertCategorizationRule} onDeleteRule={finance.deleteCategorizationRule}/><button type="button" className="settings-entry-row" onClick={()=>setCategorySetupOpen(true)}><span><b>Настройка категорий</b><small>Архив и последовательность</small></span><ChevronRight size={20}/></button><CurrencySettings baseCurrency={finance.state.baseCurrency} rates={finance.state.exchangeRates} accounts={finance.state.accounts} reserveAccountIds={finance.state.reserveAccountIds} onBaseCurrency={finance.setBaseCurrency} onRate={finance.upsertExchangeRate} onDeleteRate={finance.deleteExchangeRate} onReserveAccounts={finance.setReserveAccountIds}/></>}
    {section==="appearance"&&<><CalendarPreferences finance={finance}/><OverviewSettings hiddenWidgets={finance.state.hiddenDashboardWidgets} onChange={finance.setDashboardWidgetVisible} onShowAll={finance.showAllDashboardWidgets}/></>}
  </div></div>;
  return <div className="settings-workspace"><section className="panel settings-menu"><div className="panel-title"><div><h2>Настройки</h2><small>Помощник, данные и параметры приложения</small></div></div><nav className="settings-section-list">{sections.map(item=><button onClick={()=>setSection(item.id)} key={item.id}>{item.id==="assistant"&&<CashCatIcon className="settings-section-icon"/>}<span><b>{item.label}</b><small>{item.description}</small></span><ChevronRight size={20}/></button>)}</nav></section></div>
}
function CategorySetupScreen({finance,onBack}:{finance:ReturnType<typeof useFinance>;onBack:()=>void}){const edgeSwipe=useEdgeSwipeBack(onBack);return <div className="settings-section-screen category-settings-subpage edge-swipe-surface" {...edgeSwipe}><header className="settings-screen-head"><button className="settings-back" aria-label="Назад" onClick={onBack}><ArrowLeft size={20}/><span>Назад</span></button><div><h1>Настройка категорий</h1></div></header><div className="settings-section-content"><CategoryArchive categories={finance.state.categories} onRestore={id=>finance.archiveCategory(id,false)} onDelete={finance.permanentlyDeleteCategory}/><CategoryOrderManager categories={finance.state.categories} onReorder={finance.reorderCategories} onUpdate={finance.updateCategory}/></div></div>}
function SettingsInfo({title,text}:{title:string;text:string}){return <section className="panel settings-info"><div className="panel-title"><div><h2>{title}</h2><small>{text}</small></div></div></section>}
function EventAccountingSettings({finance}:{finance:ReturnType<typeof useFinance>}){const mode=finance.state.eventAccountingMode??"by_operations";return <section className="panel settings-panel"><div className="panel-title"><div><h2>Учёт событий</h2><small>Определяет, как связанные операции влияют на общую аналитику</small></div></div><div className="event-mode-options"><label className={mode==="as_event"?"active":""}><input type="radio" name="event-mode" checked={mode==="as_event"} onChange={()=>finance.setEventAccountingMode("as_event")}/><span><strong>Как отдельное событие</strong><small>В аналитике остаётся только итоговый финансовый результат события.</small></span></label><label className={mode==="by_operations"?"active":""}><input type="radio" name="event-mode" checked={mode==="by_operations"} onChange={()=>finance.setEventAccountingMode("by_operations")}/><span><strong>По операциям</strong><small>Каждый связанный доход и расход учитывается самостоятельно.</small></span></label></div></section>}
function CalendarPreferences({finance}:{finance:ReturnType<typeof useFinance>}){const settings=finance.state.calendarSettings!;return <section className="panel settings-panel"><div className="panel-title"><div><h2>Границы календаря</h2><small>Применяются к быстрым периодам и календарям</small></div></div><div className="settings-grid"><label>Первый день недели<select value={settings.firstDayOfWeek} onChange={e=>finance.setCalendarSettings({...settings,firstDayOfWeek:Number(e.target.value) as 0|1})}><option value={1}>Понедельник</option><option value={0}>Воскресенье</option></select></label><label>Первый день месяца<select value={settings.firstDayOfMonth} onChange={e=>finance.setCalendarSettings({...settings,firstDayOfMonth:Number(e.target.value)})}>{Array.from({length:28},(_,index)=><option key={index+1} value={index+1}>{index+1}</option>)}</select></label></div></section>}
function ChatDefaultsSettings({finance}:{finance:ReturnType<typeof useFinance>}){const defaults=finance.state.chatDefaults??{currency:finance.state.baseCurrency};return <section className="panel settings-panel chat-defaults"><div className="panel-title"><div><h2>Параметры по умолчанию</h2><small>Применяются, только если вы не назвали значение в сообщении</small></div></div><div className="settings-grid"><label>Счёт<select value={defaults.accountId??""} onChange={event=>finance.setChatDefaults({...defaults,accountId:event.target.value||undefined})}><option value="">Не выбран</option>{finance.state.accounts.filter(item=>!item.archived).map(item=><option value={item.id} key={item.id}>{item.icon} {item.name}</option>)}</select></label><label>Валюта<select value={defaults.currency} onChange={event=>finance.setChatDefaults({...defaults,currency:event.target.value})}>{SUPPORTED_CURRENCIES.map(currency=><option key={currency}>{currency}</option>)}</select></label><div className="chat-default-date"><span>Дата</span><strong>Сегодня автоматически</strong><small>Явно названная дата всегда имеет приоритет</small></div></div></section>}

function Accounts({
  finance,
  mode,
  onAdd,
  onQuickTransaction,
  onAddProduct,
  onBuyAsset,
  onSellAsset
  ,onPriceAsset
  ,marketQuotes
  ,openAccountId
  ,onOpenAccountHandled
}: {
  finance: ReturnType<typeof useFinance>;
  mode:"accounts"|"debts"|"deposits"|"investments"|"archive";
  onAdd: () => void;
  onQuickTransaction:(accountId:string,type:"income"|"expense"|"transfer")=>void;
  onAddProduct: (type: FinancialProductType) => void;
  onBuyAsset: () => void;
  onSellAsset: (id: string) => void;
  onPriceAsset: (id: string) => void;
  marketQuotes:ReturnType<typeof useMarketQuotes>;
  openAccountId?:string|null;
  onOpenAccountHandled?:()=>void;
}) {
  const [reconcileAccountId,setReconcileAccountId]=useState<string|null>(null);
  const [selectedAccountId,setSelectedAccountId]=useState<string|null>(null);
  const [editingAccountTransactionId,setEditingAccountTransactionId]=useState<string|null>(null);
  const [editingAccountId,setEditingAccountId]=useState<string|null>(null);
  const [accountMenuId,setAccountMenuId]=useState<string|null>(null);
  const [pendingAccountArchiveDeleteId,setPendingAccountArchiveDeleteId]=useState<string|null>(null);
  const [pendingProductArchiveDeleteId,setPendingProductArchiveDeleteId]=useState<string|null>(null);
  useEffect(()=>{if(!openAccountId)return;if(finance.state.accounts.some(account=>account.id===openAccountId)){setSelectedAccountId(openAccountId);onOpenAccountHandled?.()}},[finance.state.accounts,onOpenAccountHandled,openAccountId]);
  // Every Account stays in the Accounts presentation. Liquidity remains a financial
  // concept used only for the available-balance summary, not a tab filter.
  const activeAccounts = finance.state.accounts.filter(account => !account.archived);
  const liquidAccounts = activeAccounts.filter(isLiquidAccount);
  const investmentAccounts = finance.state.accounts.filter(account => !account.archived&&account.baseKind==="investment");
  const archivedAccounts = finance.state.accounts.filter(account => account.archived);
  const archivedProducts = finance.state.products.filter(product => product.archived || product.recordStatus==="deleted" || product.recordStatus==="cancelled");
  const balanceDate=todayDateOnly();
  const activeConversions=liquidAccounts.map(account=>({account,value:convertCurrency(finance.balances[account.id]??0,account.currency,finance.state.baseCurrency,balanceDate,finance.state.exchangeRates)}));
  const activeTotal = activeConversions.reduce((sum,item)=>sum+(item.value??0),0);
  const unconvertedAccounts=activeConversions.filter(item=>item.value===undefined);
  const selectedAccount=selectedAccountId?finance.state.accounts.find(account=>account.id===selectedAccountId):undefined;
  const editingAccountTransaction=editingAccountTransactionId?finance.state.transactions.find(transaction=>transaction.id===editingAccountTransactionId):undefined;

  if(selectedAccount)return <><AccountDetail account={selectedAccount} balance={finance.balances[selectedAccount.id]??0} transactions={finance.state.transactions.filter(transaction=>transactionHasAccountEntry(transaction,selectedAccount.id))} recentOperationsLimit={finance.state.accountRecentOperationsLimit??3} reconciliations={(finance.state.reconciliations??[]).filter(item=>item.accountId===selectedAccount.id)} auditEvents={(finance.state.auditEvents??[]).filter(event=>event.entityType==="account"&&event.entityId===selectedAccount.id)} onQuickTransaction={type=>onQuickTransaction(selectedAccount.id,type)} onOpenTransaction={setEditingAccountTransactionId} onBack={()=>setSelectedAccountId(null)} onReconcile={()=>{setSelectedAccountId(null);setReconcileAccountId(selectedAccount.id)}} onEdit={()=>setEditingAccountId(selectedAccount.id)} onArchive={value=>finance.archiveAccount(selectedAccount.id,value)} onDelete={()=>{if(!confirm(`Удалить счёт «${selectedAccount.name}»?`))return;if(finance.deleteAccount(selectedAccount.id))setSelectedAccountId(null);else alert("Счёт связан с финансовой историей. Переместите его в архив.")}}/>{editingAccountTransaction&&<TransactionEditor transaction={editingAccountTransaction} accounts={finance.state.accounts.filter(account=>!account.archived)} categories={finance.state.categories} auditEvents={(finance.state.auditEvents??[]).filter(event=>event.entityType==="transaction"&&event.entityId===editingAccountTransaction.id)} onSave={transaction=>finance.updateTransaction(editingAccountTransaction.id,transaction)} onArchive={()=>{finance.archiveTransaction(editingAccountTransaction.id);setEditingAccountTransactionId(null)}} onRestore={()=>finance.archiveTransaction(editingAccountTransaction.id,false)} onDelete={()=>{if(!confirm("Удалить операцию навсегда?"))return;const result=finance.permanentlyDeleteTransaction(editingAccountTransaction.id);if(!result.ok){alert(result.error);return}setEditingAccountTransactionId(null)}} onClose={()=>setEditingAccountTransactionId(null)}/>} {editingAccountId&&<AccountForm initialAccount={finance.state.accounts.find(item=>item.id===editingAccountId)} typeDefinitions={finance.state.accountTypeDefinitions} simplifiedAccountTypes={finance.state.simplifiedAccountTypes} onCreateTypeDefinition={finance.addAccountTypeDefinition} onSubmit={patch=>finance.saveAccountEditor(editingAccountId,patch)} onClose={()=>setEditingAccountId(null)}/>}</>;

  return (
    <>
      {mode === "accounts" && (
        <>
      <section className="accounts-compact-summary"><div><span>Доступный баланс</span><strong>{formatMoney(activeTotal,finance.state.baseCurrency)}</strong><small>{liquidAccounts.length} {liquidAccounts.length===1?"активный счёт":"активных счёта"}. Кредитные карты и рассрочки остаются счетами, а кредиты — отдельными продуктами.</small>{unconvertedAccounts.length>0&&<small className="warning">Не учтено без курса: {unconvertedAccounts.map(item=>`${formatMoney(finance.balances[item.account.id]??0,item.account.currency)} (${item.account.name})`).join(", ")}</small>}</div><button className="primary" onClick={onAdd}><Plus size={17}/> Счёт</button></section>

      <section className="panel">
        <div className="panel-title">
          <h2>Все счета</h2>
          <span>{activeAccounts.length}</span>
        </div>
        <div className="account-list">
          {activeAccounts.map(account => {
            const accountTypeDefinition=definitionForAccount(account,finance.state.accountTypeDefinitions??[]);
            const accountTypeLabel=accountTypeDefinition?.name??ACCOUNT_TYPES.find(type => type.value === account.type)?.label??"Счёт";
            const balance=finance.balances[account.id]??0;
            const presentation=isCreditAccount(account)?creditAccountBalancePresentation(balance):undefined;

            return (
              <div className="account-card compact" data-account-id={account.id} data-balance-kind={presentation?.kind??"balance"} key={account.id} role="button" tabIndex={0} onClick={()=>setSelectedAccountId(account.id)} onKeyDown={event=>{if(event.key==="Enter")setSelectedAccountId(account.id)}}>
                <div className="account-card-main">
                  <span className="account-icon">{account.icon}</span>
                  <div>
                    <strong>{account.name}</strong>
                    <small>{accountTypeLabel} · {account.currency}</small>
                  </div>
                </div>
                <b className="compact-account-balance">{formatMoney(presentation?.amount??balance, account.currency)}</b>
                <div className="account-overflow"><button aria-label="Действия со счётом" onClick={event=>{event.stopPropagation();setAccountMenuId(value=>value===account.id?null:account.id)}}>•••</button>{accountMenuId===account.id&&<div className="account-menu" onClick={event=>event.stopPropagation()}><button onClick={()=>setSelectedAccountId(account.id)}>Открыть</button><button onClick={()=>{setReconcileAccountId(account.id);setAccountMenuId(null)}}>Сверить баланс</button><button onClick={()=>finance.archiveAccount(account.id,true)}>В архив</button><button className="danger" onClick={()=>{if(confirm(`Удалить счёт «${account.name}»?`)&&!finance.deleteAccount(account.id))alert("Счёт связан с финансовой историей. Переместите его в архив.")}}>Удалить</button></div>}</div>
              </div>
            );
          })}
          {!activeAccounts.length && <div className="empty actionable-empty"><b>Счетов пока нет</b><span>Добавьте карту, наличные или накопления — здесь появится доступный баланс.</span><button className="primary" onClick={onAdd}>Добавить счёт</button></div>}
        </div>
      </section>
        </>
      )}

      {mode === "debts" && <Products finance={finance} onAdd={onAddProduct} fixedType="loan"/>}

      {mode === "deposits" && <Products finance={finance} onAdd={onAddProduct} fixedType="deposit" />}

      {mode === "investments" && <><section className="panel"><div className="panel-title"><div><h2>Инвестиционные счета</h2><small>Счета с финансовой природой investment</small></div><span>{investmentAccounts.length}</span></div><div className="account-list">{investmentAccounts.map(account=><button className="account-card compact" data-account-id={account.id} data-balance-kind="balance" key={account.id} onClick={()=>setSelectedAccountId(account.id)}><div className="account-card-main"><span className="account-icon">{account.icon}</span><div><strong>{account.name}</strong><small>Инвестиционный счёт · {account.currency}</small></div></div><b className="compact-account-balance">{formatMoney(finance.balances[account.id]??0,account.currency)}</b></button>)}{!investmentAccounts.length&&<div className="empty">Инвестиционных счетов пока нет.</div>}</div></section><Portfolio finance={finance} onBuy={onBuyAsset} onSell={onSellAsset} onPrice={onPriceAsset} marketQuotes={marketQuotes}/></>}

      {mode === "archive" && (
        <section className="panel">
          <div className="panel-title"><div><h2>Архив</h2><small>История и расчёты сохранены</small></div><span>{archivedAccounts.length + archivedProducts.length}</span></div>
          <div className="archive-list">
            {archivedAccounts.map(account => {const deleted=account.recordStatus==="deleted";return <div className="archive-row" key={account.id}><span>{account.icon}</span><div><strong>{account.name}</strong><small>Счёт · {formatMoney(finance.balances[account.id] ?? 0, account.currency)} · <em className={deleted?"deleted-status":""}>{deleted?"Удалён":"В архиве"}</em></small></div>{pendingAccountArchiveDeleteId===account.id?<span className="archive-inline-confirm"><b>{deleted?"Удалить навсегда вместе с операциями?":"Удалить и отключить связанные операции?"}</b><button className="danger" onClick={()=>{if(deleted){const result=finance.permanentlyDeleteAccount(account.id);if(!result.ok)alert(result.error)}else finance.deleteAccount(account.id);setPendingAccountArchiveDeleteId(null)}}>Да</button><button onClick={()=>setPendingAccountArchiveDeleteId(null)}>Нет</button></span>:<><button className="small-button" onClick={() => finance.archiveAccount(account.id, false)}>Восстановить</button><button className="archive-delete-icon" aria-label={deleted?"Удалить навсегда":"Удалить из архива"} onClick={()=>setPendingAccountArchiveDeleteId(account.id)}><Trash2 size={16}/></button></>}</div>})}
            {archivedProducts.map(product => {const deleted=product.recordStatus==="deleted";return <div className="archive-row" key={product.id}><span>{product.type === "loan" ? "🏦" : "💰"}</span><div><strong>{product.name}</strong><small>{productTypeLabel(product.type)} · {formatMoney(product.principal, product.currency)} · <em className={deleted?"deleted-status":""}>{deleted?"Удалён":"В архиве"}</em></small></div>{pendingProductArchiveDeleteId===product.id?<span className="archive-inline-confirm"><b>{deleted?"Удалить навсегда вместе с операциями?":"Удалить и отключить связанные операции?"}</b><button className="danger" onClick={()=>{if(deleted){const result=finance.permanentlyDeleteProduct(product.id);if(!result.ok)alert(result.error)}else finance.deleteProduct(product.id,"Удалено из архива");setPendingProductArchiveDeleteId(null)}}>Да</button><button onClick={()=>setPendingProductArchiveDeleteId(null)}>Нет</button></span>:<><button className="small-button" onClick={() => finance.archiveProduct(product.id, false)}>Восстановить</button><button className="archive-delete-icon" aria-label={deleted?"Удалить навсегда":"Удалить из архива"} onClick={()=>setPendingProductArchiveDeleteId(product.id)}><Trash2 size={16}/></button></>}</div>})}
            {!archivedAccounts.length && !archivedProducts.length && <div className="empty">Архив пока пуст.</div>}
          </div>
        </section>
      )}
      {reconcileAccountId&&<ReconciliationForm account={finance.state.accounts.find(item=>item.id===reconcileAccountId)!} balanceAt={date=>finance.accountBalanceAt(reconcileAccountId,date)} onSubmit={value=>{finance.reconcileAccount({...value,accountId:reconcileAccountId});setReconcileAccountId(null)}} onClose={()=>setReconcileAccountId(null)}/>}
    </>
  );
}

function AccountDetail({account,balance,transactions,reconciliations,auditEvents,recentOperationsLimit,onQuickTransaction,onOpenTransaction,onBack,onReconcile,onEdit,onArchive,onDelete}:{account:Account;balance:number;transactions:Transaction[];reconciliations:AccountReconciliation[];auditEvents:AuditEvent[];recentOperationsLimit:number;onQuickTransaction:(type:"income"|"expense"|"transfer")=>void;onOpenTransaction:(id:string)=>void;onBack:()=>void;onReconcile:()=>void;onEdit:()=>void;onArchive:(value:boolean)=>void;onDelete:()=>void}){
  const accountType=ACCOUNT_TYPES.find(type=>type.value===account.type);
  const edgeSwipe=useEdgeSwipeBack(onBack);
  const today=todayDateOnly(),recent=transactions.filter(transaction=>isEffectiveOperation(transaction,today)).sort((left,right)=>right.date.localeCompare(left.date)||right.id.localeCompare(left.id)).slice(0,recentOperationsLimit),terms=resolveAccountTermsAtDate(account.baseTerms,account.termsChanges,today),card=account.baseKind==="credit_card"?creditCardSnapshot(balance,terms,today):undefined,grace=card?getGracePeriodState(account,transactions,today,balance):undefined,withdrawal=card?terms.withdrawalLimitRules?.map(rule=>({rule,usage:withdrawalUsage(transactions,[],account.id,rule,today)})):undefined;
  return <div className="account-detail-screen edge-swipe-surface" {...edgeSwipe}>
    <header className="account-detail-header"><button onClick={onBack}><ArrowLeft size={20}/>Назад</button><div><h2>{account.icon} {account.name}</h2><small>{accountType?.label??"Счёт"} · {account.currency}</small></div><label className="account-archive-toggle"><span>{account.archived?"В архиве":"Архив"}</span><input type="checkbox" checked={Boolean(account.archived)} onChange={event=>onArchive(event.target.checked)}/><i aria-hidden="true"/></label></header>
    <section className="account-detail-balance">{card?<><span>Задолженность</span><strong>{formatMoney(card.debt,account.currency)}</strong><small>Доступно {formatMoney(card.availableCredit,account.currency)} из {formatMoney(card.creditLimit,account.currency)}</small></>:<><span>Текущий баланс</span><strong>{formatMoney(balance,account.currency)}</strong><small>Начальный баланс {formatMoney(account.initialBalance,account.currency)}</small></>}</section>
    {card&&<section className="panel account-terms-card"><div className="panel-title"><div><h2>Условия</h2><small>Текущая версия на {formatDate(today)}</small></div></div><div className="asset-detail-metrics"><div><span>Кредитный лимит</span><b>{card.creditLimit?formatMoney(card.creditLimit,account.currency):"Не настроен"}</b></div><div><span>Доступно</span><b>{card.creditLimit===0?"Не настроен":formatMoney(card.availableCredit,account.currency)}</b></div><div><span>Ставка</span><b>{terms.creditCard?.annualRate===undefined?"Не задана":`${terms.creditCard.annualRate}%`}</b></div><div><span>Мин. платёж</span><b>{card.minimumPayment?`${formatMoney(card.minimumPayment,account.currency)}${card.nextPaymentDate?` до ${formatDate(card.nextPaymentDate)}`:""}`:"Не настроен"}</b></div><div><span>Льготный период</span><b>{grace?`до ${formatDate(grace.endDate)} · ${grace.daysRemaining} дн.`:"Не настроен"}</b></div>{withdrawal?.map(({rule,usage},index)=><div key={index}><span>Лимит наличных</span><b>{formatMoney(usage.remaining,account.currency)} из {formatMoney(rule.limitAmount,account.currency)}</b></div>)}</div></section>}
    <div className="account-daily-actions"><button onClick={()=>onQuickTransaction("income")}>＋ Доход</button><button onClick={()=>onQuickTransaction("expense")}>− Расход</button><button onClick={()=>onQuickTransaction("transfer")}>⇄ Перевод</button></div>
    <section className="panel account-action-list"><button onClick={onEdit}><span><b>Редактировать данные и условия</b><small>Название, тип, валюта, иконка и действующие условия</small></span><ChevronRight size={18}/></button><button onClick={onReconcile}><span><b>Сверить баланс</b><small>Сравнить расчётный остаток с фактическим</small></span><ChevronRight size={18}/></button></section>
    {recentOperationsLimit>0&&<section className="panel"><div className="panel-title"><div><h2>Последние операции</h2><small>{recentOperationsLimit===1?"Одно последнее движение":`Последние ${recentOperationsLimit} движений`}</small></div></div><div className="account-recent-transactions">{recent.map(transaction=>{const part=transaction.parts?.find(item=>item.accountId===account.id),amount=part?.amount??transactionScopedBaseAmount(transaction,account.id),sign=part?.direction===undefined?(transaction.type==="income"||transaction.type==="reimbursement"?"+":"−"):(part.direction==="in"?"+":"−");return <button type="button" key={transaction.id} onClick={()=>onOpenTransaction(transaction.id)}><span>{transaction.type==="income"?"💰":transaction.type==="reimbursement"?"↩️":transaction.type==="transfer"?"⇄":"🧾"}</span><span><strong>{transaction.title||transaction.comment||transactionTypeLabel(transaction.type)}</strong><small>{formatDate(transaction.date)}{transaction.recordStatus==="archived"?" · В архиве":""}</small></span><b className={sign==="+"?"income":"expense"}>{sign}{formatMoney(amount,part?.currency??account.currency)}</b></button>})}{!recent.length&&<div className="empty">Операций по счёту пока нет.</div>}</div></section>}
    <CombinedAccountHistory account={account} auditEvents={auditEvents}/>
    <ReconciliationHistory account={account} reconciliations={reconciliations}/>
    <div className="account-danger-action"><span><b>Удаление счёта</b><small>Доступно только если нет связанных данных</small></span><button className="danger" onClick={onDelete}>Удалить</button></div>
  </div>
}
function CombinedAccountHistory({account,auditEvents}:{account:Account;auditEvents:AuditEvent[]}){const today=todayDateOnly(),items=getCombinedAccountHistory(account,auditEvents);return <details className="audit-history account-combined-history"><summary>История условий и изменений ({items.length})</summary>{items.length?<div className="audit-list">{items.map(item=>{if(item.kind==="account"){const event=item.event;return <div className="audit-row" key={item.id}><span className={`audit-action ${event.action}`}>{auditActionLabel(event.action)}</span><div><strong>{event.action==="update"?"Изменены данные":auditEventTitle(event)}</strong><small>{new Date(event.createdAt).toLocaleString("ru-RU")}</small>{event.details&&<small>{event.details}</small>}{auditChangeSummary(event)&&<small>{auditChangeSummary(event)}</small>}</div></div>}const change=item.change,status=accountTermsDisplayStatus(change,today),without=(account.termsChanges??[]).filter(candidate=>candidate.id!==change.id),before=resolveAccountTermsAtDate(account.baseTerms,without,change.effectiveFrom),after=resolveAccountTermsAtDate(account.baseTerms,[...without,change],change.effectiveFrom);return <div className="audit-row" key={item.id}><span className={`reconciliation-status ${status}`}>{status==="scheduled"?"Запланировано":status==="cancelled"?"Отменено":"Действует"}</span><div><strong>Изменены условия</strong><small>{new Date(item.occurredAt).toLocaleString("ru-RU")} · действуют с {formatDate(change.effectiveFrom)}</small>{accountTermsChangeSummary(before,after).map(summary=><small key={summary.key}>{summary.label}: {summary.before} → {summary.after}</small>)}{change.note&&<small>{change.note}</small>}</div></div>})}</div>:<div className="empty">Изменений пока нет.</div>}</details>}
function transactionTypeLabel(type:TransactionType){return type==="income"?"Доход":type==="expense"?"Расход":type==="reimbursement"?"Возмещение расхода":type==="transfer"?"Перевод":"Инвестиция"}

function ReconciliationForm({account,balanceAt,onSubmit,onClose}:{account:Account;balanceAt:(date:string)=>number;onSubmit:(value:{date:string;actualBalance:number;comment?:string;confirmed:boolean;createAdjustment:boolean})=>void;onClose:()=>void}){
  const [date,setDate]=useState(todayDateOnly);const [actual,setActual]=useState("");const [comment,setComment]=useState("");const [confirmed,setConfirmed]=useState(true);const [createAdjustment,setCreateAdjustment]=useState(true);const calculated=balanceAt(date);const actualNumber=Number(actual);const difference=Number.isFinite(actualNumber)?actualNumber-calculated:0;
  const formId="reconciliation-form";
  return <MobileSheet open title="Сверка счёта" onClose={onClose} formId={formId} className="form-sheet" onSubmit={event=>{event.preventDefault();if(!actual||!Number.isFinite(actualNumber))return;onSubmit({date,actualBalance:actualNumber,comment:comment||undefined,confirmed,createAdjustment})}} footer={<button type="submit" form={formId} className="primary-button">Сохранить сверку</button>}><p>{account.icon} <b>{account.name}</b> · {account.currency}</p><label>Дата сверки<FinokDateField value={date} onChange={setDate} label="Дата сверки"/></label><label>Фактический баланс<input autoFocus inputMode="decimal" value={actual} onChange={event=>setActual(event.target.value.replace(",","."))} placeholder="0" required/></label><div className="reconciliation-preview"><span>Рассчитано <b>{formatMoney(calculated,account.currency)}</b></span><span>Разница <b className={difference===0?"income":"expense"}>{formatMoney(difference,account.currency)}</b></span></div><label>Комментарий<textarea value={comment} onChange={event=>setComment(event.target.value)} placeholder="Например, остаток из банковского приложения"/></label><label className="check-row"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>Подтверждаю сверку</label><label className="check-row"><input type="checkbox" checked={createAdjustment} disabled={!confirmed||Math.abs(difference)<0.000001} onChange={event=>setCreateAdjustment(event.target.checked)}/>Создать корректирующую запись на сумму разницы</label></MobileSheet>
}

function ReconciliationHistory({account,reconciliations}:{account:Account;reconciliations:AccountReconciliation[]}){if(!reconciliations.length)return null;return <details className="reconciliation-history"><summary>Сверки ({reconciliations.length})</summary><div className="audit-list">{reconciliations.map(item=><div className="reconciliation-row" key={item.id}><span className={`reconciliation-status ${item.status}`}>{reconciliationLabel(item.status)}</span><div><strong>{item.date} · факт {formatMoney(item.actualBalance,account.currency)}</strong><small>расчёт {formatMoney(item.calculatedBalance,account.currency)} · разница {formatMoney(item.difference,account.currency)}</small>{item.comment&&<small>{item.comment}</small>}</div></div>)}</div></details>}
function reconciliationLabel(status:string){return status==="matched"?"Совпадает":status==="discrepancy"?"Есть расхождение":status==="fixed"?"Исправлено":"Не сверено"}

function Forecasts({ finance, onAdd, fixedTab,fullEventsOpen,onFullEventsChange }: { finance: ReturnType<typeof useFinance>; onAdd: () => void;fixedTab?:"events"|"subscriptions";fullEventsOpen?:boolean;onFullEventsChange?:(open:boolean)=>void }) {
  const [forecastTab,setForecastTab]=useState<"events"|"subscriptions">(fixedTab??"events");
  useEffect(()=>{if(fixedTab)setForecastTab(fixedTab)},[fixedTab]);
  const [selectedSubscriptionId,setSelectedSubscriptionId]=useState<string|null>(null);
  const [daysInput, setDaysInput] = useState("90");
  const [showForecastRules,setShowForecastRules]=useState(false),[localShowAllEvents,setLocalShowAllEvents]=useState(false);
  const [editingOccurrence,setEditingOccurrence]=useState<ReturnType<typeof forecastOccurrences>[number]|null>(null);
  const {chooseDate,datePicker}=useDatePickerPrompt();
  const showAllEvents=fullEventsOpen??localShowAllEvents;
  const setShowAllEvents=onFullEventsChange??setLocalShowAllEvents;
  const forecastDays = clampForecastDays(daysInput);
  const today = todayDateOnly();
  const horizon = addDays(today, forecastDays);
  const occurrences = useMemo(
    () => forecastOccurrences(finance.state.forecasts, today, horizon, {applyOccurrenceActions:true}).sort((a, b) => a.date.localeCompare(b.date)),
    [finance.state.forecasts, today, horizon]
  );
  const cashFlows = useMemo(() => forecastCashFlows({forecasts:finance.state.forecasts,transactions:finance.state.transactions,accounts:finance.state.accounts.filter(account=>!account.archived),from:addDays(today,1),to:horizon,baseCurrency:finance.state.baseCurrency,rates:finance.state.exchangeRates}), [finance.state.accounts, finance.state.baseCurrency, finance.state.exchangeRates, finance.state.forecasts, finance.state.transactions, horizon, today]);
  const forecastIncome = cashFlows.filter(item => item.type === "income").reduce((sum, item) => sum + item.baseAmount, 0);
  const forecastExpense = cashFlows.filter(item => item.type === "expense").reduce((sum, item) => sum + item.baseAmount, 0);
  const currentForecastBalance=finance.state.accounts.filter(account=>!account.archived).reduce((sum,account)=>sum+(convertCurrency(finance.balances[account.id]??0,account.currency,finance.state.baseCurrency,today,finance.state.exchangeRates)??0),0);
  const endingForecastBalance=currentForecastBalance+forecastIncome-forecastExpense;
  const subscriptions=finance.state.forecasts.filter(item=>item.isSubscription&&item.type==="expense");
  const monthlyIncome=finance.state.transactions.filter(item=>item.type==="income"&&isEffectiveOperation(item,today)&&item.date>=addMonths(today,-3)).reduce((sum,item)=>sum+(item.baseAmount??item.amount),0)/3;
  const subscriptionMonthlyBase=subscriptions.filter(item=>item.subscriptionStatus==="active").reduce((sum,item)=>{const account=finance.state.accounts.find(account=>account.id===item.accountId);const monthly=forecastMonthlyAmount(item);return sum+(forecastAmountInCurrency({...item,amount:monthly},finance.state.baseCurrency,today,finance.state.exchangeRates,account,finance.state.baseCurrency)??0)},0);
  const suggestions=subscriptionSuggestions(finance.state.transactions,finance.state.forecasts,today);
  const selectedSubscription=selectedSubscriptionId?subscriptions.find(item=>item.id===selectedSubscriptionId):undefined;

  if(selectedSubscription)return <SubscriptionDetail forecast={selectedSubscription} accounts={finance.state.accounts.filter(account=>!account.archived)} categories={finance.state.categories.filter(category=>!category.archived)} baseCurrency={finance.state.baseCurrency} rates={finance.state.exchangeRates} onBack={()=>setSelectedSubscriptionId(null)} onSave={patch=>finance.updateForecast(selectedSubscription.id,patch)}/>;
  if(showForecastRules)return <ForecastRulesScreen finance={finance} daysInput={daysInput} onDaysInput={setDaysInput} onBack={()=>setShowForecastRules(false)} onAdd={onAdd}/>;
  if(showAllEvents)return <><ForecastEventsScreen finance={finance} today={today} onBack={()=>setShowAllEvents(false)} onOpenOccurrence={setEditingOccurrence}/>{editingOccurrence&&<ForecastOccurrenceEditor finance={finance} occurrence={editingOccurrence} onClose={()=>setEditingOccurrence(null)}/>}</>;
  if(fixedTab==="subscriptions"&&!subscriptions.length)return <><section className="operation-view-intro"><div><h2>Подписки</h2><small>Регулярные расходы и ближайшие списания</small></div></section><section className="purpose-empty"><span>🔁</span><h2>Подписок пока нет</h2><p>Добавьте регулярный расход — здесь появятся стоимость в месяц и ближайшая дата.</p><button className="primary" onClick={onAdd}><Plus size={18}/> Добавить подписку</button></section></>;
  if(fixedTab==="events"&&!finance.state.forecasts.length)return <><section className="operation-view-intro"><div><h2>Прогноз баланса</h2><small>Будущий баланс и правила ожидаемых платежей</small></div></section><div className="forecast-actions" aria-label="Действия прогноза"><button className="small-button" onClick={()=>setShowForecastRules(true)}><SlidersHorizontal size={16}/> Правила прогноза</button><button className="small-button" onClick={onAdd}><Plus size={16}/> Создать</button></div><section className="purpose-empty"><span>📈</span><h2>Прогноз появится после первого события</h2><p>Создайте ожидаемый доход или расход, чтобы увидеть будущий баланс.</p><button className="primary" onClick={onAdd}><Plus size={18}/> Создать событие</button></section><NotificationSettings finance={finance}/></>;

  return (
    <>
      <section className="operation-view-intro" aria-labelledby="forecast-title"><div><h2 id="forecast-title">{forecastTab==="subscriptions"?"Подписки":"Прогноз баланса"}</h2><small>{forecastTab==="subscriptions"?"Регулярные расходы и ближайшие списания":"Будущий баланс и правила ожидаемых платежей"}</small></div></section>
      {!fixedTab&&<div className="subtabs"><button className={forecastTab==="events"?"active":""} onClick={()=>setForecastTab("events")}>События</button><button className={forecastTab==="subscriptions"?"active":""} onClick={()=>setForecastTab("subscriptions")}>Подписки</button></div>}
      {forecastTab==="subscriptions"&&<><div className="summary-grid"><article className="summary primary-card"><span>Подписки в месяц</span><strong>{formatMoney(subscriptionMonthlyBase)}</strong></article><article className="summary"><span>Стоимость в год</span><strong>{formatMoney(subscriptionMonthlyBase*12)}</strong></article><article className="summary"><span>Доля от дохода</span><strong>{monthlyIncome>0?`${(subscriptionMonthlyBase/monthlyIncome*100).toFixed(1)}%`:"—"}</strong></article></div><section className="panel"><div className="panel-title"><div><h2>Подписки и регулярные платежи</h2><small>Нажмите на карточку, чтобы посмотреть или изменить</small></div><button className="small-button" onClick={onAdd}><Plus size={16}/>Добавить</button></div><div className="subscription-list">{subscriptions.map(item=>{const account=finance.state.accounts.find(account=>account.id===item.accountId);const currency=forecastCurrency(item,account,finance.state.baseCurrency);const next=forecastOccurrences([item],today,addMonths(today,24))[0]?.date;const monthly=forecastMonthlyAmount(item);const growth=item.previousAmount&&item.previousAmount>0?(item.amount/item.previousAmount-1)*100:undefined;return <button className="subscription-card" key={item.id} onClick={()=>setSelectedSubscriptionId(item.id)}><div><strong>{item.comment||"Регулярный платёж"}</strong><small>{repeatLabel(item.repeat)} · следующее списание {next?formatDate(next):"не запланировано"}</small><small>{account?.name??"Счёт не найден"}</small></div><div><b>{formatMoney(monthly,currency)} / мес.</b><small>{formatMoney(monthly*12,currency)} / год{growth!==undefined?` · рост ${growth>=0?"+":""}${growth.toFixed(1)}%`:" · рост не задан"}</small><span className={`subscription-status ${item.subscriptionStatus??"active"}`}>{item.subscriptionStatus==="paused"?"Приостановлена":item.subscriptionStatus==="cancelled"?"Отменена":"Активна"}</span></div><ChevronRight size={19}/></button>})}{!subscriptions.length&&<div className="empty">Подписок пока нет. Отметьте регулярный расход при создании прогноза.</div>}</div></section>{suggestions.length>0&&<section className="panel"><div className="panel-title"><div><h2>Возможные подписки</h2><small>Похожие расходы повторялись минимум в трёх месяцах</small></div></div><div className="subscription-list">{suggestions.map(item=>{const account=finance.state.accounts.find(account=>account.id===item.accountId);return <div className="subscription-card" key={item.key}><div><strong>{item.title}</strong><small>{item.months} мес. · средняя сумма {formatMoney(item.amount,account?.currency)}</small></div><button className="small-button" onClick={()=>finance.addForecast({type:"expense",repeat:"monthly",amount:item.amount,accountId:item.accountId,categoryId:item.categoryId,startDate:addMonths(item.lastDate,1),comment:item.title,isSubscription:true,subscriptionStatus:"active"})}>Добавить как подписку</button></div>})}</div></section>}</>}

      {forecastTab==="events"&&<>
      <div className="forecast-actions" aria-label="Действия прогноза"><button className="small-button" onClick={()=>setShowForecastRules(true)}><SlidersHorizontal size={16}/> Правила прогноза</button><button className="small-button" onClick={onAdd}><Plus size={16}/> Создать</button></div>

      <div className="summary-grid">
        <article className="summary primary-card">
          <span>Баланс через {forecastDays} дн.</span>
          <strong>{formatMoney(endingForecastBalance,finance.state.baseCurrency)}</strong>
        </article>
        <article className="summary">
          <span>Будущие доходы</span>
          <strong className="income">{formatMoney(forecastIncome)}</strong>
        </article>
        <article className="summary">
          <span>Будущие расходы</span>
          <strong className="expense">{formatMoney(forecastExpense)}</strong>
        </article>
      </div>

      <ForecastBalanceChart accounts={finance.state.accounts.filter(account => !account.archived)} balances={finance.balances} forecasts={occurrences} transactions={finance.state.transactions} days={forecastDays} rates={finance.state.exchangeRates} baseCurrency={finance.state.baseCurrency} />

      <section className="panel forecast-events-panel">
          <div className="panel-title"><div><h2>Плановые события</h2><small>{forecastDays} дн.</small></div><button className="small-button" onClick={()=>setShowAllEvents(true)}>Показать все</button></div>
          <div className="forecast-events">
            {occurrences.slice(0, 12).map(item => {
              const account = finance.state.accounts.find(accountItem => accountItem.id === item.forecast.accountId);
              const category = finance.state.categories.find(categoryItem => categoryItem.id === item.forecast.categoryId);

              return (
                <div className="forecast-event forecast-event-clickable" key={`${item.forecast.id}-${item.date}`} onClick={()=>setEditingOccurrence(item)}>
                  <div>
                    <strong>{formatDate(item.date)}</strong>
                    <small>{category?.icon} {item.forecast.comment || category?.name || "Без категории"} · {account?.name}</small>
                  </div>
                  <b className={item.forecast.type}>{item.forecast.type === "income" ? "+" : "−"} {formatMoney(item.forecast.amount, account?.currency)}</b>
                  {(()=>{const decision=item.forecast.occurrenceActions?.find(action=>action.occurrenceDate===item.date);if(decision?.action==="completed"||decision?.action==="skipped")return <small className={`occurrence-status ${decision.action}`}>{decision.action==="completed"?"Операция создана":"Пропущено"}</small>;const plannedDate=decision?.actualDate??item.date;return <><small className={`occurrence-status ${decision?.action??"pending"}`}>{decision?`Перенесено на ${formatDate(plannedDate)}`:"Ожидает подтверждения"}</small><div className="occurrence-actions" onClick={event=>event.stopPropagation()}><button className="primary-button" onClick={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"completed",item.forecast.amount,plannedDate)}>✓ Подтвердить</button><details className="occurrence-menu"><summary>•••</summary><div><button onClick={()=>{const amount=prompt("Фактическая сумма",String(item.forecast.amount));if(!amount||Number(amount)<=0)return;chooseDate(plannedDate,date=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"completed",Number(amount),date))}}>Изменить</button><button onClick={()=>chooseDate(addDays(plannedDate,1),date=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"postponed",undefined,date))}>Перенести</button><button className="danger" onClick={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"skipped")}>Пропустить</button></div></details></div></>})()}
                </div>
              );
            })}
            {!occurrences.length && <div className="empty">В выбранном периоде событий нет.</div>}
          </div>
      </section>
      <NotificationSettings finance={finance}/>
      </>}
      {editingOccurrence&&<ForecastOccurrenceEditor finance={finance} occurrence={editingOccurrence} onClose={()=>setEditingOccurrence(null)}/>}
      {datePicker}
    </>
  );
}

function ForecastRulesView({finance,onBack,onAdd}:{finance:ReturnType<typeof useFinance>;onBack:()=>void;onAdd:()=>void}){return <section className="forecast-subpage"><header className="subpage-head"><button type="button" onClick={onBack}><ArrowLeft size={20}/>Назад</button><div><h2>Правила прогноза</h2><small>Повторяющиеся доходы, расходы и подписки</small></div><button type="button" className="small-button" onClick={onAdd}><Plus size={16}/>Создать</button></header><div className="forecast-rules">{finance.state.forecasts.map(forecast=>{const account=finance.state.accounts.find(item=>item.id===forecast.accountId),category=finance.state.categories.find(item=>item.id===forecast.categoryId);return <div className="forecast-rule" key={forecast.id}><span className="transaction-icon">{category?.icon??(forecast.type==="income"?"💰":"🧾")}</span><div><strong>{forecast.comment||category?.name||"Без категории"}</strong><small>{repeatLabel(forecast.repeat)} · с {formatDate(forecast.startDate)}{forecast.endDate?` до ${formatDate(forecast.endDate)}`:""}</small><small>{account?.name??"Счёт не найден"}</small></div><b className={forecast.type}>{forecast.type==="income"?"+":"−"} {formatMoney(forecast.amount,account?.currency)}</b><button className="delete" onClick={()=>finance.deleteForecast(forecast.id)} aria-label={`Удалить правило ${forecast.comment||category?.name||"прогноза"}`}><Trash2 size={16}/></button></div>})}{!finance.state.forecasts.length&&<div className="empty">Правил прогноза пока нет.</div>}</div></section>}

function ForecastEventsView({finance,occurrences,horizonDays,onBack}:{finance:ReturnType<typeof useFinance>;occurrences:ReturnType<typeof forecastOccurrences>;horizonDays:number;onBack:()=>void}){return <section className="forecast-subpage"><header className="subpage-head"><button type="button" onClick={onBack}><ArrowLeft size={20}/>Назад</button><div><h2>Плановые события</h2><small>Все события на {horizonDays} дн.</small></div></header><div className="forecast-events">{occurrences.map(item=>{const account=finance.state.accounts.find(accountItem=>accountItem.id===item.forecast.accountId),category=finance.state.categories.find(categoryItem=>categoryItem.id===item.forecast.categoryId),decision=item.forecast.occurrenceActions?.find(action=>action.occurrenceDate===item.date),plannedDate=decision?.actualDate??item.date;return <div className="forecast-event" key={`${item.forecast.id}-${item.date}`}><div><strong>{formatDate(item.date)}</strong><small>{category?.icon} {item.forecast.comment||category?.name||"Без категории"} · {account?.name}</small></div><b className={item.forecast.type}>{item.forecast.type==="income"?"+":"−"} {formatMoney(item.forecast.amount,account?.currency)}</b>{decision?.action==="completed"||decision?.action==="skipped"?<small className={`occurrence-status ${decision.action}`}>{decision.action==="completed"?"Операция создана":"Пропущено"}</small>:<><small className={`occurrence-status ${decision?.action??"pending"}`}>{decision?`Перенесено на ${formatDate(plannedDate)}`:"Ожидает подтверждения"}</small><div className="occurrence-actions"><button className="primary-button" onClick={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"completed",item.forecast.amount,plannedDate)}>✓ Подтвердить</button><OccurrenceMenu onConfirm={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"completed",item.forecast.amount,plannedDate)} onPostpone={date=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"postponed",undefined,date)} postponeDate={addDays(plannedDate,1)} onSkip={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"skipped")}/></div></>}</div>})}{!occurrences.length&&<div className="empty">В выбранном периоде событий нет.</div>}</div></section>}

function ForecastRulesScreen({finance,daysInput,onDaysInput,onBack,onAdd}:{finance:ReturnType<typeof useFinance>;daysInput:string;onDaysInput:(value:string)=>void;onBack:()=>void;onAdd:()=>void}){const days=clampForecastDays(daysInput);return <section className="forecast-subpage forecast-rules-screen"><header className="settings-screen-head forecast-subpage-head"><button type="button" className="settings-back" aria-label="Назад" onClick={onBack}><ArrowLeft size={20}/></button><div><h1>Правила прогноза</h1><small>Фильтрация, повторяющиеся доходы, расходы и подписки</small></div></header><section className="panel forecast-filter-controls"><div className="panel-title"><div><h2>Фильтрация прогноза</h2><small>Горизонт влияет на баланс, график и preview событий</small></div></div><div className="forecast-horizon-options">{[30,90,180,365].map(value=><button type="button" className={days===value?"active":""} onClick={()=>onDaysInput(String(value))} key={value}>{value} дн.</button>)}</div><label>Свой период<input inputMode="numeric" value={daysInput} onChange={event=>onDaysInput(event.target.value)} placeholder="90"/><small>От 1 до 366 дней</small></label></section><section className="panel"><div className="panel-title"><div><h2>Повторяющиеся правила</h2><small>Доходы, расходы и подписки</small></div><button type="button" className="small-button" onClick={onAdd}><Plus size={16}/> Создать</button></div><div className="forecast-rules">{finance.state.forecasts.map(forecast=>{const account=finance.state.accounts.find(item=>item.id===forecast.accountId),category=finance.state.categories.find(item=>item.id===forecast.categoryId);return <div className="forecast-rule" key={forecast.id}><span className="transaction-icon">{category?.icon??(forecast.type==="income"?"💰":"🧾")}</span><div><strong>{forecast.comment||category?.name||"Без категории"}</strong><small>{repeatLabel(forecast.repeat)} · с {formatDate(forecast.startDate)}{forecast.endDate?` до ${formatDate(forecast.endDate)}`:""}</small><small>{account?.name??"Счёт не найден"}</small></div><b className={forecast.type}>{forecast.type==="income"?"+":"−"} {formatMoney(forecast.amount,account?.currency)}</b><button className="delete" onClick={()=>finance.deleteForecast(forecast.id)} aria-label={`Удалить правило ${forecast.comment||category?.name||"прогноза"}`}><Trash2 size={16}/></button></div>})}{!finance.state.forecasts.length&&<div className="empty">Правил прогноза пока нет.</div>}</div></section></section>}

function ForecastEventsScreen({finance,today,onBack,onOpenOccurrence}:{finance:ReturnType<typeof useFinance>;today:string;onBack:()=>void;onOpenOccurrence:(item:ReturnType<typeof forecastOccurrences>[number])=>void}){const [months,setMonths]=useState(12);const activeForecasts=finance.state.forecasts.filter(item=>{const account=finance.state.accounts.find(accountItem=>accountItem.id===item.accountId);return !account?.archived&&item.subscriptionStatus!=="cancelled"&&item.subscriptionStatus!=="paused"});const finiteEnd=activeForecasts.reduce<string|undefined>((latest,item)=>item.endDate&&(!latest||item.endDate>latest)?item.endDate:latest,undefined);const hasOpenEnded=activeForecasts.some(item=>!item.endDate&&item.repeat!=="once");const windowEnd=finiteEnd&&finiteEnd<addMonths(today,months)?finiteEnd:addMonths(today,months);const occurrences=useMemo(()=>forecastOccurrences(activeForecasts,today,windowEnd,{applyOccurrenceActions:true,includeCompleted:true}).sort((a,b)=>a.date.localeCompare(b.date)),[activeForecasts,today,windowEnd]);const canLoadMore=hasOpenEnded||Boolean(finiteEnd&&finiteEnd>windowEnd);return <section className="forecast-subpage forecast-events-subpage"><header className="settings-screen-head forecast-subpage-head"><button type="button" className="settings-back" aria-label="Назад" onClick={onBack}><ArrowLeft size={20}/></button><div><h1>Плановые события</h1><small>Все будущие события до {formatDate(windowEnd)}</small></div></header><div className="forecast-events"><ForecastOccurrenceList finance={finance} occurrences={occurrences} onOpenOccurrence={onOpenOccurrence}/>{!occurrences.length&&<div className="empty">В выбранном периоде событий нет.</div>}</div>{canLoadMore&&<button type="button" className="small-button forecast-load-more" onClick={()=>setMonths(value=>value+12)}>Показать ещё 12 месяцев</button>}</section>}

function ForecastOccurrenceList({finance,occurrences,onOpenOccurrence}:{finance:ReturnType<typeof useFinance>;occurrences:ReturnType<typeof forecastOccurrences>;onOpenOccurrence?:(item:ReturnType<typeof forecastOccurrences>[number])=>void}){return <>{occurrences.map(item=>{const account=finance.state.accounts.find(accountItem=>accountItem.id===item.forecast.accountId),category=finance.state.categories.find(categoryItem=>categoryItem.id===item.forecast.categoryId),decision=item.forecast.occurrenceActions?.find(action=>action.occurrenceDate===item.date),plannedDate=decision?.actualDate??item.date;return <div className={`forecast-event ${onOpenOccurrence?"forecast-event-clickable":""}`} key={`${item.forecast.id}-${item.date}`} onClick={()=>onOpenOccurrence?.(item)}><div><strong>{formatDate(item.date)}</strong><small>{category?.icon} {item.forecast.comment||category?.name||"Без категории"} · {account?.name}</small></div><b className={item.forecast.type}>{item.forecast.type==="income"?"+":"−"} {formatMoney(item.forecast.amount,account?.currency)}</b>{decision?.action==="completed"||decision?.action==="skipped"?<small className={`occurrence-status ${decision.action}`}>{decision.action==="completed"?"Операция создана":"Пропущено"}</small>:<><small className={`occurrence-status ${decision?.action??"pending"}`}>{decision?`Перенесено на ${formatDate(plannedDate)}`:"Ожидает подтверждения"}</small><div className="occurrence-actions" onClick={event=>event.stopPropagation()}><button className="primary-button" onClick={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"completed",item.forecast.amount,plannedDate)}>✓ Подтвердить</button><OccurrenceMenu onConfirm={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"completed",item.forecast.amount,plannedDate)} onPostpone={date=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"postponed",undefined,date)} postponeDate={addDays(plannedDate,1)} onSkip={()=>finance.resolveForecastOccurrence(item.forecast.id,item.date,"skipped")}/></div></>}</div>})}</>}

function ForecastOccurrenceEditor({finance,occurrence,onClose}:{finance:ReturnType<typeof useFinance>;occurrence:ReturnType<typeof forecastOccurrences>[number];onClose:()=>void}){const action=occurrence.forecast.occurrenceActions?.find(item=>item.occurrenceDate===occurrence.sourceDate);const confirmed=action?.transactionId?finance.state.transactions.find(item=>item.id===action.transactionId):undefined;const confirmedFollowingCount=(occurrence.forecast.occurrenceActions??[]).filter(item=>item.action==="completed"&&item.transactionId&&item.occurrenceDate>=occurrence.sourceDate).length;const transaction=confirmed??forecastOccurrenceTransaction(occurrence,finance.state.accounts);return <TransactionEditor transaction={transaction} accounts={finance.state.accounts.filter(account=>!account.archived)} categories={finance.state.categories} auditEvents={(finance.state.auditEvents??[]).filter(event=>event.entityType===((confirmed?"transaction":"forecast") as AuditEvent["entityType"])&&event.entityId===(confirmed?.id??occurrence.forecast.id))} onSave={next=>{if(confirmed)finance.updateTransaction(confirmed.id,next)}} onArchive={()=>{if(confirmed)finance.archiveTransaction(confirmed.id)}} onDelete={()=>{if(confirmed)finance.permanentlyDeleteTransaction(confirmed.id)}} recurring={!confirmed?{confirmedFollowingCount,onSave:(next,scope)=>finance.updateForecastOccurrence(occurrence.forecast.id,occurrence.sourceDate,{type:next.type==="income"?"income":"expense",amount:next.amount,accountId:next.accountId,categoryId:next.categoryId,comment:next.comment,date:next.date},scope)}:undefined} onClose={onClose}/>}

function forecastOccurrenceTransaction(occurrence:ReturnType<typeof forecastOccurrences>[number],accounts:Account[]):Transaction{const account=accounts.find(item=>item.id===occurrence.forecast.accountId);return{id:`forecast-occurrence:${occurrence.forecast.id}:${occurrence.date}`,type:occurrence.forecast.type,amount:occurrence.forecast.amount,baseAmount:occurrence.forecast.amount,accountId:occurrence.forecast.accountId,categoryId:occurrence.forecast.categoryId,date:occurrence.date,title:occurrence.forecast.comment,comment:occurrence.forecast.comment,recordStatus:"active",parts:[{id:`forecast-occurrence-part:${occurrence.forecast.id}:${occurrence.date}`,operationGroupId:occurrence.forecast.id,accountId:occurrence.forecast.accountId,currency:account?.currency??occurrence.forecast.currency??"RUB",amount:occurrence.forecast.amount,baseAmount:occurrence.forecast.amount,exchangeRate:1,direction:occurrence.forecast.type==="income"?"in":"out"}]}}

function SubscriptionDetail({forecast,accounts,categories,baseCurrency,rates,onBack,onSave}:{forecast:Forecast;accounts:Account[];categories:Category[];baseCurrency:string;rates:ReturnType<typeof useFinance>["state"]["exchangeRates"];onBack:()=>void;onSave:(patch:Partial<Omit<Forecast,"id">>)=>void}){
  const [name,setName]=useState(forecast.comment??"");
  const [amount,setAmount]=useState(String(forecast.amount));
  const [currency,setCurrency]=useState(forecastCurrency(forecast,accounts.find(item=>item.id===forecast.accountId),baseCurrency));
  const [repeat,setRepeat]=useState(forecast.repeat);
  const [startDate,setStartDate]=useState(forecast.startDate);
  const [accountId,setAccountId]=useState(forecast.accountId);
  const [categoryId,setCategoryId]=useState(forecast.categoryId??"");
  const [status,setStatus]=useState(forecast.subscriptionStatus??"active");
  const dirty=name!==(forecast.comment??"")||amount!==String(forecast.amount)||currency!==forecastCurrency(forecast,accounts.find(item=>item.id===forecast.accountId),baseCurrency)||repeat!==forecast.repeat||startDate!==forecast.startDate||accountId!==forecast.accountId||categoryId!==(forecast.categoryId??"")||status!==(forecast.subscriptionStatus??"active");
  const requestBack=useUnsavedForm(dirty,onBack);
  const edgeSwipe=useEdgeSwipeBack(requestBack);
  const account=accounts.find(item=>item.id===accountId);
  const numericAmount=Number(amount.replace(",","."));
  const monthly=forecastMonthlyAmount({...forecast,amount:Number.isFinite(numericAmount)?numericAmount:0,repeat,currency});const converted=forecastAmountInCurrency({...forecast,amount:monthly,currency},baseCurrency,startDate,rates,account,baseCurrency);
  function submit(event:FormEvent){event.preventDefault();if(!name.trim()||!numericAmount||numericAmount<=0||!accountId||!startDate)return;onSave({comment:name.trim(),amount:numericAmount,currency,repeat,startDate,accountId,categoryId:categoryId||undefined,subscriptionStatus:status,isSubscription:true});onBack()}
  return <form className="subscription-detail-screen edge-swipe-surface" onSubmit={submit} {...edgeSwipe}>
    <header className="account-detail-header"><button type="button" onClick={requestBack}><ArrowLeft size={20}/>Назад</button><div><h2>{name||"Подписка"}</h2><small>Регулярный расход · {status==="active"?"активна":status==="paused"?"приостановлена":"отменена"}</small></div></header>
    <div className="subscription-detail-scroll">
      <section className="asset-detail-hero subscription-detail-hero"><span>Стоимость подписки</span><strong>{formatMoney(monthly,currency)} / мес.</strong><small>{converted===undefined?`Нет курса ${currency}`:`≈ ${formatMoney(converted,baseCurrency)} · `}{formatMoney(monthly*12,currency)} в год · следующее списание с {formatDate(startDate)}</small></section>
      <section className="panel subscription-editor"><label>Название <span className="required-mark">Обязательно</span><input value={name} onChange={event=>setName(event.target.value)} placeholder="Например, музыка"/></label><div className="form-grid"><label>Сумма<input inputMode="decimal" value={amount} onChange={event=>setAmount(event.target.value)} /></label><label>Валюта<select value={currency} onChange={event=>setCurrency(event.target.value)}>{SUPPORTED_CURRENCIES.map(item=><option value={item} key={item}>{item}</option>)}</select></label><label>Повтор<select value={repeat} onChange={event=>setRepeat(event.target.value as Forecast["repeat"])}><option value="weekly">Каждую неделю</option><option value="monthly">Каждый месяц</option><option value="yearly">Каждый год</option></select></label></div>{currency!==baseCurrency&&<small className={converted===undefined?"forecast-rate-error":"forecast-conversion"}>{converted===undefined?`Не удалось получить курс ${currency}. Проверьте настройки курсов в разделе «Справочники».`:`≈ ${formatMoney(converted,baseCurrency)} по текущему курсу`}</small>}<label>Следующее списание<FinokDateField value={startDate} onChange={setStartDate} label="Следующее списание"/></label><label>Счёт<select value={accountId} onChange={event=>setAccountId(event.target.value)}>{accounts.map(item=><option value={item.id} key={item.id}>{item.icon} {item.name}</option>)}</select></label><label>Категория<select value={categoryId} onChange={event=>setCategoryId(event.target.value)}><option value="">Без категории</option>{categories.filter(item=>item.type==="expense").map(item=><option value={item.id} key={item.id}>{item.icon} {item.name}</option>)}</select></label><label>Статус<select value={status} onChange={event=>setStatus(event.target.value as "active"|"paused"|"cancelled")}><option value="active">Активна</option><option value="paused">Приостановлена</option><option value="cancelled">Отменена</option></select></label></section>
    </div>
    <footer className="subscription-save-bar"><button type="button" onClick={requestBack}>Отмена</button><button className="primary" disabled={!dirty||!name.trim()||numericAmount<=0}>Сохранить изменения</button></footer>
  </form>
}

function Products({ finance, onAdd, fixedType }: { finance: ReturnType<typeof useFinance>; onAdd: (type: FinancialProductType) => void;fixedType?:FinancialProductType }) {
  const [productTab, setProductTab] = useState<FinancialProductType>(fixedType??"loan");
  useEffect(()=>{if(fixedType)setProductTab(fixedType)},[fixedType]);
  const [productEvent, setProductEvent] = useState<{productId:string;type:"deposit_contribution"|"deposit_interest"|"loan_payment"|"early_repayment"|"loan_interest"}|null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [selectedLoanId,setSelectedLoanId]=useState<string|null>(null);
  const [selectedDepositId,setSelectedDepositId]=useState<string|null>(null);
  const today = todayDateOnly();
  const productStats = finance.state.products.filter(isActiveProduct).map(product => ({
    product,
    current: calculateProductValue(product, today),
    target: calculateProductValue(product, product.endDate ?? addMonths(product.startDate, 12))
  }));
  const depositsInterest = productStats
    .filter(item => item.product.type === "deposit")
    .reduce((sum, item) => sum + item.current.interest, 0);
  const loansInterest = productStats
    .filter(item => item.product.type === "loan")
    .reduce((sum, item) => sum + item.current.interest, 0);
  const filteredStats = productStats.filter(item => item.product.type === productTab);
  const productTotal=filteredStats.reduce((sum,item)=>sum+item.current.total,0);
  const depositSummaryMissing=new Set<string>();
  const depositSummary=productStats.filter(item=>item.product.type==="deposit").reduce((summary,item)=>{const terms=resolveProductTermsAtDate(item.product,item.product.termsChanges,today);const total=convertCurrency(item.current.total,terms.currency,finance.state.baseCurrency,today,finance.state.exchangeRates),interest=convertCurrency(item.current.interest,terms.currency,finance.state.baseCurrency,today,finance.state.exchangeRates);if(total===undefined||interest===undefined){depositSummaryMissing.add(terms.currency);return summary}summary.total+=total;summary.interest+=interest;return summary},{total:0,interest:0});
  const loanSummaryMissing=new Set<string>();
  const loanSummary=productStats.filter(item=>item.product.type==="loan").reduce((summary,item)=>{const terms=resolveProductTermsAtDate(item.product,item.product.termsChanges,today);const total=convertCurrency(item.current.total,terms.currency,finance.state.baseCurrency,today,finance.state.exchangeRates),interest=convertCurrency(item.current.interest,terms.currency,finance.state.baseCurrency,today,finance.state.exchangeRates);if(total===undefined||interest===undefined){loanSummaryMissing.add(terms.currency);return summary}summary.total+=total;summary.interest+=interest;return summary},{total:0,interest:0});
  const selectedLoan=selectedLoanId?productStats.find(item=>item.product.id===selectedLoanId&&item.product.type==="loan"):undefined;
  const selectedDeposit=selectedDepositId?productStats.find(item=>item.product.id===selectedDepositId&&item.product.type==="deposit"):undefined;

  if(selectedDeposit)return <><DepositProductDetail product={selectedDeposit.product} finance={finance} onBack={()=>setSelectedDepositId(null)} onContribution={()=>setProductEvent({productId:selectedDeposit.product.id,type:"deposit_contribution"})} onAccrueInterest={()=>setProductEvent({productId:selectedDeposit.product.id,type:"deposit_interest"})} onEdit={()=>setEditingProductId(selectedDeposit.product.id)} onArchive={()=>{finance.archiveProduct(selectedDeposit.product.id,true);setSelectedDepositId(null)}} onDelete={()=>{const terms=resolveProductTermsAtDate(selectedDeposit.product,selectedDeposit.product.termsChanges,today);const reason=requestCancellationReason(terms.name);if(reason){finance.deleteProduct(selectedDeposit.product.id,reason);setSelectedDepositId(null)}}}/>{productEvent&&(()=>{const product=finance.state.products.find(item=>item.id===productEvent.productId);return product?<ProductEventForm product={product} type={productEvent.type} accounts={finance.state.accounts} onSubmit={event=>finance.addProductEvent(product.id,event)} onClose={()=>setProductEvent(null)}/>:null})()}{editingProductId&&(()=>{const product=finance.state.products.find(item=>item.id===editingProductId);return product?<ProductTermsForm product={product} accounts={finance.state.accounts} onSubmit={(patch,effectiveFrom)=>finance.addProductTermsChange(product.id,patch,effectiveFrom)} onClose={()=>setEditingProductId(null)}/>:null})()}</>;

  if(selectedLoan)return <><LoanProductDetail product={selectedLoan.product} finance={finance} onBack={()=>setSelectedLoanId(null)} onPayment={()=>setProductEvent({productId:selectedLoan.product.id,type:"loan_payment"})} onEarlyRepayment={()=>setProductEvent({productId:selectedLoan.product.id,type:"early_repayment"})} onAccrueInterest={()=>setProductEvent({productId:selectedLoan.product.id,type:"loan_interest"})} onEdit={()=>setEditingProductId(selectedLoan.product.id)} onArchive={()=>{finance.archiveProduct(selectedLoan.product.id,true);setSelectedLoanId(null)}} onDelete={()=>{const terms=resolveProductTermsAtDate(selectedLoan.product,selectedLoan.product.termsChanges,today);const reason=requestCancellationReason(terms.name);if(reason){finance.deleteProduct(selectedLoan.product.id,reason);setSelectedLoanId(null)}}}/>{productEvent&&(()=>{const product=finance.state.products.find(item=>item.id===productEvent.productId);return product?<ProductEventForm product={product} type={productEvent.type} accounts={finance.state.accounts} onSubmit={event=>finance.addProductEvent(product.id,event)} onClose={()=>setProductEvent(null)}/>:null})()}{editingProductId&&(()=>{const product=finance.state.products.find(item=>item.id===editingProductId);return product?<ProductTermsForm product={product} accounts={finance.state.accounts} onSubmit={(patch,effectiveFrom)=>finance.addProductTermsChange(product.id,patch,effectiveFrom)} onClose={()=>setEditingProductId(null)}/>:null})()}</>;

  if(fixedType==="loan")return <><section className="products-kpi-card product-summary debt-summary"><div><span>Кредиты</span><strong>{filteredStats.length}</strong></div><div><span>Общий долг</span><SummaryMoney value={loanSummary.total} currency={finance.state.baseCurrency}/></div><div><span>Начислено</span><SummaryMoney value={loanSummary.interest} currency={finance.state.baseCurrency} className="expense"/></div></section>{loanSummaryMissing.size>0&&<p className="financial-warning">Нет курса для: {[...loanSummaryMissing].join(", ")}. Эти кредиты не включены в общую сумму.</p>}<section className="panel"><div className="panel-title"><div><h2>Долги</h2><small>Полноценные кредитные продукты. Кредитные карты и рассрочки находятся в «Счетах».</small></div><button className="small-button" onClick={() => onAdd("loan")}><Plus size={16} /> Создать</button></div><div className="loan-product-list">{filteredStats.map(({product,current})=>{const terms=resolveProductTermsAtDate(product,product.termsChanges,today),exact=formatMoney(current.total,terms.currency);return <button type="button" className="loan-product-row" key={product.id} onClick={()=>setSelectedLoanId(product.id)}><span className="account-icon">🏦</span><span className="loan-product-copy"><strong>{terms.name}</strong><small>{productTypeLabel(product.type)} · {terms.currency} · {terms.endDate?`до ${formatDate(terms.endDate)}`:"срок не указан"}</small></span><b className="loan-product-debt" title={exact} aria-label={exact}>{formatSummaryMoney(current.total,terms.currency)}</b><ChevronRight size={19}/></button>})}{!filteredStats.length&&<div className="empty actionable-empty"><b>Кредитов пока нет</b><span>Создайте кредитный продукт, чтобы видеть остаток долга и платежи.</span><button className="primary" onClick={()=>onAdd("loan")}>Создать кредит</button></div>}</div></section>{filteredStats.length>0&&<LoanRepaymentChart loans={filteredStats.map(item=>item.product)} baseCurrency={finance.state.baseCurrency} rates={finance.state.exchangeRates} aggregate/>}</>;

  if(fixedType==="deposit")return <><section className="products-kpi-card product-summary deposit-summary"><div><span>Вклады</span><strong>{filteredStats.length}</strong></div><div><span>Общая сумма</span><SummaryMoney value={depositSummary.total} currency={finance.state.baseCurrency}/></div><div><span>Начислено</span><SummaryMoney value={depositSummary.interest} currency={finance.state.baseCurrency} className="income"/></div></section>{depositSummaryMissing.size>0&&<p className="financial-warning">Нет курса для: {[...depositSummaryMissing].join(", ")}. Эти вклады не включены в общую сумму.</p>}<section className="panel"><div className="panel-title"><div><h2>Вклады</h2><small>Нажмите на вклад, чтобы открыть параметры и действия.</small></div><button className="small-button" onClick={()=>onAdd("deposit")}><Plus size={16}/> Создать</button></div><div className="loan-product-list product-compact-list">{filteredStats.map(({product,current})=>{const terms=resolveProductTermsAtDate(product,product.termsChanges,today),exact=formatMoney(current.total,terms.currency);return <button type="button" className="loan-product-row" key={product.id} onClick={()=>setSelectedDepositId(product.id)}><span className="account-icon">💰</span><span className="loan-product-copy"><strong>{terms.name}</strong><small>Вклад · {terms.currency} · {terms.endDate?`до ${formatDate(terms.endDate)}`:"срок не указан"}</small></span><b className="deposit-product-value" title={exact} aria-label={exact}>{formatSummaryMoney(current.total,terms.currency)}</b><ChevronRight size={19}/></button>})}{!filteredStats.length&&<div className="empty actionable-empty"><b>Вкладов пока нет</b><span>Создайте вклад, чтобы отслеживать сумму, доход и дату окончания.</span><button className="primary" onClick={()=>onAdd("deposit")}>Создать вклад</button></div>}</div></section>{filteredStats.length>0&&<AggregateDepositGrowthChart deposits={filteredStats.map(item=>item.product)} baseCurrency={finance.state.baseCurrency} rates={finance.state.exchangeRates}/>}</>;

  return (
    <>
      <section className="products-kpi-card"><div><span>{productTab === "loan" ? "Кредиты" : "Вклады"}</span><strong>{filteredStats.filter(item=>item.product.recordStatus!=="cancelled").length}</strong></div><div><span>{productTab==="loan"?"Общий долг":"Сумма вкладов"}</span><strong>{formatMoney(productTotal)}</strong></div><div><span>Начисленные проценты</span><strong className={productTab==="loan"?"expense":"income"}>{formatMoney(productTab==="loan"?loansInterest:depositsInterest)}</strong></div></section>

      {!fixedType&&<div className="asset-tabs product-tabs">
        <button className={productTab === "loan" ? "active" : ""} onClick={() => setProductTab("loan")}>Кредиты</button>
        <button className={productTab === "deposit" ? "active" : ""} onClick={() => setProductTab("deposit")}>Вклады</button>
      </div>}

      {filteredStats.length>0&&productTab === "deposit" && <DepositGrowthChart deposits={productStats.filter(item => item.product.type === "deposit"&&item.product.recordStatus!=="cancelled").map(item => item.product)} />}
      {filteredStats.length>0&&productTab === "deposit" && <ActualDepositChart deposits={filteredStats.filter(item=>item.product.recordStatus!=="cancelled").map(item=>item.product)} />}
      {filteredStats.length>0&&productTab === "loan" && <LoanRepaymentChart loans={filteredStats.filter(item=>item.product.recordStatus!=="cancelled").map(item=>item.product)} />}

      <section className="panel">
        <div className="panel-title">
          <h2>{productTab === "loan" ? "Кредиты" : "Вклады"}</h2>
          <button className="small-button" onClick={() => onAdd(productTab)}><Plus size={16} /> Создать</button>
        </div>
        <div className="product-list">
          {filteredStats.map(({ product, current, target }) => {
            const terms=resolveProductTermsAtDate(product,product.termsChanges,today);
            const future=(product.termsChanges??[]).filter(change=>productTermsDisplayStatus(change,today)==="scheduled").sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom)||a.createdAt.localeCompare(b.createdAt));
            return <div className="product-card" key={product.id}>
              <div className="product-main">
                <span className="account-icon">{product.type === "loan" ? "🏦" : "💰"}</span>
                <div>
                  <strong>{terms.name}</strong>
                  <small>{productTypeLabel(product.type)} · {terms.annualRate}% · {interestFrequencyLabel(terms.interestFrequency).toLowerCase()}</small>
                  {product.recordStatus==="cancelled"&&<small className="cancelled-label">Отменён · {product.cancellation?.effectiveDate} · {product.cancellation?.reason}</small>}
                  {product.type === "deposit" && <small>{terms.capitalization === "simple" ? "Без капитализации" : "С капитализацией"}</small>}
                  <small>с {formatDate(terms.startDate)}{terms.endDate ? ` до ${formatDate(terms.endDate)}` : ""}</small>
                </div>
              </div>

              <div className="product-values">
                <div>
                  <span>Основная сумма</span>
                  <b>{formatMoney(terms.principal, terms.currency)}</b>
                </div>
                <div>
                  <span>{product.type === "loan" ? "Долг сегодня" : "Сумма сегодня"}</span>
                  <b>{formatMoney(current.total, terms.currency)}</b>
                </div>
                <div>
                  <span>{product.endDate ? "К окончанию" : "Через год"}</span>
                  <b>{formatMoney(target.total, terms.currency)}</b>
                </div>
                <div>
                  <span>Начислено</span>
                  <b className={product.type === "loan" ? "expense" : "income"}>
                    {formatMoney(current.interest, terms.currency)}
                  </b>
                </div>
              </div>

              {terms.comment && <small className="product-comment">{terms.comment}</small>}

              {future.map(change=>{const before=resolveProductTermsAtDate(product,product.termsChanges,addDays(change.effectiveFrom,-1));const after=resolveProductTermsAtDate(product,[...(product.termsChanges??[]).filter(item=>item.id!==change.id),change],change.effectiveFrom);return <div className="product-comment" key={change.id}><b>Запланировано с {formatDate(change.effectiveFrom)}</b>{productTermsChangeSummary(before,after).map(item=><small key={item.label}>{item.label}: {item.before} → {item.after}</small>)}<button className="small-button" onClick={()=>finance.cancelFutureProductTermsChange(product.id,change.id,today)}>Отменить</button></div>})}

              {terms.accountId && product.recordStatus!=="cancelled" && <div className="product-event-actions">{product.type==="deposit"?<><button className="small-button" onClick={()=>setProductEvent({productId:product.id,type:"deposit_contribution"})}>Пополнить</button><button className="small-button" onClick={()=>setProductEvent({productId:product.id,type:"deposit_interest"})}>Начислить проценты</button></>:<><button className="small-button" onClick={()=>setProductEvent({productId:product.id,type:"loan_payment"})}>Внести платёж</button><button className="small-button" onClick={()=>setProductEvent({productId:product.id,type:"early_repayment"})}>Погасить досрочно</button></>}</div>}
              {(product.events??[]).length>0&&<details className="product-events"><summary>История движений ({product.events?.length})</summary>{[...(product.events??[])].sort((a,b)=>b.date.localeCompare(a.date)).map(event=><div key={event.id}><span><b>{event.type==="deposit_contribution"?"Пополнение":event.type==="deposit_interest"?"Проценты":event.type==="early_repayment"?"Досрочное погашение":"Платёж"}</b><small>{event.date}</small></span><strong>{formatMoney(event.amount,terms.currency)}</strong>{event.type==="loan_payment"||event.type==="early_repayment"?<small>тело {formatMoney(event.principalAmount,terms.currency)} · проценты {formatMoney(event.interestAmount,terms.currency)}</small>:null}</div>)}</details>}
              {(product.termsChanges??[]).length>0&&<details className="product-events"><summary>История изменений ({product.termsChanges?.length})</summary>{[...(product.termsChanges??[])].sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom)||b.createdAt.localeCompare(a.createdAt)).map(change=>{const before=resolveProductTermsAtDate(product,(product.termsChanges??[]).filter(item=>item.id!==change.id),addDays(change.effectiveFrom,-1));const after=resolveProductTermsAtDate(product,product.termsChanges,change.effectiveFrom);const status=productTermsDisplayStatus(change,today);return <div key={change.id}><span><b>{status==="cancelled"?"Отменено":status==="scheduled"?"Запланировано":"Действует"} · {formatDate(change.effectiveFrom)}</b><small>Создано {formatDate(change.createdAt.slice(0,10))}</small>{productTermsChangeSummary(before,after).map(item=><small key={item.label}>{item.label}: {item.before} → {item.after}</small>)}</span></div>})}</details>}
              <AuditHistory events={(finance.state.auditEvents??[]).filter(event=>event.entityType==="product"&&event.entityId===product.id)}/>

              <div className="product-card-actions">{product.recordStatus!=="cancelled"&&<><button className="small-button" onClick={() => setEditingProductId(product.id)}>Редактировать данные</button><button className="small-button" onClick={() => finance.archiveProduct(product.id, true)}>В архив</button><button className="delete" onClick={() => { const reason=requestCancellationReason(terms.name);if(reason)finance.deleteProduct(product.id,reason); }} aria-label="Удалить"><Trash2 size={16} /></button></>}</div>
            </div>
          })}
          {!filteredStats.length && <div className="empty actionable-empty"><b>{productTab === "loan" ? "Кредитов пока нет" : "Вкладов пока нет"}</b><span>{productTab==="loan"?"Добавьте кредит, чтобы видеть общий долг и ближайшие платежи.":"Добавьте вклад, чтобы отслеживать сумму, доход и дату окончания."}</span><button className="primary" onClick={()=>onAdd(productTab)}>Создать {productTab==="loan"?"кредит":"вклад"}</button></div>}
        </div>
      </section>
      {productEvent&&(()=>{const product=finance.state.products.find(item=>item.id===productEvent.productId);return product?<ProductEventForm product={product} type={productEvent.type} accounts={finance.state.accounts} onSubmit={event=>finance.addProductEvent(product.id,event)} onClose={()=>setProductEvent(null)}/>:null})()}
      {editingProductId&&(()=>{const product=finance.state.products.find(item=>item.id===editingProductId);return product?<ProductTermsForm product={product} accounts={finance.state.accounts} onSubmit={(patch,effectiveFrom)=>finance.addProductTermsChange(product.id,patch,effectiveFrom)} onClose={()=>setEditingProductId(null)}/>:null})()}
    </>
  );
}

function LoanProductDetail({product,finance,onBack,onPayment,onEarlyRepayment,onAccrueInterest,onEdit,onArchive,onDelete}:{product:FinancialProduct;finance:ReturnType<typeof useFinance>;onBack:()=>void;onPayment:()=>void;onEarlyRepayment:()=>void;onAccrueInterest:()=>void;onEdit:()=>void;onArchive:()=>void;onDelete:()=>void}){
  const today=todayDateOnly();
  const terms=resolveProductTermsAtDate(product,product.termsChanges,today);
  const current=calculateProductValue(product,today);
  const paidPrincipal=Math.max(0,terms.principal-current.total);
  const progress=terms.principal>0?Math.min(100,paidPrincipal/terms.principal*100):0;
  const originalMonths=terms.endDate?monthDistance(terms.startDate,terms.endDate):undefined;
  const remainingMonths=terms.endDate?Math.max(0,monthDistance(today,terms.endDate)):undefined;
  const future=(product.termsChanges??[]).filter(change=>productTermsDisplayStatus(change,today)==="scheduled").sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom)||a.createdAt.localeCompare(b.createdAt));
  const paidEvents=[...(product.events??[])].sort((a,b)=>b.date.localeCompare(a.date));
  const active=product.recordStatus!=="cancelled";
  const edgeSwipe=useEdgeSwipeBack(onBack);
  return <div className="asset-detail-screen loan-detail-screen edge-swipe-surface" {...edgeSwipe}>
    <header className="account-detail-header"><button onClick={onBack}><ArrowLeft size={20}/>Назад</button><div><h2>🏦 {terms.name}</h2><small>{productTypeLabel(product.type)} · {terms.currency} · {active?"Активен":"Отменён"}</small></div></header>
    <section className="asset-detail-hero loan-detail-hero"><span>Осталось выплатить</span><strong>{formatMoney(current.total,terms.currency)}</strong><small>{terms.principal>0?`Выплачено ${formatMoney(paidPrincipal,terms.currency)} из ${formatMoney(terms.principal,terms.currency)}`:"Первоначальная сумма не указана"}</small>{terms.principal>0&&<div className="loan-progress" aria-label={`Выплачено ${progress.toFixed(0)} процентов`}><i style={{width:`${progress}%`}}/></div>}</section>
    <section className="panel loan-detail-summary"><div className="loan-detail-grid"><span><small>Первоначальная сумма</small><b>{formatMoney(terms.principal,terms.currency)}</b></span><span><small>Ставка</small><b>{terms.annualRate}%</b></span><span><small>Начисленные проценты</small><b className="expense">{formatMoney(current.interest,terms.currency)}</b></span><span><small>Начало</small><b>{formatDate(terms.startDate)}</b></span>{terms.endDate&&<span><small>Окончание</small><b>{formatDate(terms.endDate)}</b></span>}{originalMonths!==undefined&&<span><small>Срок</small><b>{originalMonths} мес.</b></span>}{remainingMonths!==undefined&&<span><small>Осталось</small><b>{remainingMonths} мес.</b></span>}</div></section>
    {active&&<section className="loan-detail-actions" aria-label="Действия с кредитом"><button className="primary" disabled={!terms.accountId} onClick={onPayment}>Внести платёж</button><button disabled={!terms.accountId} onClick={onEarlyRepayment}>Погасить досрочно</button><button disabled={!terms.accountId} onClick={onAccrueInterest}>Начислить проценты</button><button onClick={onEdit}>Редактировать</button>{!terms.accountId&&<small className="warning">Для платежей сначала укажите связанный счёт в настройках кредита.</small>}</section>}
    <LoanRepaymentChart loans={[product]} baseCurrency={finance.state.baseCurrency} rates={finance.state.exchangeRates}/>
    {terms.comment&&<section className="panel"><div className="panel-title"><div><h2>Комментарий</h2></div></div><p>{terms.comment}</p></section>}
    {future.length>0&&<section className="panel product-events"><div className="panel-title"><div><h2>Будущие изменения условий</h2><small>{future.length}</small></div></div>{future.map(change=>{const before=resolveProductTermsAtDate(product,product.termsChanges,addDays(change.effectiveFrom,-1));const after=resolveProductTermsAtDate(product,[...(product.termsChanges??[]).filter(item=>item.id!==change.id),change],change.effectiveFrom);return <div key={change.id}><span><b>С {formatDate(change.effectiveFrom)}</b>{productTermsChangeSummary(before,after).map(item=><small key={item.label}>{item.label}: {item.before} → {item.after}</small>)}</span></div>})}</section>}
    {paidEvents.length>0&&<details className="panel product-events"><summary>История движений ({paidEvents.length})</summary>{paidEvents.map(event=><div key={event.id}><span><b>{event.type==="early_repayment"?"Досрочное погашение":"Платёж по кредиту"}</b><small>{formatDate(event.date)}</small></span><strong>{formatMoney(event.amount,terms.currency)}</strong><small>тело {formatMoney(event.principalAmount,terms.currency)} · проценты {formatMoney(event.interestAmount,terms.currency)}</small></div>)}</details>}
    {(product.termsChanges??[]).length>0&&<details className="panel product-events"><summary>История изменений ({product.termsChanges?.length})</summary>{[...(product.termsChanges??[])].sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom)||b.createdAt.localeCompare(a.createdAt)).map(change=>{const before=resolveProductTermsAtDate(product,(product.termsChanges??[]).filter(item=>item.id!==change.id),addDays(change.effectiveFrom,-1));const after=resolveProductTermsAtDate(product,product.termsChanges,change.effectiveFrom);const status=productTermsDisplayStatus(change,today);return <div key={change.id}><span><b>{status==="cancelled"?"Отменено":status==="scheduled"?"Запланировано":"Действует"} · {formatDate(change.effectiveFrom)}</b>{productTermsChangeSummary(before,after).map(item=><small key={item.label}>{item.label}: {item.before} → {item.after}</small>)}</span></div>})}</details>}
    {active&&<AdditionalProductActions label="кредит" onArchive={onArchive} onDelete={onDelete}/>}
    <AuditHistory events={(finance.state.auditEvents??[]).filter(event=>event.entityType==="product"&&event.entityId===product.id)}/>
  </div>;
}

function DepositProductDetail({product,finance,onBack,onContribution,onAccrueInterest,onEdit,onArchive,onDelete}:{product:FinancialProduct;finance:ReturnType<typeof useFinance>;onBack:()=>void;onContribution:()=>void;onAccrueInterest:()=>void;onEdit:()=>void;onArchive:()=>void;onDelete:()=>void}){
  const today=todayDateOnly(),terms=resolveProductTermsAtDate(product,product.termsChanges,today),current=calculateProductValue(product,today),target=calculateProductValue(product,terms.endDate??addMonths(terms.startDate,12)),active=product.recordStatus!=="cancelled",events=[...(product.events??[])].sort((a,b)=>b.date.localeCompare(a.date)),future=(product.termsChanges??[]).filter(change=>productTermsDisplayStatus(change,today)==="scheduled").sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom)||a.createdAt.localeCompare(b.createdAt)),edgeSwipe=useEdgeSwipeBack(onBack);
  return <div className="asset-detail-screen deposit-detail-screen edge-swipe-surface" {...edgeSwipe}><header className="account-detail-header"><button onClick={onBack}><ArrowLeft size={20}/>Назад</button><div><h2>💰 {terms.name}</h2><small>Вклад · {terms.currency} · {active?"Активен":"Отменён"}</small></div></header><section className="asset-detail-hero deposit-detail-hero"><span>Сумма сейчас</span><strong>{formatMoney(current.total,terms.currency)}</strong><small>Внесено {formatMoney(terms.principal+(product.events??[]).reduce((sum,event)=>sum+event.principalAmount,0),terms.currency)} · начислено {formatMoney(current.interest,terms.currency)}</small></section><section className="panel loan-detail-summary"><div className="loan-detail-grid"><span><small>Первоначальная сумма</small><b>{formatMoney(terms.principal,terms.currency)}</b></span><span><small>Ставка</small><b>{terms.annualRate}%</b></span><span><small>Начислено</small><b className="income">{formatMoney(current.interest,terms.currency)}</b></span><span><small>Капитализация</small><b>{terms.capitalization==="simple"?"Нет":"Есть"}</b></span><span><small>Открыт</small><b>{formatDate(terms.startDate)}</b></span>{terms.endDate&&<span><small>Окончание</small><b>{formatDate(terms.endDate)}</b></span>}<span><small>{terms.endDate?"К окончанию":"Через год"}</small><b>{formatMoney(target.total,terms.currency)}</b></span></div></section>{active&&<section className="loan-detail-actions" aria-label="Действия со вкладом"><button className="primary" disabled={!terms.accountId} onClick={onContribution}>Пополнить</button><button onClick={onAccrueInterest}>Начислить проценты</button><button onClick={onEdit}>Редактировать</button>{!terms.accountId&&<small className="warning">Для пополнения сначала укажите связанный счёт в настройках вклада.</small>}</section>}<DepositGrowthChart deposits={[product]}/><ActualDepositChart deposits={[product]}/>{terms.comment&&<section className="panel"><div className="panel-title"><h2>Комментарий</h2></div><p>{terms.comment}</p></section>}{future.length>0&&<section className="panel product-events"><div className="panel-title"><div><h2>Будущие изменения условий</h2><small>{future.length}</small></div></div>{future.map(change=>{const before=resolveProductTermsAtDate(product,product.termsChanges,addDays(change.effectiveFrom,-1));const after=resolveProductTermsAtDate(product,[...(product.termsChanges??[]).filter(item=>item.id!==change.id),change],change.effectiveFrom);return <div key={change.id}><span><b>С {formatDate(change.effectiveFrom)}</b>{productTermsChangeSummary(before,after).map(item=><small key={item.label}>{item.label}: {item.before} → {item.after}</small>)}</span></div>})}</section>}{events.length>0&&<details className="panel product-events"><summary>История движений ({events.length})</summary>{events.map(event=><div key={event.id}><span><b>{event.type==="deposit_contribution"?"Пополнение":"Проценты"}</b><small>{formatDate(event.date)}</small></span><strong>{formatMoney(event.amount,terms.currency)}</strong></div>)}</details>}{(product.termsChanges??[]).length>0&&<details className="panel product-events"><summary>История изменений ({product.termsChanges?.length})</summary>{[...(product.termsChanges??[])].sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom)||b.createdAt.localeCompare(a.createdAt)).map(change=>{const before=resolveProductTermsAtDate(product,(product.termsChanges??[]).filter(item=>item.id!==change.id),addDays(change.effectiveFrom,-1));const after=resolveProductTermsAtDate(product,product.termsChanges,change.effectiveFrom);const status=productTermsDisplayStatus(change,today);return <div key={change.id}><span><b>{status==="cancelled"?"Отменено":status==="scheduled"?"Запланировано":"Действует"} · {formatDate(change.effectiveFrom)}</b>{productTermsChangeSummary(before,after).map(item=><small key={item.label}>{item.label}: {item.before} → {item.after}</small>)}</span></div>})}</details>}{active&&<AdditionalProductActions label="вклад" onArchive={onArchive} onDelete={onDelete}/>}<AuditHistory events={(finance.state.auditEvents??[]).filter(event=>event.entityType==="product"&&event.entityId===product.id)}/></div>
}

function AdditionalProductActions({label,onArchive,onDelete}:{label:string;onArchive:()=>void;onDelete:()=>void}){return <details className="panel account-management"><summary><span><b>Дополнительные действия</b><small>Архив и удаление: {label}</small></span><ChevronRight size={19}/></summary><div className="account-management-content product-additional-actions"><button className="product-additional-action" onClick={onArchive}><span><b>Переместить в архив</b><small>Скрыть продукт, сохранив историю и расчёты</small></span><ChevronRight size={18}/></button><button className="product-additional-action destructive" onClick={onDelete}><span><b>Удалить {label}</b><small>Потребуется подтверждение и причина</small></span><ChevronRight size={18}/></button></div></details>}

function formatSummaryMoney(value:number,currency:string){return Math.abs(value)>=100_000_000?formatCompactMoney(value,currency):formatMoney(value,currency)}
function SummaryMoney({value,currency,className}:{value:number;currency:string;className?:string}){const exact=formatMoney(value,currency),compact=Math.abs(value)>=100_000_000;return <strong className={`summary-value${compact?" is-compact":""}${className?` ${className}`:""}`} title={exact} aria-label={exact}>{compact?formatCompactMoney(value,currency):exact}</strong>}

function monthDistance(from:string,to:string){const start=new Date(`${from}T12:00:00`),end=new Date(`${to}T12:00:00`);return Math.max(0,(end.getFullYear()-start.getFullYear())*12+end.getMonth()-start.getMonth()-(end.getDate()<start.getDate()?1:0));}

function Portfolio({
  finance,
  onBuy,
  onSell
  ,onPrice
  ,marketQuotes
}: {
  finance: ReturnType<typeof useFinance>;
  onBuy: () => void;
  onSell: (id: string) => void;
  onPrice: (id: string) => void;
  marketQuotes:ReturnType<typeof useMarketQuotes>;
}) {
  useEffect(()=>{void marketQuotes.refresh(false)},[]);
  const [portfolioView, setPortfolioView] = useState<"overview" | "assets">("overview");
  const [assetTab, setAssetTab] = useState<PortfolioAssetType|"all">("all");
  const [statusTab, setStatusTab] = useState<"open" | "sold">("open");
  const [showAssetFilters,setShowAssetFilters]=useState(false);
  const [selectedAssetId,setSelectedAssetId]=useState<string|null>(null);
  const portfolioTabs: Array<{ value: PortfolioAssetType; label: string }> = [
    { value: "stock", label: "Акции" },
    { value: "bond", label: "Облигации" },
    { value: "crypto", label: "Криптовалюта" },
    { value: "currency", label: "Валюта" },
    { value: "metal", label: "Прочее" }
  ];
  const typePortfolio = finance.state.portfolio.filter(asset => assetTab==="all"||asset.assetType === assetTab);
  const filteredPortfolio = typePortfolio.filter(asset => asset.status === statusTab);
  const investmentEvents = typePortfolio
    .flatMap(asset => [
      { id: `${asset.id}-buy`, kind: "buy" as const, date: asset.purchaseDate, label: "Покупка актива", asset, amount: -(asset.purchaseBaseAmount ?? asset.purchaseAmount + asset.purchaseCommission), sale: undefined },
      ...(asset.sales?.map(sale => ({ id: sale.id, kind: "sell" as const, date: sale.date, label: sale.quantity !== undefined ? `Частичная продажа · ${formatQuantity(sale.quantity)}` : "Продажа актива", asset, amount: sale.baseAmount, sale })) ?? [])
    ])
    .sort((a, b) => b.date.localeCompare(a.date));
  const totalPurchase = filteredPortfolio.reduce((sum, asset) => sum + asset.purchaseAmount * (asset.purchaseExchangeRate ?? 1), 0);
  const totalCommission = filteredPortfolio.reduce((sum, asset) => sum + asset.purchaseCommission * (asset.purchaseCommissionExchangeRate ?? 1) + (asset.saleCommission ?? 0) * (asset.saleCommissionExchangeRate ?? 1), 0);
  const totalResult = filteredPortfolio.reduce((sum, asset) => sum + investmentResult(asset).profit, 0);
  const selectedAsset=selectedAssetId?finance.state.portfolio.find(asset=>asset.id===selectedAssetId):undefined;

  if(selectedAsset)return <AssetDetail asset={selectedAsset} finance={finance} onBack={()=>setSelectedAssetId(null)} onSell={()=>onSell(selectedAsset.id)} onPrice={()=>onPrice(selectedAsset.id)} onCancel={()=>{const reason=requestCancellationReason(selectedAsset.name);if(reason){finance.deleteInvestmentAsset(selectedAsset.id,reason);setSelectedAssetId(null)}}}/>;
  if(!finance.state.portfolio.some(asset=>asset.recordStatus!=="cancelled"))return <section className="purpose-empty"><span>📊</span><h2>Добавьте первый актив</h2><p>После покупки FinOK покажет стоимость портфеля, вложения и финансовый результат.</p><button className="primary" onClick={onBuy}><Plus size={18}/> Купить или добавить актив</button></section>;

  return (
    <>
      <div className="asset-tabs portfolio-view-tabs">
        <button className={portfolioView === "overview" ? "active" : ""} onClick={() => setPortfolioView("overview")}>Обзор</button>
        <button className={portfolioView === "assets" ? "active" : ""} onClick={() => setPortfolioView("assets")}>Активы</button>
      </div>

      {portfolioView === "overview" && <PortfolioOverview portfolio={(finance.state.showArchivedData ? finance.state.portfolio : finance.state.portfolio.filter(asset => !finance.state.accounts.find(account => account.id === asset.purchaseAccountId)?.archived && (!asset.saleAccountId || !finance.state.accounts.find(account => account.id === asset.saleAccountId)?.archived))).filter(asset=>asset.recordStatus!=="cancelled")} />}
      {portfolioView === "assets" && <>
      <div className="asset-filter-bar"><div><strong>{assetTab==="all"?"Все активы":portfolioTabs.find(item=>item.value===assetTab)?.label}</strong><small>{statusTab==="open"?"В портфеле":"Проданные"}</small></div><button className="small-button" onClick={()=>setShowAssetFilters(true)}><SlidersHorizontal size={16}/> Фильтр</button></div>
      <div className="quote-refresh-bar"><span>{marketQuotes.loading?"Загружаем котировки…":marketQuotes.error??"Котировки обновляются автоматически"}</span><button className="small-button" disabled={marketQuotes.loading} onClick={()=>void marketQuotes.refresh(true)}>{marketQuotes.loading?"Обновление…":"Обновить котировки"}</button></div>

      <div className="summary-grid">
        <article className="summary primary-card">
          <span>{statusTab === "open" ? "Активов в портфеле" : "Проданных активов"}</span>
          <strong>{filteredPortfolio.length}</strong>
        </article>
        <article className="summary">
          <span>Стоимость покупки</span>
          <strong>{formatMoney(totalPurchase)}</strong>
        </article>
        <article className="summary">
          <span>{statusTab === "sold" ? "Финансовый результат" : "Комиссии"}</span>
          <strong className={statusTab === "sold" && totalResult >= 0 ? "income" : "expense"}>
            {formatMoney(statusTab === "sold" ? totalResult : totalCommission)}
          </strong>
        </article>
      </div>

      <BottomSheet open={showAssetFilters} onClose={()=>setShowAssetFilters(false)} title="Фильтр активов" description="Тип и состояние позиции" className="asset-filter-sheet"><fieldset><legend>Тип</legend><label><input type="radio" checked={assetTab==="all"} onChange={()=>setAssetTab("all")}/>Все</label>{portfolioTabs.map(item=><label key={item.value}><input type="radio" checked={assetTab===item.value} onChange={()=>setAssetTab(item.value)}/>{item.label}</label>)}</fieldset><fieldset><legend>Статус</legend><label><input type="radio" checked={statusTab==="open"} onChange={()=>setStatusTab("open")}/>В портфеле</label><label><input type="radio" checked={statusTab==="sold"} onChange={()=>setStatusTab("sold")}/>Проданные</label></fieldset><button className="primary asset-filter-apply" onClick={()=>setShowAssetFilters(false)}>Применить</button></BottomSheet>

      <div className="section-grid portfolio-grid">
        <section className="panel">
          <div className="panel-title">
            <h2>{statusTab === "open" ? "В портфеле" : "Проданные"}</h2>
            <button className="small-button" onClick={onBuy}><Plus size={16} /> Купить актив</button>
          </div>
          <div className="portfolio-list">
            {filteredPortfolio.map(asset => {
              const result = investmentResult(asset);
              const soldQuantity = (asset.sales ?? []).reduce((sum, sale) => sum + (sale.quantity ?? 0), 0);
              const remainingQuantity = asset.quantity !== undefined ? Math.max(0, asset.quantity - soldQuantity) : asset.status === "open" ? 1 : 0;
              const currentValue = asset.currentPrice !== undefined ? asset.currentPrice * remainingQuantity * (asset.currentPriceExchangeRate ?? 1) : undefined;
              const purchaseAccount = finance.state.accounts.find(account => account.id === asset.purchaseAccountId);
              const saleAccount = finance.state.accounts.find(account => account.id === asset.saleAccountId);
              const debitTotal = investmentPurchaseDebit(asset);
              const creditTotal = investmentSaleCredit(asset);

              return (
                <div className="portfolio-card" key={asset.id} role="button" tabIndex={0} onClick={()=>setSelectedAssetId(asset.id)} onKeyDown={event=>{if(event.key==="Enter")setSelectedAssetId(asset.id)}}>
                  <div className="portfolio-main">
                    <span className="account-icon">{portfolioAssetIcon(asset.assetType)}</span>
                    <div>
                      <strong>{asset.name}</strong>
                      <small>{portfolioAssetTypeLabel(asset.assetType)} · {asset.status === "open" ? "В портфеле" : "Продан"}</small>
                      <small>{exchangeName(asset.exchangeId)}{asset.ticker?` · ${asset.ticker}`:""}</small>
                      {asset.recordStatus==="cancelled"&&<small className="cancelled-label">Отменён · {asset.cancellation?.effectiveDate} · {asset.cancellation?.reason}</small>}
                      {asset.status === "sold" && asset.saleDate && <small>продажа {formatDate(asset.saleDate)}</small>}
                    </div>
                  </div>
                  <div className="portfolio-glance"><div><span>{asset.status==="open"?"Текущая стоимость":"Реализованный результат"}</span><b className={asset.status==="sold"?(result.profit>=0?"income":"expense"):""}>{asset.status==="open"?(currentValue!==undefined?formatMoney(currentValue):"Цена не указана"):formatMoney(result.profit)}</b></div><span>{asset.status==="open"?(asset.currentPriceChange===undefined?"Откройте подробности":`${asset.currentPriceChange>=0?"+":""}${asset.currentPriceChange.toFixed(2)}%`):formatPercent(result.yieldPercent)}</span></div>
                  <div className="portfolio-values">
                    <div>
                      <span>Стоимость покупки</span>
                      <b>{formatMoney(asset.purchaseAmount, asset.currency)}</b>
                    </div>
                    <div>
                      <span>Комиссия покупки</span>
                      <b>{formatMoney(asset.purchaseCommission, asset.purchaseCommissionCurrency ?? asset.currency)}</b>
                    </div>
                    {asset.quantity !== undefined && (
                      <div>
                        <span>Количество</span>
                        <b>{formatQuantity(asset.quantity)}</b>
                      </div>
                    )}
                    <div>
                      <span>Итого списано</span>
                      <b>{formatMoney(debitTotal, purchaseAccount?.currency ?? asset.currency)}</b>
                    </div>
                    <div>
                      <span>Счёт покупки</span>
                      <b>{purchaseAccount?.name ?? "Счёт не найден"}</b>
                    </div>
                    <div>
                      <span>Дата покупки</span>
                      <b>{formatDate(asset.purchaseDate)}</b>
                    </div>
                    {asset.status === "sold" && (
                      <>
                        <div>
                          <span>Стоимость продажи</span>
                          <b>{formatMoney(asset.saleAmount ?? 0, asset.saleCurrency ?? asset.currency)}</b>
                        </div>
                        <div>
                          <span>Комиссия продажи</span>
                          <b>{formatMoney(asset.saleCommission ?? 0, asset.saleCommissionCurrency ?? asset.saleCurrency ?? asset.currency)}</b>
                        </div>
                        <div>
                          <span>Итого поступило</span>
                          <b>{formatMoney(creditTotal, saleAccount?.currency ?? asset.saleCurrency ?? asset.currency)}</b>
                        </div>
                        <div>
                          <span>Счёт продажи</span>
                          <b>{saleAccount?.name ?? "Счёт не найден"}</b>
                        </div>
                        <div>
                          <span>Дата продажи</span>
                          <b>{asset.saleDate ? formatDate(asset.saleDate) : "—"}</b>
                        </div>
                        <div>
                          <span>{result.profit >= 0 ? "Прибыль" : "Убыток"}</span>
                          <b className={result.profit >= 0 ? "income" : "expense"}>{formatMoney(result.profit)}</b>
                        </div>
                        <div>
                          <span>Доходность</span>
                          <b className={result.profit >= 0 ? "income" : "expense"}>{formatPercent(result.yieldPercent)}</b>
                        </div>
                      </>
                    )}
                    {asset.status === "open" && (
                      <><div>
                        <span>Статус</span>
                        <b>В портфеле</b>
                      </div><div><span>Осталось</span><b>{asset.quantity !== undefined ? formatQuantity(remainingQuantity) : "Вся позиция"}</b></div><div><span>Текущая цена</span><b>{asset.currentPrice!==undefined?formatMoney(asset.currentPrice,asset.currentPriceCurrency??asset.currency):"Укажите цену"}</b></div><div><span>Изменение</span><b className={(asset.currentPriceChange??0)>=0?"income":"expense"}>{asset.currentPriceChange===undefined?"—":`${asset.currentPriceChange>=0?"+":""}${asset.currentPriceChange.toFixed(2)}%`}</b></div><div><span>Текущая стоимость</span><b>{currentValue !== undefined ? formatMoney(currentValue) : "Укажите цену"}</b></div><div><span>Обновлено</span><b>{asset.currentPriceUpdatedAt?new Date(asset.currentPriceUpdatedAt).toLocaleString("ru-RU"):"—"}</b></div><div><span>Источник</span><b>{asset.quoteSource==="t-invest"?"T‑Инвестиции":asset.quoteSource==="moex"?"MOEX ISS":"Ручная цена"}</b></div></>
                    )}
                  </div>
                  {asset.comment && <small className="product-comment">{asset.comment}</small>}
                  {asset.quoteError&&<div className="quote-error">Не удалось обновить: {asset.quoteError} Последняя сохранённая цена оставлена без изменений.</div>}
                  <AuditHistory events={(finance.state.auditEvents??[]).filter(event=>event.entityType==="investment"&&event.entityId===asset.id)}/>
                  <div className="portfolio-actions" onClick={event=>event.stopPropagation()}>
                    {asset.status === "open" && asset.recordStatus!=="cancelled" && <button className="small-button" onClick={() => onSell(asset.id)}>Продать</button>}
                    {asset.status === "open" && asset.recordStatus!=="cancelled" && <button className="small-button" onClick={() => onPrice(asset.id)}>Обновить цену</button>}
                    {asset.recordStatus!=="cancelled"&&<button className="delete" onClick={() => { const reason=requestCancellationReason(asset.name);if(reason)finance.deleteInvestmentAsset(asset.id,reason); }} aria-label="Удалить">
                      <Trash2 size={16} />
                    </button>}
                  </div>
                </div>
              );
            })}
            {!filteredPortfolio.length && <div className="empty">{statusTab === "open" ? "В этом разделе пока нет активов." : "В этом разделе пока нет проданных активов."}</div>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-title"><h2>История операций</h2><span>{investmentEvents.length}</span></div>
          <div className="portfolio-types">
            {investmentEvents.map(event => {
              const result = investmentResult(event.asset);
              const commission = event.kind === "buy" ? event.asset.purchaseCommission : event.sale?.commission ?? 0;
              const commissionCurrency = event.kind === "buy" ? event.asset.purchaseCommissionCurrency ?? event.asset.currency : event.sale?.commissionCurrency ?? event.asset.currency;
              const eventAccount = finance.state.accounts.find(account => account.id === (event.kind === "buy" ? event.asset.purchaseAccountId : event.sale?.accountId));
              const accountAmount = event.kind === "buy" ? investmentPurchaseDebit(event.asset) : event.sale?.accountAmount ?? 0;

              return (
                <div className="investment-event" key={event.id}>
                  <div className="investment-event-head">
                    <span>{portfolioAssetIcon(event.asset.assetType)} {event.label}</span>
                    <b className={event.amount >= 0 ? "income" : "expense"}>{formatMoney(event.amount)}</b>
                  </div>
                  <div className="investment-event-values">
                    <div>
                      <span>Актив</span>
                      <b>{event.asset.name}</b>
                    </div>
                    <div>
                      <span>{event.kind === "buy" ? "Стоимость покупки" : "Стоимость продажи"}</span>
                      <b>{formatMoney(event.kind === "buy" ? event.asset.purchaseAmount : event.sale?.amount ?? 0, event.kind === "buy" ? event.asset.currency : event.sale?.currency ?? event.asset.currency)}</b>
                    </div>
                    {event.asset.quantity !== undefined && (
                      <div>
                        <span>Количество</span>
                        <b>{formatQuantity(event.asset.quantity)}</b>
                      </div>
                    )}
                    <div>
                      <span>Комиссия</span>
                      <b>{formatMoney(commission, commissionCurrency)}</b>
                    </div>
                    <div>
                      <span>{event.kind === "buy" ? "Итого списано" : "Итого поступило"}</span>
                      <b>{formatMoney(accountAmount, eventAccount?.currency ?? event.asset.currency)}</b>
                    </div>
                    {event.kind === "sell" && (
                      <div>
                        <span>{result.profit >= 0 ? "Прибыль" : "Убыток"}</span>
                        <b className={result.profit >= 0 ? "income" : "expense"}>{formatMoney(result.profit)}</b>
                      </div>
                    )}
                    <div>
                      <span>Дата</span>
                      <b>{formatDate(event.date)}</b>
                    </div>
                  </div>
                </div>
              );
            })}
            {!investmentEvents.length && <div className="empty">История появится после покупки или продажи.</div>}
          </div>
        </section>
      </div>
      </>}
    </>
  );
}

function AssetDetail({asset,finance,onBack,onSell,onPrice,onCancel}:{asset:InvestmentAsset;finance:ReturnType<typeof useFinance>;onBack:()=>void;onSell:()=>void;onPrice:()=>void;onCancel:()=>void}){
  const purchaseAccount=finance.state.accounts.find(account=>account.id===asset.purchaseAccountId);
  const saleAccount=finance.state.accounts.find(account=>account.id===asset.saleAccountId);
  const result=investmentResult(asset);
  const soldQuantity=(asset.sales??[]).reduce((sum,sale)=>sum+(sale.quantity??0),0);
  const remainingQuantity=asset.quantity!==undefined?Math.max(0,asset.quantity-soldQuantity):asset.status==="open"?1:0;
  const currentValue=asset.currentPrice!==undefined?asset.currentPrice*remainingQuantity*(asset.currentPriceExchangeRate??1):undefined;
  const unrealized=currentValue===undefined?undefined:currentValue-(asset.purchaseBaseAmount??asset.purchaseAmount+asset.purchaseCommission);
  const edgeSwipe=useEdgeSwipeBack(onBack);
  return <div className="asset-detail-screen edge-swipe-surface" {...edgeSwipe}>
    <header className="account-detail-header"><button onClick={onBack}><ArrowLeft size={20}/>Назад</button><div><h2>{portfolioAssetIcon(asset.assetType)} {asset.name}</h2><small>{portfolioAssetTypeLabel(asset.assetType)} · {asset.status==="open"?"В портфеле":"Продан"}</small></div></header>
    <section className="asset-detail-hero"><span>{asset.status==="open"?"Текущая стоимость":"Результат завершённой сделки"}</span><strong className={asset.status==="sold"?(result.profit>=0?"income":"expense"):""}>{asset.status==="open"?(currentValue!==undefined?formatMoney(currentValue):"Цена не указана"):formatMoney(result.profit)}</strong><small>{asset.status==="open"?(unrealized===undefined?"Без текущей цены нельзя рассчитать прибыль или убыток":"Нереализованный результат — прибыль или убыток по активу, который ещё не продан"):`Реализованный результат · ${formatPercent(result.yieldPercent)}`}</small></section>
    {asset.currentPrice===undefined&&asset.status==="open"&&<div className="asset-price-callout"><div><strong>Текущая цена не указана</strong><small>Добавьте цену, чтобы FinOK рассчитал стоимость и результат позиции.</small></div><button className="primary-button" onClick={onPrice}>Указать цену</button></div>}
    <div className="account-daily-actions asset-daily-actions">{asset.status==="open"&&asset.recordStatus!=="cancelled"&&<button onClick={onSell}>Продать</button>}{asset.status==="open"&&asset.recordStatus!=="cancelled"&&<button onClick={onPrice}>{asset.currentPrice===undefined?"Указать цену":"Обновить цену"}</button>}</div>
    <section className="panel"><div className="panel-title"><div><h2>Ключевые показатели</h2><small>Основные суммы без технических деталей</small></div></div><div className="asset-detail-metrics"><div><span>Вложено</span><b>{formatMoney(investmentPurchaseDebit(asset),purchaseAccount?.currency??asset.currency)}</b></div><div><span>Количество</span><b>{asset.quantity!==undefined?formatQuantity(remainingQuantity):"Вся позиция"}</b></div><div><span>Текущая цена</span><b>{asset.currentPrice!==undefined?formatMoney(asset.currentPrice,asset.currentPriceCurrency??asset.currency):"Не указана"}</b></div><div><span>{asset.status==="open"?"Нереализованный результат":"Реализованный результат"}</span><b className={(asset.status==="open"?(unrealized??0):result.profit)>=0?"income":"expense"}>{asset.status==="open"?(unrealized!==undefined?formatMoney(unrealized):"—"):formatMoney(result.profit)}</b></div></div></section>
    <details className="panel asset-detail-more"><summary>Подробности покупки и операции</summary><div className="asset-detail-metrics"><div><span>Счёт покупки</span><b>{purchaseAccount?.name??"Счёт не найден"}</b></div><div><span>Дата покупки</span><b>{formatDate(asset.purchaseDate)}</b></div><div><span>Сумма покупки</span><b>{formatMoney(asset.purchaseAmount,asset.currency)}</b></div><div><span>Комиссия</span><b>{formatMoney(asset.purchaseCommission,asset.purchaseCommissionCurrency??asset.currency)}</b></div>{asset.status==="sold"&&<><div><span>Счёт продажи</span><b>{saleAccount?.name??"Счёт не найден"}</b></div><div><span>Получено</span><b>{formatMoney(investmentSaleCredit(asset),saleAccount?.currency??asset.currency)}</b></div></>}</div><AuditHistory events={(finance.state.auditEvents??[]).filter(event=>event.entityType==="investment"&&event.entityId===asset.id)}/></details>
    {asset.recordStatus!=="cancelled"&&<details className="panel asset-danger-zone"><summary>Отмена записи</summary><p>Финансовая история сохранится в журнале. Укажите причину отмены перед подтверждением.</p><button className="danger" onClick={onCancel}>Отменить запись об активе</button></details>}
  </div>
}

function investmentResult(asset: InvestmentAsset) {
  const invested = asset.purchaseBaseAmount ?? asset.purchaseAmount + asset.purchaseCommission;
  const returned = asset.saleBaseAmount ?? (asset.saleAmount ?? 0) - (asset.saleCommission ?? 0);
  const soldQuantity = (asset.sales ?? []).reduce((sum, sale) => sum + (sale.quantity ?? 0), 0);
  const soldFraction = asset.quantity !== undefined ? Math.min(1, soldQuantity / asset.quantity) : asset.sales?.length || asset.status === "sold" ? 1 : 0;
  const allocatedCost = invested * soldFraction;
  const profit = returned - allocatedCost;
  const yieldPercent = allocatedCost ? (profit / allocatedCost) * 100 : 0;

  return { profit, yieldPercent };
}

function formatPercent(value: number) {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value)}%`;
}

function formatQuantity(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 8 }).format(value);
}

function formatTransferRate(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 6 }).format(value);
}

function diffInDays(from: string, to: string) {
  const start = parseDate(from).getTime();
  const end = parseDate(to).getTime();
  return Math.floor((end - start) / 86_400_000);
}

function clampForecastDays(value: string) {
  const days = Number(value);
  if (!Number.isFinite(days)) return 1;
  return Math.min(366, Math.max(1, Math.trunc(days)));
}

function subscriptionSuggestions(transactions:Transaction[],forecasts:Forecast[],today:string){const from=addMonths(today,-6);const groups=new Map<string,{key:string;title:string;accountId:string;categoryId?:string;amounts:number[];months:Set<string>;lastDate:string}>();for(const tx of transactions){if(tx.type!=="expense"||tx.recordStatus==="cancelled"||tx.date<from)continue;const title=(tx.title||tx.comment||tx.categoryId||"").trim();if(!title)continue;const key=`${tx.accountId}:${tx.categoryId??""}:${title.toLocaleLowerCase("ru-RU")}`;const group=groups.get(key)??{key,title,accountId:tx.accountId,categoryId:tx.categoryId,amounts:[],months:new Set<string>(),lastDate:tx.date};group.amounts.push(tx.amount);group.months.add(tx.date.slice(0,7));if(tx.date>group.lastDate)group.lastDate=tx.date;groups.set(key,group)}const existing=new Set(forecasts.filter(item=>item.isSubscription).map(item=>(item.comment??"").toLocaleLowerCase("ru-RU")));return [...groups.values()].filter(item=>item.months.size>=3&&!existing.has(item.title.toLocaleLowerCase("ru-RU"))).map(item=>({...item,months:item.months.size,amount:item.amounts.reduce((sum,value)=>sum+value,0)/item.amounts.length})).slice(0,5)}

function addDays(date: string, days: number) {
  const value = parseDate(date);
  value.setDate(value.getDate() + days);
  return toDateInputValue(value);
}

function addMonths(date: string, months: number) {
  const value = parseDate(date);
  const day = value.getDate();
  value.setDate(1);
  value.setMonth(value.getMonth() + months);
  value.setDate(Math.min(day, daysInMonth(value.getFullYear(), value.getMonth())));
  return toDateInputValue(value);
}

function parseDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function daysInMonth(year: number, monthIndex: number) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short", year: "numeric" }).format(parseDate(date));
}

function parseOptionalAmount(value: string) {
  if (!value.trim()) return undefined;
  const amount = Number(value.replace(",", "."));
  return Number.isFinite(amount) ? amount : undefined;
}

function transactionHasAccountEntry(tx: Transaction, accountId: string) {
  if (tx.relatedAccountIds?.includes(accountId)) return true;
  if (tx.parts?.length) return tx.parts.some(part => part.accountId === accountId);
  return tx.accountId === accountId || tx.destinationAccountId === accountId;
}

function transactionAccountIds(tx: Transaction) {
  if (tx.parts?.length) return Array.from(new Set(tx.parts.map(part => part.accountId)));
  return [tx.accountId, tx.destinationAccountId].filter((id): id is string => Boolean(id));
}

function transactionAnalyticsEntries(tx: Transaction, inheritedCancellation?: Transaction["cancellation"]): Transaction[] {
  if(tx.recordStatus==="archived"||tx.recordStatus==="deleted")return [];
  if(tx.recordStatus==="refunded")return [];
  const cancellation = tx.recordStatus === "cancelled" ? tx.cancellation : inheritedCancellation;
  if (!cancellation) return [tx];
  const reversalType = tx.type === "income" ? "expense" : tx.type === "expense" ? "income" : tx.type;
  return [tx, { ...tx, id: `reversal:${cancellation.id}:${tx.id}`, type: reversalType, title: `Отмена: ${tx.title ?? tx.comment ?? "операция"}`, date: cancellation.effectiveDate, comment: cancellation.reason, recordStatus: "active", cancellation: undefined, revisions: undefined, parts: tx.parts?.map(part => ({ ...part, id: `reversal:${part.id}`, direction: part.direction === "in" ? "out" : "in" })) }];
}

function requestCancellationReason(label: string) {
  const reason=prompt(`Причина отмены «${label}»:`, "Ошибочная запись");
  return reason?.trim() || null;
}

function AuditHistory({events,title="История изменений"}:{events:AuditEvent[];title?:string}) {
  const sorted=[...events].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  return <details className="audit-history"><summary>{title} ({sorted.length})</summary>{sorted.length?<div className="audit-list">{sorted.map(event=><div className="audit-row" key={event.id}><span className={`audit-action ${event.action}`}>{auditActionLabel(event.action)}</span><div><strong>{event.details??auditEventTitle(event)}</strong><small>{new Date(event.createdAt).toLocaleString("ru-RU")} · {auditEntityLabel(event.entityType)}</small>{auditChangeSummary(event)&&<small>{auditChangeSummary(event)}</small>}</div></div>)}</div>:<div className="empty">Изменений пока нет.</div>}</details>;
}

function auditActionLabel(action:AuditEvent["action"]){return({create:"Создано",update:"Изменено",archive:"Перенесено в архив",restore:"Восстановлено",delete:"Удалено",cancel:"Отменено",refund:"Возврат",import:"Импортировано"})[action]}
function auditEntityLabel(type:string){return({transaction:"Операция",event:"Событие",account:"Счёт",product:"Банковский продукт",investment:"Инвестиция",budget:"Бюджет",exchangeRate:"Курс валюты",backup:"Резервная копия",adjustment:"Корректировка",reconciliation:"Сверка счёта",category:"Категория",categorizationRule:"Правило категоризации",forecast:"Прогноз",goal:"Финансовая цель",scenario:"Сценарий",financialScenario:"Сценарий Кэша"} as Record<string,string>)[type]??"Объект"}
function auditEventTitle(event:AuditEvent){const value=(event.nextValue??event.previousValue) as Record<string,unknown>|undefined;const name=value&&(value.name??value.title??value.comment);return `${auditEntityLabel(event.entityType)}${name?` «${String(name)}»`:""}: ${auditActionLabel(event.action).toLocaleLowerCase("ru-RU")}`}
function auditChangeSummary(event:AuditEvent){if(!event.previousValue||!event.nextValue||typeof event.previousValue!=="object"||typeof event.nextValue!=="object")return"";const before=event.previousValue as Record<string,unknown>;const after=event.nextValue as Record<string,unknown>;const labels:Record<string,string>={name:"Название",title:"Название",amount:"Сумма",initialBalance:"Начальный баланс",archived:"Архив",recordStatus:"Статус",annualRate:"Ставка",limit:"Лимит",month:"Месяц",currentPrice:"Текущая цена",date:"Дата",type:"Тип",currency:"Валюта",priority:"Приоритет",enabled:"Включено"};const fields=Object.keys(after).filter(key=>labels[key]&&JSON.stringify(before[key])!==JSON.stringify(after[key]));return fields.slice(0,4).map(key=>`${labels[key]}: ${auditValue(before[key])} → ${auditValue(after[key])}`).join(" · ")}
function auditValue(value:unknown){if(value===undefined||value===null||value==="")return"не указано";if(value===true)return"да";if(value===false)return"нет";const labels:Record<string,string>={active:"активно",cancelled:"отменено",archived:"в архиве",deleted:"удалено",refunded:"возвращено",income:"доход",expense:"расход",reimbursement:"возмещение расхода",transfer:"перевод"};return labels[String(value)]??String(value)}

type ChatDraft =
  | {
      kind: "investment_buy";
      assetType?: PortfolioAssetType;
      name?: string;
      amount?: number;
      commission?: number;
      accountId?: string;
      quantity?: number;
      date?: string;
      comment: string;
    }
  | {
      kind: "currency_buy";
      fromAmount?: number;
      fromCurrency?: string;
      toAmount?: number;
      toCurrency?: string;
      rate?: number;
      fromAccountId?: string;
      toAccountId?: string;
      date?: string;
      comment: string;
    }
  | {
      kind: "transaction";
      type: Exclude<TransactionType, "investment"|"reimbursement">;
      amount?: number;
      accountId?: string;
      categoryId?: string;
      date?: string;
      comment: string;
    };

const CHAT_STORAGE_KEY = "finok-chat-history-v1";
type SelectedChatImage = { file: File; previewUrl: string; source: "photo" | "file" };
type PendingReceiptReview = { draft: ReceiptDraft; accountId?: string; duplicate: boolean; duplicateConfirmed?: boolean };
function Chat({ finance,initialAction,initialRuleDraft,onRuleDraftConsumed,onCreateLoanFromScenario }: { finance: ReturnType<typeof useFinance>;initialAction?:"text"|"receipt";initialRuleDraft?:Partial<Pick<CategorizationRule,"text"|"categoryId">>;onRuleDraftConsumed?:()=>void;onCreateLoanFromScenario?:(scenario:FinancialScenario)=>void }) {
  const [message, setMessage] = useState("");
  const messages = finance.state.chatMessages ?? [];
  const setMessages = finance.setChatMessages;
  const [pendingOperation, setPendingOperation] = useState<PendingOperation | null>(null);
  const [pendingDraftSource,setPendingDraftSource]=useState<"cash_chat"|"receipt">("cash_chat");
  const [pendingEntity,setPendingEntity]=useState<{command:ChatEntityCommand;resume?:PendingOperation}|null>(null);
  const [pendingBatch,setPendingBatch]=useState<Array<{operation:PendingOperation;confidence:Record<string,number>}>>([]);
  const [pendingScenario,setPendingScenario]=useState<FinancialScenario|null>(null);
  const [activeScenario,setActiveScenario]=useState<FinancialScenario|null>(null);
  const [isUnderstanding,setIsUnderstanding]=useState(false);
  const [isRecording,setIsRecording]=useState(false);
  const [isTranscribing,setIsTranscribing]=useState(false);
  const [isReadingReceipt,setIsReadingReceipt]=useState(false);
  const [rulesOpen,setRulesOpen]=useState(Boolean(initialRuleDraft));
  const [attachmentMenuOpen,setAttachmentMenuOpen]=useState(false);
  const [selectedImage,setSelectedImage]=useState<SelectedChatImage>();
  const [attachmentUrls,setAttachmentUrls]=useState<Record<string,string|undefined>>({});
  const [pendingReceipt,setPendingReceipt]=useState<PendingReceiptReview>();
  const [pendingVoice,setPendingVoice]=useState<ChatMessage["voice"]>();
  const recorderRef=useRef<MediaRecorder|null>(null);
  const recorderStartedAtRef=useRef(0);
  const audioChunksRef=useRef<Blob[]>([]);
  const photoInputRef=useRef<HTMLInputElement|null>(null);
  const fileInputRef=useRef<HTMLInputElement|null>(null);
  const messageInputRef=useRef<HTMLInputElement|null>(null);
  const messagesRef=useRef<HTMLDivElement|null>(null);
  const chatScrollBeforeRules=useRef<{top:number;atBottom:boolean}|null>(null);
  const chatMode="auto" as const;

  function chatContext(){return {
    accounts: finance.state.accounts,
    categories: finance.state.categories,
    categoryLearning:finance.state.categoryLearning,
    knownAssets: finance.state.portfolio,
    currentDate: new Date(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    defaultAccountId:finance.state.chatDefaults?.accountId,
    defaultCurrency:finance.state.chatDefaults?.currency??finance.state.baseCurrency
  }}

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (saved && (finance.state.chatMessages?.length ?? 0) === 0) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length) finance.setChatMessages(parsed.map(item=>({...item,createdAt:item.createdAt??new Date().toISOString()})));
      }
      localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch { localStorage.removeItem(CHAT_STORAGE_KEY); }
    // Однократная миграция старой локальной истории в синхронизируемое состояние.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(()=>{if(initialAction==="text")messageInputRef.current?.focus();if(initialAction==="receipt")photoInputRef.current?.click()},[initialAction]);
  useEffect(()=>{if(initialRuleDraft)setRulesOpen(true)},[initialRuleDraft]);
  useEffect(()=>()=>{if(selectedImage)URL.revokeObjectURL(selectedImage.previewUrl)},[selectedImage]);
  useEffect(()=>{let active=true;const imageMessages=messages.filter(item=>item.attachment);void Promise.all(imageMessages.map(async item=>{const id=item.attachment!.id;try{return [id,await loadChatImagePreview(id)] as const}catch{return [id,undefined] as const}})).then(entries=>{if(active)setAttachmentUrls(current=>({...current,...Object.fromEntries(entries)}))});return()=>{active=false}},[messages]);
  useEffect(()=>{if(!activeScenario){const saved=[...(finance.state.financialScenarios??[])].filter(item=>item.status==="saved").sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0];if(saved)setActiveScenario(saved)}},[finance.state.financialScenarios,activeScenario]);
  useEffect(()=>{const node=messagesRef.current;if(!node)return;node.scrollTo({top:node.scrollHeight,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})},[messages.length,pendingBatch.length,pendingOperation?.updatedAt,pendingScenario?.updatedAt,activeScenario?.updatedAt]);
  useEffect(()=>{if(rulesOpen||!chatScrollBeforeRules.current)return;const saved=chatScrollBeforeRules.current;requestAnimationFrame(()=>{const node=messagesRef.current;if(!node)return;node.scrollTop=saved.atBottom?node.scrollHeight:saved.top;chatScrollBeforeRules.current=null})},[rulesOpen]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = message.trim();
    if ((!text && !selectedImage) || isUnderstanding || isReadingReceipt) return;
    if (selectedImage) { await handleReceipt(selectedImage.file, text, selectedImage.previewUrl); return; }

    const userMessage: ChatMessage = { id: crypto.randomUUID(), author: "user", text, createdAt:new Date().toISOString(),kind:pendingVoice?"voice":"text",voice:pendingVoice };
    setPendingVoice(undefined);
    if(pendingScenario&&/^(отмена|отмени|не надо|удалить сценарий)$/i.test(text)){setMessage("");setPendingScenario(null);setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:"Сценарий отменён. Реальные данные не изменялись."}]);return}
    if(activeScenario&&/^(сохранить|сохрани) сценарий$/i.test(text)){setMessage("");const saved=finance.saveFinancialScenario(activeScenario);setActiveScenario(saved);setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:"Сценарий сохранён отдельно от реальных счетов и операций."}]);return}
    const scenarioContext={today:todayDateOnly(),defaultCurrency:finance.state.baseCurrency,loanAccounts:finance.state.accounts.filter(item=>item.baseKind==="loan"||item.baseKind==="installment").map(item=>({id:item.id,name:item.name}))};
    let parsedScenario:ReturnType<typeof parseFinancialScenarioMessage>;
    try{parsedScenario=parseFinancialScenarioMessage(text,pendingScenario??undefined,scenarioContext)}catch{setMessage("");setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"error",text:"Не удалось надёжно распознать параметры сценария. Переформулируйте вопрос и укажите сумму, срок, ставку и тип платежа. Реальные данные не изменялись."}]);return}
    if(parsedScenario.recognized&&parsedScenario.type){
      setMessage("");const now=new Date().toISOString();let baseline:ReturnType<typeof buildScenarioBaseline>;
      try{baseline=pendingScenario?.baselineSnapshot??buildScenarioBaseline(finance.state,finance.balances,{capturedAt:now,asOfDate:scenarioContext.today,horizonMonths:parsedScenario.input.horizonMonths??60})}catch{setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"error",text:"Не удалось зафиксировать baseline для безопасного расчёта. Сценарий не рассчитан, реальные данные не изменялись. Проверьте остатки и курсы валют и попробуйте снова."}]);return}
      const input=parsedScenario.input as ScenarioInput,draft:FinancialScenario={id:pendingScenario?.id??crypto.randomUUID(),type:parsedScenario.type,status:"draft",input,assumptions:pendingScenario?.assumptions??[],baselineSnapshot:baseline,createdAt:pendingScenario?.createdAt??now,updatedAt:now};
      if(parsedScenario.missingFields.length||parsedScenario.confidence==="low"||parsedScenario.warnings.length){const guidance=[parsedScenario.question,...parsedScenario.warnings,parsedScenario.confidence==="low"&&!parsedScenario.question?"Я не уверен, что все критичные параметры распознаны верно. Уточните их одним сообщением.":undefined].filter((item):item is string=>Boolean(item));setPendingScenario(draft);setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",text:`${guidance.join(" ")||"Нужно уточнить параметры сценария."} Расчёт пока не выполнен.`,status:"error"}]);return}
      try{const calculated=createFinancialScenario({id:draft.id,type:parsedScenario.type,input,explicitFields:[...new Set([...Object.keys(pendingScenario?.input??{}),...parsedScenario.explicitFields])],baseline,now});if(pendingScenario)calculated.createdAt=pendingScenario.createdAt;setPendingScenario(null);setActiveScenario(calculated);setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:`Сценарий рассчитан на snapshot от ${new Intl.DateTimeFormat("ru-RU",{dateStyle:"medium",timeStyle:"short"}).format(new Date(baseline.capturedAt))}. Он не создаёт кредит, операцию и не меняет ledger.`}]);return}catch{setPendingScenario(draft);setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"error",text:"Не удалось безопасно рассчитать сценарий по этим параметрам. Я сохранил только черновик в чате; реальные счета, операции и продукты не изменялись. Уточните параметры и попробуйте снова."}]);return}
    }
    if(pendingOperation&&/^(сохранить|сохрани)( как)? черновик$/i.test(text)){
      const id=finance.saveOperationDraft(draftFromPendingOperation(pendingOperation,pendingDraftSource,pendingOperation.fields.comment));setPendingOperation(null);setMessage("");setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:`Черновик сохранён. Он не влияет на баланс. Откройте «Операции → Требует уточнения», чтобы продолжить. ID: ${id}`}]);return;
    }
    if(pendingEntity){setMessage("");if(/^(да|подтверждаю|создать|ок)$/i.test(text)){confirmEntity(pendingEntity,userMessage);return}if(/^(нет|отмена|отмени|не надо)$/i.test(text)){setPendingEntity(null);setPendingOperation(null);setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"error",text:"Создание отменено. Зависимая операция не сохранена. Повторите или уточните ввод."}]);return}const correction=parseEntityCommand(text,{currency:finance.state.chatDefaults?.currency??finance.state.baseCurrency,accountId:finance.state.chatDefaults?.accountId,today:todayDateOnly()});if(correction){setPendingEntity({...pendingEntity,command:correction});setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:`Исправленное резюме:\n${commandSummary(correction)}\n\nПодтвердить создание?`}]);return}setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"error",text:"Ответьте «да», «нет» или повторите исправленную команду целиком."}]);return}
    const entityCommand=parseEntityCommand(text,{currency:finance.state.chatDefaults?.currency??finance.state.baseCurrency,accountId:finance.state.chatDefaults?.accountId,today:todayDateOnly()});if(entityCommand){setMessage("");setPendingEntity({command:entityCommand});setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:`${commandSummary(entityCommand)}\n\nПодтвердить создание? Ничего ещё не сохранено.`}]);return}
    setPendingDraftSource("cash_chat");const context = chatContext();
    const localParsed = parseChatOperationMessage(text, pendingOperation, context);
    if(localParsed.action==="confirm_operation"||localParsed.action==="cancel_operation")return handleParsedOperation(localParsed,userMessage);
    const localBatch = !pendingOperation ? parseChatOperationBatchMessage(text, context) : [localParsed];
    if(localBatch.length>1){const batch=localBatch.map(result=>({operation:mergePendingOperation(null,result),confidence:result.confidence}));setMessage("");setPendingBatch(batch);setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:`Локально распознано операций: ${batch.length}. Проверьте поля и подтвердите пакет.`}]);return}
    const automaticRoute=chooseChatRoute(text,localParsed,pendingOperation);
    const route:ChatRoute=chatMode==="auto"?automaticRoute:chatMode;
    setMessage("");
    if(route==="local"){handleParsedOperation(localParsed,userMessage,"local");return}
    setIsUnderstanding(true);
    try {
      const ai=await parseWithAi(text,context,route);
      const parsedOperations=ai.operations.map(result=>{const resolved=resolveAiNames(result,context);return pendingOperation?{...resolved,action:"update_pending_operation" as const}:resolved});
      if(parsedOperations.length>1){const batch=parsedOperations.map(result=>({operation:mergePendingOperation(null,result),confidence:result.confidence}));setPendingBatch(batch);setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:`ИИ распознал связанных операций: ${batch.length}. Проверьте поля ниже и подтвердите пакет.`}]);return}
      handleParsedOperation(parsedOperations[0]??localParsed,userMessage,route);
    } catch {
      const fallbackBatch=parseChatOperationBatchMessage(text,context);
      if(fallbackBatch.length>1){const batch=fallbackBatch.map(result=>({operation:mergePendingOperation(null,result),confidence:result.confidence}));setPendingBatch(batch);setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:`Облачный ИИ недоступен — локально распознано операций: ${batch.length}. Проверьте поля.`}]);return}
      handleParsedOperation(localParsed,userMessage,"local");
    } finally {setIsUnderstanding(false)}
  }

  function handleParsedOperation(parsed:ReturnType<typeof parseChatOperationMessage>,userMessage:ChatMessage,source?:ChatRoute) {

    if (parsed.action === "cancel_operation") {
      const cancelled = pendingOperation ? { ...pendingOperation, status: "cancelled" as const, updatedAt: new Date().toISOString() } : null;
      setPendingOperation(cancelled);
      setMessages(items => [
        ...items,
        userMessage,
        { id: crypto.randomUUID(), author: "system", status: "success", text: "Операция отменена. Новые записи не созданы." }
      ]);
      return;
    }

    if (parsed.action === "confirm_operation") {
      if (!pendingOperation) {
        setMessages(items => [
          ...items,
          userMessage,
          { id: crypto.randomUUID(), author: "system", status: "error", text: "Нет операции для подтверждения. Опишите операцию одним сообщением." }
        ]);
        return;
      }

      const result = commitPendingOperation(pendingOperation, {
        addTransaction: finance.addTransaction,
        addInvestmentAsset: finance.addInvestmentAsset,
        sellInvestmentAsset: finance.sellInvestmentAsset
      });
      setPendingOperation(result.operation);
      setMessages(items => [
        ...items,
        userMessage,
        { id: crypto.randomUUID(), author: "system", status: result.ok ? "success" : "error", text: result.message }
      ]);
      return;
    }

    const resolvedParsed=parsed.intent==="refund"&&!parsed.correctedFields?.linkedExpenseId?resolveRefundExpense(parsed,finance.state.transactions):parsed;
    const nextOperation = applyRuleToPendingOperation(mergePendingOperation(pendingOperation, resolvedParsed));
    const dependency=missingEntityForOperation(nextOperation);
    if(dependency){setMessage("");setPendingOperation(nextOperation);setPendingEntity({command:dependency,resume:nextOperation});setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:`Для операции нужна новая сущность.\n${commandSummary(dependency)}\n\nПодтвердить создание? Операция пока не сохранена.`}]);return}
    setPendingOperation(nextOperation);
    setMessages(items => [
      ...items,
      userMessage,
      {
        id: crypto.randomUUID(),
        author: "system",
        status: nextOperation.status === "awaiting_confirmation" ? "success" : "error",
        text: nextOperation.status === "awaiting_confirmation"
          ? `${formatPendingOperationConfirmation(nextOperation, finance)}\n\nПодтвердить операцию?`
          : `${formatPendingOperationSummary(nextOperation, finance)}\nНе хватает: ${formatMissingFields(nextOperation.missingFields)}.${source==="local"?"\nОблачный ИИ сейчас недоступен — можно дописать недостающие данные.":""}\nСохранить как черновик и уточнить позже?`
      }
    ]);
  }

  function confirmEntity(pending:{command:ChatEntityCommand;resume?:PendingOperation},userMessage:ChatMessage){const command=pending.command;let createdId="";if(command.kind==="account")createdId=finance.addAccount({name:command.name,currency:command.currency,type:command.accountType,initialBalance:0,icon:command.accountType==="cash"?"💵":"💳"});else if(command.kind==="category")createdId=finance.addCategory({name:command.name,type:command.categoryType,icon:command.categoryType==="income"?"💰":"🧾",color:command.categoryType==="income"?"#00A884":"#E85D75"});else if(command.kind==="event")createdId=finance.addEvent({name:command.name,date:command.date});else createdId=finance.addForecast({type:"expense",repeat:command.repeat,amount:command.amount,accountId:command.accountId,startDate:command.startDate,comment:command.name,isSubscription:true,subscriptionStatus:"active"});setPendingEntity(null);if(!pending.resume){setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:`Создано: ${commandSummary(command)}.`}]);return}const corrected=mergePendingOperation(pending.resume,{action:"update_pending_operation",intent:pending.resume.intent,extractedFields:{},correctedFields:command.kind==="account"?{accountId:createdId}:command.kind==="category"?{categoryId:createdId}:{},explicitlyMentionedFields:[],confidence:{}});const nextDependency=missingEntityForOperation(corrected);if(nextDependency){setPendingOperation(corrected);setPendingEntity({command:nextDependency,resume:corrected});setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"success",text:`${commandSummary(command)} создано.\n\nТеперь требуется:\n${commandSummary(nextDependency)}\nПодтвердить создание?`}]);return}setPendingOperation(corrected);setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:corrected.status==="awaiting_confirmation"?"success":"error",text:corrected.status==="awaiting_confirmation"?`${commandSummary(command)} создано.\n\n${formatPendingOperationConfirmation(corrected,finance)}\n\nТеперь отдельно подтвердите операцию.`:`${commandSummary(command)} создано. Не хватает: ${formatMissingFields(corrected.missingFields)}.`}])}

  async function toggleRecording(){
    if(isRecording){recorderRef.current?.stop();return}
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"){setMessages(items=>[...items,{id:crypto.randomUUID(),author:"system",status:"error",text:"Голосовая запись недоступна в этом браузере. Используйте диктовку iPhone на клавиатуре."}]);return}
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      const preferred=["audio/mp4","audio/webm;codecs=opus","audio/webm"].find(type=>MediaRecorder.isTypeSupported(type));
      const recorder=new MediaRecorder(stream,preferred?{mimeType:preferred}:undefined);audioChunksRef.current=[];recorderRef.current=recorder;recorderStartedAtRef.current=Date.now();
      recorder.ondataavailable=event=>{if(event.data.size)audioChunksRef.current.push(event.data)};
      recorder.onstop=async()=>{setIsRecording(false);stream.getTracks().forEach(track=>track.stop());const blob=new Blob(audioChunksRef.current,{type:recorder.mimeType||"audio/webm"});if(!blob.size)return;setIsTranscribing(true);try{const form=new FormData();form.append("audio",blob,recorder.mimeType.includes("mp4")?"voice.m4a":"voice.webm");const response=await fetch(finokApiUrl("/api/ai/transcribe"),{method:"POST",body:form});const data=await response.json() as {ok?:boolean;text?:string;error?:string};if(!response.ok||!data.text)throw new Error(data.error);setPendingVoice({durationSeconds:Math.max(1,Math.round((Date.now()-recorderStartedAtRef.current)/1000)),transcript:data.text});setMessage(current=>[current,data.text].filter(Boolean).join(" "))}catch{setMessages(items=>[...items,{id:crypto.randomUUID(),author:"system",status:"error",text:"Не удалось распознать запись. Можно воспользоваться кнопкой микрофона на клавиатуре iPhone.",kind:"system"}])}finally{setIsTranscribing(false)}};
      recorder.start();setIsRecording(true);
    }catch{setMessages(items=>[...items,{id:crypto.randomUUID(),author:"system",status:"error",text:"Разрешите доступ к микрофону в настройках Safari и попробуйте снова."}])}
  }

  function selectReceiptImage(file:File|undefined,source:"photo"|"file"){
    if(!file)return;
    if(!file.type.startsWith("image/")){setMessages(items=>[...items,{id:crypto.randomUUID(),author:"system",status:"error",text:"Можно прикрепить только изображение JPEG, PNG или HEIC."}]);return}
    if(file.size>25*1024*1024){setMessages(items=>[...items,{id:crypto.randomUUID(),author:"system",status:"error",text:"Изображение слишком большое. Выберите файл до 25 МБ."}]);return}
    setSelectedImage({file,previewUrl:URL.createObjectURL(file),source});setAttachmentMenuOpen(false);
  }

  async function handleReceipt(file:File,text:string,previewUrl:string){
    setIsReadingReceipt(true);setMessage("");setPendingVoice(undefined);
    const attachmentId=crypto.randomUUID();
    const userMessage:ChatMessage={id:crypto.randomUUID(),author:"user",text:text||"Чек на распознавание",createdAt:new Date().toISOString(),kind:"image",attachment:{id:attachmentId,name:file.name||"receipt.jpg",mimeType:file.type||"image/jpeg"}};
    try{
      try{await saveChatImagePreview(attachmentId,file);const storedUrl=await loadChatImagePreview(attachmentId);if(storedUrl)setAttachmentUrls(current=>({...current,[attachmentId]:storedUrl}))}catch{/* The receipt still works if local thumbnail storage is unavailable. */}
      setSelectedImage(undefined);
      const tier=finance.state.aiSettings?.plan==="plus"?"premium":"economy";
      const sourceHash=await receiptSourceHash(file);
      const result=await parseReceiptDraft(file,chatContext(),tier,text);setPendingDraftSource("receipt");
      const defaultAccountId=finance.state.chatDefaults?.accountId;
      const defaultAccount=finance.state.accounts.find(account=>account.id===defaultAccountId&&!account.archived);
      const draft={...applyCategorizationRulesToReceiptDraft(result.draft,finance.state.categorizationRules??[],finance.state.accounts,finance.state.categories,defaultAccount?.id),sourceHash};
      const duplicate=Boolean(findReceiptDuplicate(draft,finance.state.transactions));
      setPendingReceipt({draft,accountId:defaultAccount?.id,duplicate});
      const groups=draft.groups.map(group=>`${group.categoryName} — ${formatMoney(group.amount,draft.currency)}`).join("\n");
      setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:draft.isReconciled?"success":"error",text:`Нашёл ${draft.groups.reduce((sum,group)=>sum+group.items.length,0)} позиций и разделил чек на ${draft.groups.length} ${draft.groups.length===1?"операцию":"операции"}.\n${groups}\n${draft.receiptTotal!==undefined?`Итого: ${formatMoney(draft.receiptTotal,draft.currency)}`:"Итог чека не найден"}`}]);
    }catch(error){
      setSelectedImage(undefined);
      setMessages(items=>[...items,userMessage,{id:crypto.randomUUID(),author:"system",status:"error",text:error instanceof Error?error.message:"Не удалось уверенно распознать этот чек. Попробуйте сфотографировать его целиком при хорошем освещении."}]);
    }finally{
      setIsReadingReceipt(false);
      if(photoInputRef.current)photoInputRef.current.value="";
      if(fileInputRef.current)fileInputRef.current.value="";
    }
  }

  function updateReceiptReview(update:(current:PendingReceiptReview)=>PendingReceiptReview){setPendingReceipt(current=>current?update(current):current)}
  function receiptReconciled(draft:ReceiptDraft,groups:ReceiptDraft["groups"]){return draft.receiptTotal!==undefined&&Math.abs(groups.reduce((sum,group)=>sum+group.amount,0)-draft.receiptTotal)<.02}
  function updateReceiptGroup(groupId:string,patch:Partial<ReceiptDraft["groups"][number]>) { updateReceiptReview(current=>{const groups=current.draft.groups.map(group=>group.id===groupId?{...group,...patch}:group);const merged=groups.reduce<ReceiptDraft["groups"]>((result,group)=>{const match=group.categoryId&&result.find(item=>item.categoryId===group.categoryId);if(match){match.amount+=group.amount;match.items.push(...group.items);match.confidence=Math.min(match.confidence,group.confidence);match.categorySource=group.categorySource==="manual"?"manual":match.categorySource??group.categorySource}else result.push(group);return result},[]);return {...current,draft:{...current.draft,groups:merged,isReconciled:receiptReconciled(current.draft,merged)}}}) }
  function removeReceiptGroup(groupId:string){updateReceiptReview(current=>({...current,draft:{...current.draft,groups:current.draft.groups.filter(group=>group.id!==groupId),isReconciled:false,warnings:[...current.draft.warnings,"После удаления группы проверьте итог чека перед созданием."]}}))}
  function moveReceiptItem(groupId:string,itemIndex:number,categoryId:string){updateReceiptReview(current=>{const source=current.draft.groups.find(group=>group.id===groupId);const category=finance.state.categories.find(item=>item.id===categoryId&&!item.archived&&item.type==="expense");const item=source?.items[itemIndex];if(!source||!item||!category)return current;const groups=current.draft.groups.flatMap(group=>group.id===groupId?group.items.length===1?[]:[{...group,amount:group.amount-item.paidAmount,items:group.items.filter((_,index)=>index!==itemIndex)}]:[group]);const existing=groups.find(group=>group.categoryId===categoryId);if(existing){existing.amount+=item.paidAmount;existing.items.push(item);existing.categorySource="manual"}else groups.push({id:`manual:${crypto.randomUUID()}`,categoryId,categoryName:category.name,categorySource:"manual",amount:item.paidAmount,items:[item],confidence:item.confidence});return {...current,draft:{...current.draft,groups,isReconciled:receiptReconciled(current.draft,groups)}}})}
  function receiptOperations(review:PendingReceiptReview){return review.draft.groups.map((group,index)=>({...mergePendingOperation(null,{action:"start_new_operation",intent:"expense",extractedFields:{amount:group.amount,currency:review.draft.currency,operationDate:review.draft.operationDate,categoryName:group.categoryName,comment:[review.draft.merchant,...group.items.map(item=>item.name)].filter(Boolean).join(": ")},correctedFields:{accountId:review.accountId,categoryId:group.categoryId,receiptFingerprint:review.draft.fingerprint,receiptFingerprintV2:review.draft.semanticFingerprint,receiptSourceHash:review.draft.sourceHash,receiptGroupId:`${review.draft.fingerprint}:${index}`},explicitlyMentionedFields:["amount","currency","operationDate","categoryName"],confidence:{amount:1,currency:1,operationDate:1,categoryName:group.confidence}}),categorySource:group.categorySource}))}

  function updateActiveScenario(input:Partial<ScenarioInput>){
    if(!activeScenario)return;
    try{setActiveScenario(recalculateFinancialScenario(activeScenario,{input,now:new Date().toISOString()}))}catch{setMessages(items=>[...items,{id:crypto.randomUUID(),author:"system",status:"error",text:"Не удалось пересчитать изменённые параметры. Предыдущий результат сохранён, реальные данные не изменялись. Проверьте сумму, срок, ставку и валюту."}])}
  }

  function recalculateActiveScenario(){
    if(!activeScenario)return;
    try{const now=new Date().toISOString(),baseline=buildScenarioBaseline(finance.state,finance.balances,{capturedAt:now,asOfDate:now.slice(0,10),horizonMonths:activeScenario.input.horizonMonths??activeScenario.baselineSnapshot.horizonMonths});setActiveScenario(recalculateFinancialScenario(activeScenario,{baseline,now}))}catch{setMessages(items=>[...items,{id:crypto.randomUUID(),author:"system",status:"error",text:"Не удалось пересчитать сценарий по актуальным данным. Предыдущий snapshot и результат сохранены; реальные данные не изменялись. Проверьте остатки и курсы валют."}])}
  }

  const activeScenarioPrincipal=activeScenario?.type==="new_loan"?Math.max(0,(activeScenario.input.amount??0)-Math.max(0,activeScenario.input.upfrontPayment??0)):0;
  const canCreateScenarioLoan=Boolean(activeScenario&&activeScenario.result&&activeScenarioPrincipal>0&&(activeScenario.status==="calculated"||activeScenario.status==="saved")&&onCreateLoanFromScenario);
  const respondFromBubble=(text:string)=>{if(!pendingOperation)return;const userMessage:ChatMessage={id:crypto.randomUUID(),author:"user",text,createdAt:new Date().toISOString()};handleParsedOperation(parseChatOperationMessage(text,pendingOperation,chatContext()),userMessage,"local")};

  const applyRuleToPendingOperation=(operation:PendingOperation):PendingOperation=>{if(operation.categorySource==="manual"||operation.categorySource==="receipt")return operation;const fields=operation.fields;const rule=finance.suggestCategorizationRule({title:fields.comment,comment:fields.comment,amount:fields.amount??fields.totalAmount??0,accountId:fields.accountId??"",type:operation.operationType==="income"?"income":operation.operationType==="transfer"?"transfer":"expense",parts:undefined,categoryId:fields.categoryId});return rule?{...operation,fields:{...fields,categoryId:rule.categoryId},categorySource:"rule"}:operation};
  if(rulesOpen)return <AssistantRules rules={finance.state.categorizationRules??[]} categories={finance.state.categories} accounts={finance.state.accounts} transactions={finance.state.transactions} initialDraft={initialRuleDraft} onSave={finance.upsertCategorizationRule} onDelete={finance.deleteCategorizationRule} onApplyHistory={finance.applyCategorizationRuleToHistory} onBack={()=>{setRulesOpen(false);onRuleDraftConsumed?.()}}/>;
  return (
    <section className="panel chat-panel">
      <div className="chat-toolbar"><span>{messages.length ? `Сообщений: ${messages.length}` : "Готов помочь"}</span><div className="chat-toolbar-actions"><button type="button" className="icon-button" aria-label="Правила помощника" onClick={()=>{const node=messagesRef.current;chatScrollBeforeRules.current=node?{top:node.scrollTop,atBottom:node.scrollHeight-node.scrollTop-node.clientHeight<48}:null;setRulesOpen(true)}}><ListChecks size={20}/></button><details className="chat-overflow"><summary aria-label="Действия чата"><MoreHorizontal size={20}/></summary><button type="button" disabled={!messages.length} onClick={()=>{if(!window.confirm("Удалить всю историю чата на всех синхронизированных устройствах?"))return;messages.forEach(item=>{if(item.attachment)void removeChatImagePreview(item.attachment.id)});setAttachmentUrls(current=>{Object.values(current).forEach(url=>{if(url)URL.revokeObjectURL(url)});return {}});finance.clearChatMessages();setPendingOperation(null);setPendingBatch([]);setPendingReceipt(undefined)}}><Trash2 size={16}/>Очистить чат</button></details></div></div>
      <div className="chat-safety-note">Кэш распознаёт операции и сценарии. Расчёт «что будет, если» не меняет реальные данные.</div>
      <div className="chat-messages" ref={messagesRef} role="log" aria-live="polite" aria-relevant="additions text">
        {!messages.length&&<div className="chat-empty-state"><span>История пока пуста. Опишите операцию текстом, голосом или добавьте чек.</span></div>}
        <ChatTimeline messages={messages} pendingOperation={Boolean(pendingOperation)} attachmentUrls={attachmentUrls} onDelete={id=>{const attachment=messages.find(item=>item.id===id)?.attachment;if(attachment){void removeChatImagePreview(attachment.id);setAttachmentUrls(current=>{const next={...current};const url=next[attachment.id];delete next[attachment.id];if(url)URL.revokeObjectURL(url);return next})}finance.deleteChatMessage(id)}} onConfirm={()=>respondFromBubble("подтверждаю")} onCancel={()=>respondFromBubble("отмена")}/>
        {activeScenario&&<div className="chat-scenario-message"><span>Сценарий</span><FinancialScenarioCard scenario={activeScenario} onSave={()=>{const saved=finance.saveFinancialScenario(activeScenario);setActiveScenario(saved)}} onUpdate={updateActiveScenario} onRecalculate={recalculateActiveScenario} onCreateProduct={canCreateScenarioLoan?()=>onCreateLoanFromScenario?.(activeScenario):undefined}/></div>}
      </div>
      {pendingOperation&&pendingOperation.status==="collecting_fields"&&<div className="chat-draft-action"><span>Можно продолжить здесь или вернуться к операции позже.</span><button type="button" className="small-button" onClick={()=>{finance.saveOperationDraft(draftFromPendingOperation(pendingOperation,pendingDraftSource,pendingOperation.fields.comment));setPendingOperation(null);setMessages(items=>[...items,{id:crypto.randomUUID(),author:"system",status:"success",text:"Черновик сохранён в разделе «Операции → Черновик» и не влияет на баланс."}])}}>Сохранить как черновик</button></div>}
      {pendingReceipt&&<section className="chat-receipt-review" aria-label="Черновик чека"><div className="panel-title"><div><h2>{pendingReceipt.draft.merchant??"Чек"}</h2><small>Проверьте группы до создания операций</small></div><button type="button" className="small-button" onClick={()=>setPendingReceipt(undefined)}>Отмена</button></div><div className="receipt-review-fields"><label>Дата<input type="date" value={pendingReceipt.draft.operationDate} onChange={event=>updateReceiptReview(current=>({...current,draft:{...current.draft,operationDate:event.target.value}}))}/></label><label>Валюта<select value={pendingReceipt.draft.currency} onChange={event=>updateReceiptReview(current=>({...current,accountId:undefined,draft:{...current.draft,currency:event.target.value}}))}>{SUPPORTED_CURRENCIES.map(currency=><option value={currency} key={currency}>{currency}</option>)}</select></label><label>Счёт<select value={pendingReceipt.accountId??""} onChange={event=>updateReceiptReview(current=>({...current,accountId:event.target.value||undefined}))}><option value="">Выберите счёт</option>{finance.state.accounts.filter(account=>!account.archived&&account.currency===pendingReceipt.draft.currency).map(account=><option key={account.id} value={account.id}>{account.icon} {account.name}</option>)}</select></label></div>{pendingReceipt.draft.groups.map(group=><div className="receipt-review-group" key={group.id}><div className="receipt-review-group-fields"><label>Категория<select value={group.categoryId??""} onChange={event=>{const category=finance.state.categories.find(item=>item.id===event.target.value);updateReceiptGroup(group.id,{categoryId:category?.id,categoryName:category?.name??"Категория не определена",categorySource:category?"manual":undefined})}}><option value="">Не определена</option>{finance.state.categories.filter(category=>!category.archived&&category.type==="expense").map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select>{group.categorySource==="rule"&&<small>По правилу</small>}</label><label>Сумма<input inputMode="decimal" type="number" min="0" step="0.01" value={group.amount} onChange={event=>updateReceiptGroup(group.id,{amount:Math.max(0,Number(event.target.value)||0)})}/></label><button type="button" className="delete" onClick={()=>removeReceiptGroup(group.id)} aria-label="Удалить группу"><Trash2 size={17}/></button></div><ul>{group.items.map((item,index)=><li key={`${item.name}-${index}`}><span>{item.name}</span><b>{formatMoney(item.paidAmount,pendingReceipt.draft.currency)}</b><select aria-label={`Категория позиции ${item.name}`} value={group.categoryId??""} onChange={event=>moveReceiptItem(group.id,index,event.target.value)}><option value="">Разделить по категории</option>{finance.state.categories.filter(category=>!category.archived&&category.type==="expense").map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></li>)}</ul></div>)}{pendingReceipt.draft.receiptTotal!==undefined&&<div className={`receipt-review-total ${pendingReceipt.draft.isReconciled?"":"error"}`}><span>Итого чека</span><strong>{formatMoney(pendingReceipt.draft.receiptTotal,pendingReceipt.draft.currency)}</strong></div>}{pendingReceipt.draft.warnings.map(warning=><p className="receipt-review-warning" key={warning}>{warning}</p>)}{pendingReceipt.duplicate&&!pendingReceipt.duplicateConfirmed&&<p className="receipt-review-warning">Похоже, этот чек уже был добавлен. Подтвердите повторное добавление, только если это действительно другая покупка.</p>}<div className="form-actions"><button type="button" className="small-button" onClick={()=>setPendingReceipt(undefined)}>Отмена</button><button type="button" className="primary-button" disabled={!pendingReceipt.draft.isReconciled||!pendingReceipt.accountId||pendingReceipt.draft.groups.some(group=>!group.categoryId)} onClick={()=>{if(pendingReceipt.duplicate&&!pendingReceipt.duplicateConfirmed){updateReceiptReview(current=>({...current,duplicateConfirmed:true}));return}const results=receiptOperations(pendingReceipt).map(operation=>commitPendingOperation(operation,{addTransaction:finance.addTransaction,addInvestmentAsset:finance.addInvestmentAsset,sellInvestmentAsset:finance.sellInvestmentAsset}));const successful=results.filter(result=>result.ok).length;setMessages(items=>[...items,{id:crypto.randomUUID(),author:"system",status:successful===results.length?"success":"error",text:`Сохранено операций из чека: ${successful} из ${results.length}.`}]);if(successful===results.length)setPendingReceipt(undefined)}}>{pendingReceipt.duplicate&&!pendingReceipt.duplicateConfirmed?"Добавить ещё раз":"Добавить все"}</button></div></section>}
      {pendingBatch.length>0&&<div className="chat-batch"><div className="panel-title"><div><h2>Распознанные операции</h2><small>Нажмите на поле, чтобы исправить его до сохранения</small></div><span>{pendingBatch.length}</span></div>{pendingBatch.map((item,index)=>{const fields=item.operation.fields;const account=finance.state.accounts.find(value=>value.id===fields.accountId);const category=finance.state.categories.find(value=>value.id===fields.categoryId);const confidenceValues=Object.values(item.confidence);const confidence=confidenceValues.length?Math.round(confidenceValues.reduce((sum,value)=>sum+value,0)/confidenceValues.length*100):50;return <div className="chat-operation-preview" key={item.operation.id}><div><strong>{index+1}. {chatOperationLabel(item.operation)}</strong><small>Уверенность {confidence}%</small></div><button onClick={()=>editBatchField(index,"amount",fields.amount??fields.totalAmount,pendingBatch,setPendingBatch)}>Сумма: {fields.amount??fields.totalAmount??"?"}</button><button onClick={()=>editBatchField(index,"operationDate",fields.operationDate,pendingBatch,setPendingBatch)}>Дата: {fields.operationDate??"?"}</button><button onClick={()=>editBatchChoice(index,"accountId",finance.state.accounts,pendingBatch,setPendingBatch)}>Счёт: {account?.name??"?"}</button><button onClick={()=>editBatchChoice(index,"categoryId",finance.state.categories.filter(value=>!value.archived),pendingBatch,setPendingBatch,(source,id)=>finance.learnCategoryMapping(source,id,"chat"))}>Категория: {category?.name??"?"}</button><small>{item.operation.missingFields.length?`Не хватает: ${formatMissingFields(item.operation.missingFields)}`:"Готово к сохранению"}</small></div>})}<div className="form-actions"><button className="small-button" onClick={()=>setPendingBatch([])}>Отмена</button><button className="primary-button" onClick={()=>{const results=pendingBatch.map(item=>commitPendingOperation(item.operation,{addTransaction:finance.addTransaction,addInvestmentAsset:finance.addInvestmentAsset,sellInvestmentAsset:finance.sellInvestmentAsset}));const successful=results.filter(item=>item.ok).length;setMessages(items=>[...items,{id:crypto.randomUUID(),author:"system",status:successful===results.length?"success":"error",text:`Сохранено операций: ${successful} из ${results.length}.`}]);setPendingBatch([])}}>Создать фактические операции</button></div></div>}
      {selectedImage&&<div className="chat-attachment-composer"><img src={selectedImage.previewUrl} alt="Предпросмотр вложения"/><span>{selectedImage.file.name||"Фото"}</span><button type="button" aria-label="Удалить вложение" onClick={()=>setSelectedImage(undefined)}><X size={17}/></button></div>}
      <form className="chat-input" onSubmit={submit}>
        <input ref={messageInputRef}
          value={message}
          onChange={e => setMessage(e.target.value)}
          placeholder={isRecording?"Идёт запись…":isTranscribing?"Распознаю голос…":"Опишите операцию…"}
          disabled={isRecording||isTranscribing||isUnderstanding||isReadingReceipt}
        />
        <input ref={photoInputRef} className="visually-hidden" type="file" accept="image/*" onChange={event=>selectReceiptImage(event.target.files?.[0],"photo")}/>
        <input ref={fileInputRef} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/heic,image/heif" onChange={event=>selectReceiptImage(event.target.files?.[0],"file")}/>
        <div className="chat-attachment-menu"><button className="receipt-button" type="button" onClick={()=>setAttachmentMenuOpen(open=>!open)} disabled={isRecording||isTranscribing||isUnderstanding||isReadingReceipt} aria-label="Прикрепить фото или файл">{isReadingReceipt?<LoaderCircle className="spin" size={19}/>:<Paperclip size={19}/>}</button>{attachmentMenuOpen&&<div role="menu"><button type="button" role="menuitem" onClick={()=>photoInputRef.current?.click()}>Фото</button><button type="button" role="menuitem" onClick={()=>fileInputRef.current?.click()}>Файл</button></div>}</div>
        <button className={`voice-button ${isRecording?"recording":""}`} type="button" onClick={toggleRecording} disabled={isTranscribing||isUnderstanding} aria-label={isRecording?"Остановить запись":"Записать голос"}>
          {isTranscribing?<LoaderCircle className="spin" size={19}/>:isRecording?<Square size={17}/>:<Mic size={19}/>}
        </button>
        <button className="primary" type="submit" disabled={(!message.trim()&&!selectedImage)||isRecording||isTranscribing||isUnderstanding||isReadingReceipt} aria-label="Отправить">
          {isUnderstanding?<LoaderCircle className="spin" size={18}/>:<SendHorizontal size={18} />}
        </button>
      </form>
    </section>
  );
}

function missingEntityForOperation(operation:PendingOperation):ChatEntityCommand|null{const fields=operation.fields;if(!fields.accountId&&fields.accountName)return{kind:"account",name:fields.accountName,currency:fields.currency??fields.paymentCurrency??"RUB",accountType:/налич/i.test(fields.accountName)?"cash":"debit_card"};if(!fields.categoryId&&fields.categoryName&&(operation.operationType==="income"||operation.operationType==="expense"))return{kind:"category",name:fields.categoryName,categoryType:operation.operationType};return null}
function resolveRefundExpense(parsed:ReturnType<typeof parseChatOperationMessage>,transactions:Transaction[]){const amount=parsed.extractedFields.amount;const expense=transactions.filter(item=>item.type==="expense"&&item.recordStatus!=="cancelled"&&item.recordStatus!=="refunded").find(item=>!amount||Math.abs(item.amount-amount)<0.01);return expense?{...parsed,correctedFields:{...parsed.correctedFields,linkedExpenseId:expense.id,accountId:expense.accountId,categoryId:expense.categoryId}}:parsed}

function resolveAiNames(result:ReturnType<typeof parseChatOperationMessage>,context:{accounts:Account[];categories:Category[];categoryLearning?:CategoryLearningRule[];currentDate:Date;defaultAccountId?:string;defaultCurrency?:string}){const normalized=(value?:string)=>value?.trim().toLocaleLowerCase("ru-RU");const fallbackAccount=context.accounts.find(item=>item.id===context.defaultAccountId&&!item.archived);const fields={...result.extractedFields,operationDate:result.extractedFields.operationDate??`${context.currentDate.getFullYear()}-${String(context.currentDate.getMonth()+1).padStart(2,"0")}-${String(context.currentDate.getDate()).padStart(2,"0")}`,currency:result.extractedFields.currency??context.defaultCurrency,accountName:result.extractedFields.accountName??fallbackAccount?.name};const account=context.accounts.find(item=>normalized(item.name)===normalized(fields.accountName));const destination=context.accounts.find(item=>normalized(item.name)===normalized(fields.destinationAccountName));const categoryType=["income","refund","dividend","coupon"].includes(String(result.intent))?"income":"expense";const categoryResult=fields.categoryName?new CategoryMatcher(context.categories,{learning:context.categoryLearning}).match({name:String(fields.categoryName),type:categoryType}):undefined;const category=categoryResult?.matchConfidence&&categoryResult.matchConfidence>=.68?categoryResult.match:undefined;return{...result,extractedFields:fields,confidence:{...result.confidence,...(categoryResult?{categoryName:categoryResult.matchConfidence}:{})},correctedFields:{...result.correctedFields,...(account?{accountId:account.id}:{}),...(destination?{destinationAccountId:destination.id}:{}),...(category?{categoryId:category.id}:{})}}}
function chatOperationLabel(operation:PendingOperation){return operation.operationType==="income"?"Доход":operation.operationType==="expense"?"Расход":operation.operationType==="transfer"?"Перевод":operation.operationType==="investment_buy"?"Покупка актива":operation.operationType==="investment_sell"?"Продажа актива":"Финансовая операция"}
type ChatBatchItem={operation:PendingOperation;confidence:Record<string,number>};
function editBatchField(index:number,field:keyof PendingOperationFields,current:unknown,batch:ChatBatchItem[],setter:(items:ChatBatchItem[])=>void){const value=prompt(`Новое значение поля ${String(field)}`,String(current??""));if(value===null)return;const numeric=["amount","totalAmount","quantity","feeAmount"].includes(String(field));const corrected=numeric?Number(value.replace(",",".")):value;const operation=mergePendingOperation(batch[index].operation,{action:"update_pending_operation",intent:batch[index].operation.intent,extractedFields:{},correctedFields:{[field]:corrected},explicitlyMentionedFields:[String(field)],confidence:{[field]:1}});setter(batch.map((item,itemIndex)=>itemIndex===index?{operation,confidence:{...item.confidence,[field]:1}}:item))}
function editBatchChoice(index:number,field:"accountId"|"categoryId",items:Array<{id:string;name:string}>,batch:ChatBatchItem[],setter:(items:ChatBatchItem[])=>void,onCategoryChoice?:(source:string,id:string)=>void){const list=items.map((item,itemIndex)=>`${itemIndex+1}. ${item.name}`).join("\n");const selected=Number(prompt(`Выберите значение:\n${list}`,"1"));const item=items[selected-1];if(!item)return;const current=batch[index].operation;const operation=mergePendingOperation(current,{action:"update_pending_operation",intent:current.intent,extractedFields:{},correctedFields:{[field]:item.id},explicitlyMentionedFields:[field],confidence:{[field]:1}});if(field==="categoryId"&&current.fields.categoryName)onCategoryChoice?.(current.fields.categoryName,item.id);setter(batch.map((value,itemIndex)=>itemIndex===index?{operation,confidence:{...value.confidence,[field]:1}}:value))}

function parseChatDraft(text: string, accounts: Account[], categories: Category[]): ChatDraft {
  const normalized = normalizeText(text);

  if (isCurrencyBuyText(normalized)) return parseCurrencyBuyDraft(text, accounts);
  if (isInvestmentBuyText(normalized)) return parseInvestmentBuyDraft(text, accounts);

  const amount = parseChatAmount(normalized);
  const type = parseChatTransactionType(normalized);
  const account = findChatAccountStrict(normalized, accounts);
  const category = type === "transfer" ? undefined : findChatCategory(normalized, categories, type);

  return {
    kind: "transaction",
    type,
    amount,
    accountId: account?.id,
    categoryId: category?.id,
    date: parseChatDateOptional(normalized),
    comment: text
  };
}

function formatPendingOperationSummary(operation: PendingOperation, finance: ReturnType<typeof useFinance>) {
  const fields = operation.fields;
  const account = finance.state.accounts.find(item => item.id === fields.accountId);
  const category = finance.state.categories.find(item => item.id === fields.categoryId);
  const title = operation.operationType === "investment_buy"
    ? `Покупка ${fields.assetSymbol ?? fields.assetName ?? "актива"}`
    : operation.operationType === "income"
      ? "Доход"
      : operation.operationType === "transfer"
        ? "Перевод"
        : "Расход";

  return [
    `Понял как: ${title}`,
    fields.totalAmount !== undefined ? `Сумма: ${formatMoney(fields.totalAmount, fields.paymentCurrency ?? fields.currency ?? "RUB")}` : undefined,
    fields.amount !== undefined ? `Сумма: ${formatMoney(fields.amount, fields.currency ?? "RUB")}` : undefined,
    account ? `Счёт: ${account.name}` : undefined,
    formatPendingPaymentParts(operation, finance),
    category ? `Категория: ${category.name}${operation.categorySource==="rule"?"\nПо правилу":""}` : undefined,
    fields.operationDate ? `Дата: ${formatDate(fields.operationDate)}` : undefined
  ].filter(Boolean).join("\n");
}

function formatPendingOperationConfirmation(operation: PendingOperation, finance: ReturnType<typeof useFinance>) {
  const fields = operation.fields;
  const account = finance.state.accounts.find(item => item.id === fields.accountId);
  const category = finance.state.categories.find(item => item.id === fields.categoryId);

  if (operation.operationType === "investment_buy") {
    return [
      `Покупка ${fields.assetSymbol ?? fields.assetName}`,
      `Сумма: ${formatMoney(fields.totalAmount ?? 0, fields.paymentCurrency ?? fields.currency ?? "RUB")}`,
      `Счёт списания: ${account?.name ?? "не указан"}`,
      `Дата: ${fields.operationDate ? formatDate(fields.operationDate) : "не указана"}`,
      `Комиссия: ${formatMoney(fields.feeAmount ?? 0, fields.feeCurrency ?? fields.paymentCurrency ?? fields.currency ?? "RUB")}`,
      fields.quantity !== undefined ? `Количество: ${formatQuantity(fields.quantity)}` : undefined
    ].filter(Boolean).join("\n");
  }

  return [
    operation.operationType === "income" ? "Доход" : operation.operationType === "transfer" ? "Перевод" : "Расход",
    `Сумма: ${formatMoney(fields.amount ?? 0, fields.currency ?? "RUB")}`,
    `Счёт: ${account?.name ?? "не указан"}`,
    formatPendingPaymentParts(operation, finance),
    category ? `Категория: ${category.name}${operation.categorySource==="rule"?"\nПо правилу":""}` : undefined,
    `Дата: ${fields.operationDate ? formatDate(fields.operationDate) : "не указана"}`,
    fields.comment ? `Комментарий: ${fields.comment}` : undefined
  ].filter(Boolean).join("\n");
}

function formatPendingPaymentParts(operation: PendingOperation, finance: ReturnType<typeof useFinance>) {
  if (operation.operationType !== "expense" || (operation.fields.paymentParts?.length ?? 0) < 2) return undefined;
  return `Оплачено:\n${operation.fields.paymentParts!.map(part => {
    const account = finance.state.accounts.find(item => item.id === part.accountId);
    return `${account?.name ?? part.accountName}: ${formatMoney(part.amount, part.currency ?? operation.fields.currency ?? "RUB")}`;
  }).join("\n")}`;
}

function formatMissingFields(fields: string[]) {
  return fields.map(field => MISSING_FIELD_LABELS[field] ?? field).join(", ");
}

function mergeChatDraft(draft: ChatDraft, text: string, accounts: Account[], categories: Category[]): ChatDraft {
  const normalized = normalizeText(text);
  const account = findChatAccountStrict(normalized, accounts);
  const amount = parseChatAmount(normalized);
  const date = parseChatDateOptional(normalized);

  if (draft.kind === "investment_buy") {
    return {
      ...draft,
      accountId: draft.accountId ?? account?.id,
      amount: draft.amount ?? amount,
      commission: draft.commission ?? parseChatCommission(normalized),
      date: draft.date ?? date
    };
  }

  if (draft.kind === "currency_buy") {
    const currencyDraft = parseCurrencyBuyDraft(text, accounts);
    const parsedCurrencyDraft = currencyDraft.kind === "currency_buy" ? currencyDraft : undefined;
    return {
      ...draft,
      fromAccountId: draft.fromAccountId ?? account?.id ?? parsedCurrencyDraft?.fromAccountId,
      toAccountId: draft.toAccountId ?? parsedCurrencyDraft?.toAccountId,
      fromAmount: draft.fromAmount ?? parsedCurrencyDraft?.fromAmount,
      toAmount: draft.toAmount ?? parsedCurrencyDraft?.toAmount,
      rate: draft.rate ?? parsedCurrencyDraft?.rate,
      date: draft.date ?? date
    };
  }

  const category = findChatCategory(normalized, categories, draft.type === "transfer" ? "expense" : draft.type);
  return {
    ...draft,
    amount: draft.amount ?? amount,
    accountId: draft.accountId ?? account?.id,
    categoryId: draft.categoryId ?? category?.id,
    date: draft.date ?? date
  };
}

function completeChatDraft(draft: ChatDraft, finance: ReturnType<typeof useFinance>): { ok: true; message: string; apply: () => void } | { ok: false; message: string } {
  const missing = missingDraftFields(draft);
  if (missing.length) return { ok: false, message: `${summarizeDraft(draft, finance)}\nНе хватает: ${missing.join(", ")}. Напишите недостающие данные одним сообщением.` };

  if (draft.kind === "investment_buy") {
    const account = finance.state.accounts.find(item => item.id === draft.accountId)!;
    return {
      ok: true,
      message: `Добавил покупку актива: ${draft.name}, ${formatMoney(draft.amount!, account.currency)}, комиссия ${formatMoney(draft.commission ?? 0, account.currency)}.`,
      apply: () => finance.addInvestmentAsset({
        assetType: draft.assetType!,
        name: draft.name!,
        purchaseAmount: draft.amount!,
        purchaseCommission: draft.commission ?? 0,
        purchaseAccountId: draft.accountId!,
        quantity: draft.quantity,
        currency: account.currency,
        purchaseDate: draft.date!,
        comment: draft.comment
      })
    };
  }

  if (draft.kind === "currency_buy") {
    const fromAccount = finance.state.accounts.find(item => item.id === draft.fromAccountId)!;
    const toAccount = finance.state.accounts.find(item => item.id === draft.toAccountId)!;
    const rate = draft.rate ?? draft.fromAmount! / draft.toAmount!;
    const baseAmount = fromAccount.currency === "RUB" ? draft.fromAmount! : draft.fromAmount! * rate;

    return {
      ok: true,
      message: `Добавил покупку валюты: списано ${formatMoney(draft.fromAmount!, fromAccount.currency)}, получено ${formatMoney(draft.toAmount!, toAccount.currency)}, курс 1 ${toAccount.currency} = ${formatTransferRate(rate)} ${fromAccount.currency}.`,
      apply: () => finance.addTransaction({
        type: "transfer",
        amount: baseAmount,
        baseAmount,
        accountId: fromAccount.id,
        destinationAccountId: toAccount.id,
        title: "Покупка валюты",
        date: draft.date!,
        comment: draft.comment,
        transferExchangeRate: rate,
        parts: [
          {
            id: crypto.randomUUID(),
            accountId: fromAccount.id,
            currency: fromAccount.currency,
            amount: draft.fromAmount!,
            exchangeRate: fromAccount.currency === "RUB" ? 1 : rate,
            baseAmount,
            direction: "out"
          },
          {
            id: crypto.randomUUID(),
            accountId: toAccount.id,
            currency: toAccount.currency,
            amount: draft.toAmount!,
            exchangeRate: toAccount.currency === "RUB" ? 1 : rate,
            baseAmount,
            direction: "in"
          }
        ]
      })
    };
  }

  const account = finance.state.accounts.find(item => item.id === draft.accountId)!;
  const baseAmount = account.currency === "RUB" ? draft.amount! : draft.amount!;
  const category = finance.state.categories.find(item => item.id === draft.categoryId);

  return {
    ok: true,
    message: `Добавил ${draft.type === "income" ? "доход" : draft.type === "expense" ? "расход" : "перевод"} ${formatMoney(draft.amount!, account.currency)}${category ? `: ${category.name}` : ""}.`,
    apply: () => finance.addTransaction({
      type: draft.type,
      amount: baseAmount,
      baseAmount,
      accountId: account.id,
      categoryId: draft.categoryId,
      date: draft.date!,
      comment: draft.comment,
      parts: [{
        id: crypto.randomUUID(),
        accountId: account.id,
        currency: account.currency,
        amount: draft.amount!,
        exchangeRate: 1,
        baseAmount,
        direction: draft.type === "income" ? "in" : "out"
      }]
    })
  };
}

function missingDraftFields(draft: ChatDraft) {
  const missing: string[] = [];
  if (draft.kind === "investment_buy") {
    if (!draft.assetType) missing.push("тип актива");
    if (!draft.name) missing.push("название актива");
    if (!draft.amount) missing.push("стоимость покупки");
    if (!draft.accountId) missing.push("счёт списания");
    if (!draft.date) missing.push("дата покупки");
  } else if (draft.kind === "currency_buy") {
    if (!draft.fromAmount) missing.push("сумма списания");
    if (!draft.toAmount) missing.push("сумма получения");
    if (!draft.fromAccountId) missing.push("счёт списания");
    if (!draft.toAccountId) missing.push("счёт зачисления");
    if (!draft.date) missing.push("дата операции");
  } else {
    if (!draft.amount) missing.push("сумма");
    if (!draft.accountId) missing.push("счёт");
    if (draft.type !== "transfer" && !draft.categoryId) missing.push("категория");
    if (!draft.date) missing.push("дата");
  }
  return missing;
}

function summarizeDraft(draft: ChatDraft, finance: ReturnType<typeof useFinance>) {
  if (draft.kind === "investment_buy") {
    const account = finance.state.accounts.find(item => item.id === draft.accountId);
    return `Понял как покупку актива:\nАктив: ${draft.name ?? "не указан"}\nСумма: ${draft.amount ? formatMoney(draft.amount) : "не указана"}\nКомиссия: ${formatMoney(draft.commission ?? 0)}\nСчёт: ${account?.name ?? "не указан"}\nДата: ${draft.date ? formatDate(draft.date) : "не указана"}`;
  }
  if (draft.kind === "currency_buy") {
    const from = finance.state.accounts.find(item => item.id === draft.fromAccountId);
    const to = finance.state.accounts.find(item => item.id === draft.toAccountId);
    return `Понял как покупку валюты:\nСписать: ${draft.fromAmount ?? "?"} ${draft.fromCurrency ?? ""}\nПолучить: ${draft.toAmount ?? "?"} ${draft.toCurrency ?? ""}\nСчёт списания: ${from?.name ?? "не указан"}\nСчёт зачисления: ${to?.name ?? "не указан"}`;
  }
  const account = finance.state.accounts.find(item => item.id === draft.accountId);
  const category = finance.state.categories.find(item => item.id === draft.categoryId);
  return `Понял как операцию:\nТип: ${draft.type}\nСумма: ${draft.amount ?? "не указана"}\nСчёт: ${account?.name ?? "не указан"}\nКатегория: ${category?.name ?? "не указана"}`;
}

function isInvestmentBuyText(text: string) {
  return /(купил|купила|покупка).*(акци|облигац|крипт|биткоин|bitcoin|btc|эфир|eth|золото|серебро|металл)/.test(text);
}

function isCurrencyBuyText(text: string) {
  return !isInvestmentBuyText(text) && /(купил|купила|покупка|обмен).*(\$|usd|доллар|€|eur|евро|юан|cny|тенге|kzt)/.test(text) && /\sза\s/.test(text);
}

function parseInvestmentBuyDraft(text: string, accounts: Account[]): ChatDraft {
  const normalized = normalizeText(text);
  const assetType = parseInvestmentAssetType(normalized);
  const account = findChatAccountStrict(normalized, accounts);

  return {
    kind: "investment_buy",
    assetType,
    name: parseInvestmentName(normalized, assetType),
    amount: parseChatAmount(normalized),
    commission: parseChatCommission(normalized) ?? 0,
    accountId: account?.id,
    quantity: parseChatQuantity(normalized),
    date: parseChatDateOptional(normalized),
    comment: text
  };
}

function parseCurrencyBuyDraft(text: string, accounts: Account[]): ChatDraft {
  const normalized = normalizeText(text);
  const bought = normalized.match(/(?:купил|купила|покупка|обменял|обменяла)?\s*((?:\d+(?:[,.]\d+)?)|[а-я]+)\s*(\$|usd|доллар(?:ов|а)?|€|eur|евро|cny|юан(?:ей|я)?|kzt|тенге)/);
  const paid = normalized.match(/\sза\s+((?:\d+(?:[,.]\d+)?)|[а-я]+)\s*(руб(?:ля|лей|ль|\.?)?|₽|р|rub|\$|usd|доллар(?:ов|а)?|€|eur|евро)?/);
  const toAmount = bought ? parseNumberLike(bought[1]) : undefined;
  const toCurrency = bought ? normalizeCurrency(bought[2]) : undefined;
  const fromAmount = paid ? parseNumberLike(paid[1]) : undefined;
  const fromCurrency = normalizeCurrency(paid?.[2] ?? "RUB");
  const fromAccount = findChatAccountStrict(normalized, accounts);
  const toAccount = toCurrency ? findAccountByCurrency(accounts, toCurrency, fromAccount?.id) : undefined;

  return {
    kind: "currency_buy",
    fromAmount,
    fromCurrency,
    toAmount,
    toCurrency,
    rate: fromAmount && toAmount ? fromAmount / toAmount : undefined,
    fromAccountId: fromAccount?.id,
    toAccountId: toAccount?.id,
    date: parseChatDateOptional(normalized),
    comment: text
  };
}

function parseInvestmentAssetType(text: string): PortfolioAssetType | undefined {
  if (/акци/.test(text)) return "stock";
  if (/облигац/.test(text)) return "bond";
  if (/(крипт|биткоин|bitcoin|btc|эфир|eth)/.test(text)) return "crypto";
  if (/(валют|доллар|евро|usd|eur)/.test(text)) return "currency";
  if (/(золото|серебро|металл)/.test(text)) return "metal";
  return undefined;
}

function parseInvestmentName(text: string, assetType?: PortfolioAssetType) {
  const words = assetType === "stock"
    ? "(?:акции|акцию)"
    : assetType === "bond"
      ? "(?:облигации|облигацию)"
      : assetType === "crypto"
        ? "(?:криптовалюту|крипту|монету)"
        : assetType === "metal"
          ? "(?:металл|золото|серебро)"
          : "(?:актив)";
  const match = text.match(new RegExp(`${words}\\s+([a-zа-я0-9-]+)`, "i"));
  if (assetType === "metal" && /(золото|серебро)/.test(text)) return text.includes("серебро") ? "Серебро" : "Золото";
  return match?.[1] ? capitalizeWord(match[1]) : undefined;
}

function parseChatCommission(text: string) {
  const match = text.match(/комисс\w*\s+((?:\d+(?:[,.]\d+)?)|ноль|один|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать|пятнадцать|двадцать|тридцать|пятьдесят|сто)/);
  return match ? parseNumberLike(match[1]) : undefined;
}

function parseChatQuantity(text: string) {
  const match = text.match(/(?:за\s+)?((?:\d+(?:[,.]\d+)?)|ноль|один|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать|пятнадцать|двадцать|тридцать|пятьдесят|сто)\s*(?:штук|штуки|штука|шт|акци[йюи]?)/);
  return match ? parseNumberLike(match[1]) : undefined;
}

function parseNumberLike(value: string) {
  const words: Record<string, number> = {
    ноль: 0,
    один: 1,
    одна: 1,
    два: 2,
    две: 2,
    три: 3,
    четыре: 4,
    пять: 5,
    шесть: 6,
    семь: 7,
    восемь: 8,
    девять: 9,
    десять: 10,
    одиннадцать: 11,
    двенадцать: 12,
    пятнадцать: 15,
    двадцать: 20,
    тридцать: 30,
    пятьдесят: 50,
    сто: 100
  };
  return words[value] ?? Number(value.replace(",", "."));
}

function normalizeCurrency(value: string) {
  if (/(usd|\$|доллар)/.test(value)) return "USD";
  if (/(eur|€|евро)/.test(value)) return "EUR";
  if (/(cny|юан)/.test(value)) return "CNY";
  if (/(kzt|тенге)/.test(value)) return "KZT";
  return "RUB";
}

function findAccountByCurrency(accounts: Account[], currency: string, excludeId?: string) {
  const matches = accounts.filter(account => account.currency === currency && account.id !== excludeId);
  return matches.length === 1 ? matches[0] : undefined;
}

function findChatAccountStrict(text: string, accounts: Account[]) {
  const byName = accounts.find(account => text.includes(normalizeText(account.name)));
  if (byName) return byName;

  if (/(наличн|кэш|cash)/.test(text)) return accounts.find(account => account.type === "cash");
  if (/(кредитк|кредитной карт)/.test(text)) return accounts.find(account => canonicalAccountType(account.type) === "credit_card");
  if (/(карт|банковск|дебетов)/.test(text)) return accounts.find(account => ["debit_card","bank_account"].includes(canonicalAccountType(account.type)) || account.name.toLowerCase().includes("карт"));
  if (/(вклад|депозит)/.test(text)) return accounts.find(account => account.type === "deposit");
  if (/(накоп|сбереж)/.test(text)) return accounts.find(account => canonicalAccountType(account.type) === "savings_account");

  return undefined;
}

function parseChatDateOptional(text: string) {
  if (text.includes("сегодня") || text.includes("вчера")) return parseChatDate(text);
  if (/\b\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\b/.test(text)) return parseChatDate(text);
  if (/\b\d{1,2}\s+(января|январь|февраля|февраль|марта|март|апреля|апрель|мая|май|июня|июнь|июля|июль|августа|август|сентября|сентябрь|октября|октябрь|ноября|ноябрь|декабря|декабрь)\b/.test(text)) return parseChatDate(text);
  return undefined;
}

function capitalizeWord(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

type ParsedChatTransaction =
  | {
      ok: true;
      message: string;
      transaction: {
        type: TransactionType;
        amount: number;
        accountId: string;
        destinationAccountId?: string;
        categoryId?: string;
        date: string;
        comment?: string;
      };
    }
  | { ok: false; message: string };

function parseChatTransaction(text: string, accounts: Account[], categories: Category[]): ParsedChatTransaction {
  const normalized = normalizeText(text);
  const amount = parseChatAmount(normalized);
  if (!amount || amount <= 0) return { ok: false, message: "Не нашёл сумму. Попробуйте написать, например: 500 руб." };

  const type = parseChatTransactionType(normalized);
  const date = parseChatDate(normalized);
  const account = findChatAccount(normalized, accounts);
  if (!account) return { ok: false, message: "Не понял счёт. Укажите, например: с карты, с наличных или название счёта." };

  if (type === "transfer") {
    const destination = findChatDestinationAccount(normalized, accounts, account.id);
    if (!destination) return { ok: false, message: "Для перевода не понял счёт назначения. Напишите: перевёл 1000 с карты на наличные." };

    return {
      ok: true,
      message: `Добавил перевод ${formatMoney(amount, account.currency)}: ${account.name} → ${destination.name}, ${formatDate(date)}.`,
      transaction: {
        type,
        amount,
        accountId: account.id,
        destinationAccountId: destination.id,
        date,
        comment: text
      }
    };
  }

  const category = findChatCategory(normalized, categories, type);
  if (!category) return { ok: false, message: "Не понял категорию. Укажите, например: на еду, транспорт, дом или зарплата." };

  return {
    ok: true,
    message: `Добавил ${type === "income" ? "доход" : "расход"} ${formatMoney(amount, account.currency)}: ${category.name}, ${account.name}, ${formatDate(date)}.`,
    transaction: {
      type,
      amount,
      accountId: account.id,
      categoryId: category.id,
      date,
      comment: text
    }
  };
}

function normalizeText(text: string) {
  return text
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[!?;:()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseChatAmount(text: string) {
  const withCurrency = text.match(/(?:^|\s)(\d+(?:[,.]\d+)?)\s*(?:руб(?:ля|лей|ль|\.?)?|₽|р|rub)(?:\s|$)/);
  const fallback = text.match(/(?:^|\s)(\d+(?:[,.]\d+)?)(?:\s|$)/);
  const match = withCurrency ?? fallback;
  return match ? Number(match[1].replace(",", ".")) : undefined;
}

function parseChatTransactionType(text: string): Exclude<TransactionType, "investment"|"reimbursement"> {
  if (/(перевел|перевела|перевод|перекинул|перекинула)/.test(text)) return "transfer";
  if (/(получил|получила|заработал|заработала|пришло|зачислили|доход|зарплат|аванс)/.test(text)) return "income";
  return "expense";
}

function findChatAccount(text: string, accounts: Account[]) {
  const byName = accounts.find(account => text.includes(normalizeText(account.name)));
  if (byName) return byName;

  if (/(наличн|кэш|cash)/.test(text)) return accounts.find(account => account.type === "cash");
  if (/(кредитк|кредитной карт)/.test(text)) return accounts.find(account => canonicalAccountType(account.type) === "credit_card");
  if (/(карт|банковск|дебетов)/.test(text)) return accounts.find(account => ["debit_card","bank_account"].includes(canonicalAccountType(account.type)) || account.name.toLowerCase().includes("карт"));
  if (/(вклад|депозит)/.test(text)) return accounts.find(account => account.type === "deposit");
  if (/(накоп|сбереж)/.test(text)) return accounts.find(account => canonicalAccountType(account.type) === "savings_account");

  return accounts[0];
}

function findChatDestinationAccount(text: string, accounts: Account[], sourceAccountId: string) {
  const destinationText = text.split(/\sна\s/).at(-1) ?? text;
  return findChatAccount(destinationText, accounts.filter(account => account.id !== sourceAccountId));
}

function findChatCategory(text: string, categories: Category[], type: "income" | "expense") {
  const availableCategories = categories.filter(category => category.type === type);
  const byName = availableCategories.find(category => text.includes(normalizeText(category.name)));
  if (byName) return byName;

  const aliases: Record<string, string[]> = {
    food: ["еда", "еду", "продукт", "кафе", "ресторан", "обед", "ужин"],
    transport: ["транспорт", "такси", "метро", "автобус", "бензин"],
    home: ["дом", "домой", "квартир", "аренд", "жкх", "коммунал"],
    fun: ["развлеч", "кино", "игр", "театр"],
    salary: ["зарплат", "аванс", "работ"]
  };

  return availableCategories.find(category =>
    aliases[category.id]?.some(alias => text.includes(alias))
  );
}

function parseChatDate(text: string) {
  const today = new Date();
  if (text.includes("сегодня")) return toDateInputValue(today);
  if (text.includes("вчера")) {
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    return toDateInputValue(yesterday);
  }

  const numericDate = text.match(/\b(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?\b/);
  if (numericDate) {
    const day = Number(numericDate[1]);
    const month = Number(numericDate[2]);
    const year = numericDate[3] ? normalizeYear(Number(numericDate[3])) : today.getFullYear();
    return toDateInputValue(new Date(year, month - 1, day));
  }

  const months: Record<string, number> = {
    января: 0,
    январь: 0,
    февраля: 1,
    февраль: 1,
    марта: 2,
    март: 2,
    апреля: 3,
    апрель: 3,
    мая: 4,
    май: 4,
    июня: 5,
    июнь: 5,
    июля: 6,
    июль: 6,
    августа: 7,
    август: 7,
    сентября: 8,
    сентябрь: 8,
    октября: 9,
    октябрь: 9,
    ноября: 10,
    ноябрь: 10,
    декабря: 11,
    декабрь: 11
  };
  const monthNames = Object.keys(months).join("|");
  const wordDate = text.match(new RegExp(`\\b(\\d{1,2})\\s+(${monthNames})(?:\\s+(\\d{2,4}))?\\b`));
  if (wordDate) {
    const day = Number(wordDate[1]);
    const month = months[wordDate[2]];
    const year = wordDate[3] ? normalizeYear(Number(wordDate[3])) : today.getFullYear();
    return toDateInputValue(new Date(year, month, day));
  }

  return toDateInputValue(today);
}

function normalizeYear(year: number) {
  return year < 100 ? 2000 + year : year;
}

function TransactionDetails({
  finance,
  transaction,
  currentAccountId,
  onClose,
  onEdit,
  onDelete
}: {
  finance: ReturnType<typeof useFinance>;
  transaction: Transaction;
  currentAccountId?: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const category = finance.state.categories.find(item => item.id === transaction.categoryId);
  const amount = transactionBaseAmount(transaction);
  const typeLabel = transaction.type === "income"
    ? "Доход"
    : transaction.type === "expense"
      ? "Расход"
      : transaction.type === "reimbursement"
        ? "Возмещение расхода"
      : transaction.type === "transfer"
        ? "Перевод"
        : "Инвестиционная операция";
  const icon = transaction.type === "transfer" ? "↔️" : transaction.type === "reimbursement" ? "↩️" : category?.icon ?? (transaction.type === "income" ? "💰" : "💸");
  const title = transaction.title || (transaction.type === "transfer" ? "Перевод" : transaction.type === "reimbursement" ? "Возмещение расхода" : category?.name ?? "Без категории");
  const sign = transaction.type === "income" || transaction.type === "reimbursement" ? "+" : transaction.type === "expense" ? "−" : "";
  const parts = transaction.parts ?? [];
  const transferOut = parts.find(part => part.direction === "out");
  const transferIn = parts.find(part => part.direction === "in");
  const isCurrencyTransfer = transaction.type === "transfer" && transferOut && transferIn && transferOut.currency !== transferIn.currency;
  const transferRate = transaction.transferExchangeRate ?? (transferOut && transferIn?.amount ? transferOut.amount / transferIn.amount : undefined);
  const primaryPart=transferOut??parts[0];
  const primaryAccount=finance.state.accounts.find(item=>item.id===(primaryPart?.accountId??transaction.accountId));
  const destinationAccount=finance.state.accounts.find(item=>item.id===(transferIn?.accountId??transaction.destinationAccountId));
  const operationCurrency=primaryPart?.currency??primaryAccount?.currency??finance.state.baseCurrency;
  const displayAmount=transaction.type==="expense"?transaction.amount:primaryPart?.amount??transaction.amount;
  const compensation=transaction.type==="expense"?expenseCompensationSummary(transaction,finance.state.transactions):undefined;
  const linkedCompensations=transaction.type==="expense"?finance.state.transactions.filter(item=>item.type==="reimbursement"&&item.linkedExpenseId===transaction.id&&item.recordStatus!=="cancelled"&&item.recordStatus!=="refunded"):[];
  const accountLine=transaction.type==="transfer"
    ? `${primaryAccount?.name??"Счёт списания не найден"} → ${destinationAccount?.name??transaction.legacyCounterparty??"Счёт получения не найден"}`
    : primaryAccount?.name;
  const categoryRepeatsTitle=Boolean(category&&title.trim().toLocaleLowerCase("ru-RU")===category.name.trim().toLocaleLowerCase("ru-RU"));
  const importBatch=transaction.importBatchId?finance.state.importBatches?.find(item=>item.id===transaction.importBatchId):undefined;
  const auditEvents=(finance.state.auditEvents??[]).filter(event=>event.entityType==="transaction"&&event.entityId===transaction.id);
  const createdAt=[...auditEvents].sort((left,right)=>left.createdAt.localeCompare(right.createdAt))[0]?.createdAt;
  const updatedAt=[...auditEvents].sort((left,right)=>right.createdAt.localeCompare(left.createdAt))[0]?.createdAt??transaction.revisions?.at(-1)?.date;
  const analyticsDiffers=transaction.type!=="transfer"&&transaction.type!=="reimbursement"&&(
    operationCurrency!==finance.state.baseCurrency||Math.abs(amount-displayAmount)>.000001
  );
  const {chooseDate,datePicker}=useDatePickerPrompt();
  const actions=transaction.recordStatus==="refunded"?<span className="refunded-label">Возврат оформлен {transaction.refund?.effectiveDate}: {transaction.refund?.reason}</span>:transaction.recordStatus==="cancelled"?<span className="cancelled-label">Операция отменена {transaction.cancellation?.effectiveDate}: {transaction.cancellation?.reason}</span>:<div className="detail-actions"><button className="primary-button" onClick={onEdit}>Редактировать</button><details className="detail-action-menu"><summary aria-label="Дополнительные действия"><MoreHorizontal size={22}/><span>Ещё</span></summary><div>{transaction.type==="expense"&&<button className="refund-button" onClick={()=>chooseDate(todayDateOnly(),date=>{const reason=prompt("Комментарий к возврату","Товар возвращён продавцу");if(reason!==null)finance.refundTransaction(transaction.id,date,reason)})}>Оформить возврат</button>}<button className="detail-delete-action" onClick={onDelete}>Удалить</button></div></details></div>;

  return (
    <MobileSheet open title="Детали операции" onClose={onClose} className="wide-form-sheet detail-modal" footer={actions}>

        <div className={`detail-hero ${transaction.type}`} data-testid="transaction-detail-summary">
          <span className="detail-icon">{icon}</span>
          <div className="detail-hero-copy">
            <strong>{title}</strong>
            <small>{typeLabel} · {formatDate(transaction.date)}</small>
            {accountLine&&<small className="detail-account-line">{transaction.type==="transfer"?accountLine:`Счёт: ${accountLine}`}</small>}
          </div>
          <b>{transaction.type === "transfer" ? formatMoney(displayAmount,operationCurrency) : `${sign} ${formatMoney(displayAmount,operationCurrency)}`}</b>
        </div>

        <section className="detail-section detail-main-section" aria-label="Основные данные">
          <div className="detail-list">
            {!categoryRepeatsTitle&&<DetailRow label="Категория" value={category?.name??"Без категории"}/>}
            {transaction.comment&&<DetailRow label="Комментарий" value={transaction.comment} multiline/>}
            {transaction.type==="reimbursement"&&(
              <DetailRow label="Связанный расход" value={finance.state.transactions.find(item=>item.id===transaction.linkedExpenseId)?.title||finance.state.categories.find(item=>item.id===finance.state.transactions.find(value=>value.id===transaction.linkedExpenseId)?.categoryId)?.name||"Не найден"}/>
            )}
          </div>
        </section>

        {(transaction.type==="transfer"||parts.length>1)&&<section className="detail-section detail-movement-section">
          <h2>{transaction.type==="transfer"?"Перевод":transaction.type==="expense"?"Оплачено":"Состав операции"}</h2>
          {transaction.type==="transfer"&&<div className="transfer-route">{accountLine}</div>}
          <div className="movement-list">
            {parts.map(part => {
              const account = finance.state.accounts.find(item => item.id === part.accountId);
              const isCurrentEntry = currentAccountId === part.accountId;
              return (
                <div className={isCurrentEntry ? "movement-row current" : "movement-row"} key={part.id}>
                  <span>{part.direction === "in" ? "Сумма получения" : "Сумма списания"}{isCurrentEntry ? " · текущий счёт" : ""}</span>
                  <b className={part.direction === "in" ? "income" : "expense"}>
                    {part.direction === "in" ? "+" : "−"} {formatMoney(part.amount, part.currency)}
                  </b>
                  {transaction.type!=="transfer"&&<small>{account?.icon} {account?.name??"Счёт не найден"}</small>}
                </div>
              );
            })}
            {!parts.length && <div className="empty">Движение средств не найдено.</div>}
          </div>
          {isCurrencyTransfer && transferRate && (
            <div className="transfer-rate">
              <span>Курс перевода</span>
              <strong>1 {transferIn.currency} = {formatTransferRate(transferRate)} {transferOut.currency}</strong>
            </div>
          )}
        </section>}

        {transaction.type==="expense"&&<section className="detail-section detail-movement-section"><h2>Компенсации</h2>{linkedCompensations.length?<div className="movement-list">{linkedCompensations.map(item=>{const part=item.parts?.find(value=>value.direction==="in")??item.parts?.[0],account=finance.state.accounts.find(value=>value.id===(part?.accountId??item.accountId));return <div className="movement-row" key={item.id}><span>{account?.icon} {account?.name??"Счёт"}{item.compensation?.rate&&<small>1 {item.compensation.rate.toCurrency} = {item.compensation.rate.value} {item.compensation.rate.fromCurrency}</small>}<small>Уменьшило расход на {formatMoney(item.baseAmount??item.amount,operationCurrency)}</small></span><b className="income">+ {formatMoney(part?.amount??item.amount,part?.currency??account?.currency)}</b></div>})}</div>:<div className="empty">Пока нет компенсаций.</div>}{compensation?.compensated&&<div className="detail-financial-result"><DetailRow label="Стоимость покупки" value={formatMoney(compensation.gross,operationCurrency)}/><DetailRow label="Компенсировано" value={formatMoney(compensation.compensated,operationCurrency)}/><DetailRow label="Ваш расход" value={formatMoney(compensation.net,operationCurrency)}/></div>}</section>}

        <details className="detail-more">
          <summary>Дополнительная информация <ChevronRight size={18}/></summary>
          <div className="detail-more-content">
            {operationCurrency!==finance.state.baseCurrency&&(
              <DetailRow label="Базовая валюта" value={finance.state.baseCurrency}/>
            )}
            {analyticsDiffers&&(
              <DetailRow label="Сумма для аналитики" value={formatMoney(amount,finance.state.baseCurrency)}/>
            )}
            {isCurrencyTransfer&&transferRate&&(
              <DetailRow label="Валютный курс" value={`1 ${transferIn.currency} = ${formatTransferRate(transferRate)} ${transferOut.currency}`}/>
            )}
            {transaction.importSource&&(
              <DetailRow label="Источник" value={transaction.importSource}/>
            )}
            {importBatch?.fileName&&<DetailRow label="Файл импорта" value={importBatch.fileName} multiline/>}
            {transaction.externalImportId&&<DetailRow label="ID импорта" value={transaction.externalImportId} multiline/>}
            {transaction.sourceRecordIndex!==undefined&&(
              <DetailRow label="Строка источника" value={String(transaction.sourceRecordIndex+1)}/>
            )}
            {createdAt&&(
              <DetailRow label="Создано" value={new Date(createdAt).toLocaleString("ru-RU")}/>
            )}
            {updatedAt&&updatedAt!==createdAt&&(
              <DetailRow label="Изменено" value={new Date(updatedAt).toLocaleString("ru-RU")}/>
            )}
            <DetailRow label="ID операции" value={transaction.id} multiline/>
            {parts.some(part=>part.operationGroupId)&&<DetailRow label="ID группы" value={[...new Set(parts.map(part=>part.operationGroupId).filter(Boolean))].join(", ")} multiline/>}
            {!!transaction.revisions?.length&&<div className="detail-revisions"><h3>История версий</h3>
            <div className="revision-list">
              {transaction.revisions.map(revision => (
                <div className="revision-row" key={revision.id}>
                  <strong>{formatDate(revision.date.slice(0, 10))}</strong>
                  <small>Сохранена предыдущая версия: {revision.snapshot.title || revision.snapshot.comment || revision.snapshot.type}</small>
                </div>
              ))}
            </div>
            </div>}
            <AuditHistory events={auditEvents}/>
          </div>
        </details>
        {datePicker}
    </MobileSheet>
  );
}

function DetailRow({label,value,multiline=false}:{label:string;value:string;multiline?:boolean}) {
  return (
    <div className={multiline?"detail-row multiline":"detail-row"}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Transactions({
  finance,
  compact = false,
  transactions: providedTransactions,
  accountContextId = "all",
  view = "actual",
  onOpen,
  draftCount = 0,
  operationsView = "actual",
  onOperationsView,
  draftsContent
}: {
  finance: ReturnType<typeof useFinance>;
  compact?: boolean;
  transactions?: Transaction[];
  accountContextId?: string;
  view?: "actual"|"planned";
  onOpen?: (id: string, accountId?: string) => void;
  draftCount?: number;
  operationsView?: "actual"|"drafts";
  onOperationsView?: (view:"actual"|"drafts")=>void;
  draftsContent?:ReactNode;
}) {
  // Archive is still part of the user-facing ledger. Its effect is excluded by
  // analytics selectors, not by silently hiding the historical record.
  const sourceTransactions = providedTransactions ?? finance.state.transactions;
  const transactions = compact ? sourceTransactions.slice(0, 6) : sourceTransactions;
  const showOperationsSwitch=!compact&&view==="actual"&&Boolean(onOperationsView),showDrafts=showOperationsSwitch&&operationsView==="drafts";

  return (
    <section className="panel transactions-panel">
      <div className={showOperationsSwitch?"panel-title transaction-list-heading":"panel-title"}>
        {showOperationsSwitch?<div className="transaction-list-switch" role="tablist" aria-label="Фактические операции и черновики"><button type="button" role="tab" aria-selected={!showDrafts} className={!showDrafts?"active":""} onClick={()=>onOperationsView?.("actual")}>Все операции</button><button type="button" role="tab" aria-selected={showDrafts} className={showDrafts?"active":""} onClick={()=>onOperationsView?.("drafts")}>Черновик{draftCount>0&&<><span aria-hidden="true"> </span><b>{draftCount}</b></>}</button></div>:<h2>{compact ? "Последние операции" : view==="planned" ? "Планы" : "Все операции"}</h2>}
        {!showOperationsSwitch&&<span>{transactions.length}</span>}
      </div>
      {showDrafts?draftsContent:<div className="transactions">
        {transactions.map(tx => {
          const category = finance.state.categories.find(c => c.id === tx.categoryId);
          const allocationCategories=(tx.allocations??[]).map(allocation=>finance.state.categories.find(item=>item.id===allocation.categoryId)).filter((item):item is Category=>Boolean(item));
          const categoryLabel=allocationCategories.length>1?`${allocationCategories.length} категории`:category?.name??"Без категории";
          const categoryIcon=allocationCategories.length>1?"✂️":category?.icon??"💰";
          const account = finance.state.accounts.find(a => a.id === tx.accountId);
          const destination = finance.state.accounts.find(a => a.id === tx.destinationAccountId);
          const sign = tx.type === "income" || tx.type === "reimbursement" ? "+" : tx.type === "expense" ? "−" : "→";
          const partsLabel = tx.parts?.length ? ` · ${tx.parts.length} ч.` : "";
          const transferOut = tx.parts?.find(part => part.direction === "out");
          const transferIn = tx.parts?.find(part => part.direction === "in");
          const transferOutAccount = finance.state.accounts.find(a => a.id === transferOut?.accountId);
          const transferInAccount = finance.state.accounts.find(a => a.id === transferIn?.accountId);
          const isCurrencyExchange = tx.type === "transfer" && transferOut && transferIn && transferOut.currency !== transferIn.currency;
          const scopedPart = accountContextId === "all" ? undefined : tx.parts?.find(part => part.accountId === accountContextId);
          const compensation = tx.type === "expense" && accountContextId === "all" ? expenseCompensationSummary(tx,finance.state.transactions) : undefined;
          const displayAmount = scopedPart?.amount ?? (compensation?.compensated ? compensation.net : transactionBaseAmount(tx));
          const displayCurrency = scopedPart?.currency ?? tx.parts?.find(part=>part.direction==="out")?.currency ?? "RUB";
          const displaySign = scopedPart ? (scopedPart.direction === "in" ? "+" : "−") : sign;
          const entryLabel = scopedPart ? ` · запись: ${formatMoney(scopedPart.amount, scopedPart.currency)}` : "";

          if (tx.type === "transfer" && transferOut && transferIn) {
            const rate = tx.transferExchangeRate ?? (transferIn.amount ? transferOut.amount / transferIn.amount : undefined);

            return (
              <div className={`transaction transfer-transaction clickable${tx.recordStatus==="cancelled"?" cancelled-record":tx.recordStatus==="refunded"?" refunded-record":tx.recordStatus==="archived"?" archived-record":""}`} key={tx.id} onClick={() => onOpen?.(tx.id, scopedPart?.accountId)}>
                <span className="transaction-icon">↔️</span>
                <div className="transaction-main">
                  <strong>{tx.title || (isCurrencyExchange ? "Обмен валюты" : "Перевод между счетами")}</strong>
                  <small>{tx.date}{view==="planned"?" · План": ""}{entryLabel}{tx.comment ? ` · ${tx.comment}` : ""}</small>
                  {tx.recordStatus==="cancelled"&&<small className="cancelled-label">Отменена {tx.cancellation?.effectiveDate} · {tx.cancellation?.reason}</small>}
                  {tx.recordStatus==="refunded"&&<small className="refunded-label">Возврат {tx.refund?.effectiveDate} · {tx.refund?.reason}</small>}
                  {tx.recordStatus==="archived"&&<small className="archived-label">В архиве</small>}
                  <div className="transfer-details">
                    <span aria-label={`Списано: ${transferOutAccount?.name ?? "Счёт"} · ${formatMoney(transferOut.amount, transferOut.currency)}`}>Списано: {transferOutAccount?.icon} {compactText(transferOutAccount?.name ?? "Счёт", 24)} · {formatMoney(transferOut.amount, transferOut.currency)}</span>
                    <span aria-label={`Получено: ${transferInAccount?.name ?? "Счёт"} · ${formatMoney(transferIn.amount, transferIn.currency)}`}>Получено: {transferInAccount?.icon} {compactText(transferInAccount?.name ?? "Счёт", 24)} · {formatMoney(transferIn.amount, transferIn.currency)}</span>
                    {isCurrencyExchange && rate && <span>Курс: 1 {transferIn.currency} = {formatTransferRate(rate)} {transferOut.currency}</span>}
                  </div>
                </div>
                <b className={scopedPart?.direction === "in" ? "income" : scopedPart?.direction === "out" ? "expense" : "transfer"}>
                  {scopedPart ? `${displaySign} ${formatMoney(displayAmount, displayCurrency)}` : "→"}
                </b>
              </div>
            );
          }

          return (
            <div className={`transaction clickable${tx.recordStatus==="cancelled"?" cancelled-record":tx.recordStatus==="refunded"?" refunded-record":tx.recordStatus==="archived"?" archived-record":""}`} key={tx.id} onClick={() => onOpen?.(tx.id, scopedPart?.accountId)}>
              <span className="transaction-icon" style={category?.color?{background:`${category.color}20`,color:category.color}:undefined}>{tx.type === "transfer" ? "↔️" : tx.type==="reimbursement"?"↩️":categoryIcon}</span>
              <div className="transaction-main">
                <strong>{tx.title || (tx.type === "transfer" ? `${account?.name} → ${destination?.name}` : tx.type==="reimbursement"?"Возмещение расхода":categoryLabel)}</strong>
                <small>{tx.date}{view==="planned"?" · План": ""}{partsLabel}{entryLabel}{tx.comment ? ` · ${tx.comment}` : ""}</small>
                {tx.type==="expense"&&tx.parts&&tx.parts.filter(part=>part.direction==="out").length>1&&<small className="transaction-payment-summary">{formatPaymentSummary(tx,finance.state.accounts)}</small>}
                {compensation?.compensated&&<small className="transaction-compensation-summary">{compensation.isFullyCompensated?"Полностью компенсировано":`Компенсировано ${formatMoney(compensation.compensated,displayCurrency)}`}</small>}
                {tx.type==="reimbursement"&&<small className="reimbursement-label">Уменьшает связанный расход</small>}
                {tx.recordStatus==="cancelled"&&<small className="cancelled-label">Отменена {tx.cancellation?.effectiveDate} · {tx.cancellation?.reason}</small>}
                {tx.recordStatus==="refunded"&&<small className="refunded-label">Возврат {tx.refund?.effectiveDate} · {tx.refund?.reason}</small>}
                {tx.recordStatus==="archived"&&<small className="archived-label">В архиве</small>}
              </div>
              <b className={`${scopedPart?.direction === "in" || tx.type==="reimbursement" ? "income" : scopedPart?.direction === "out" ? "expense" : tx.type}${compensation?.compensated?" transaction-net-amount":""}`}>
                {compensation?.compensated&&<small className="transaction-gross-amount">{displaySign} {formatMoney(compensation.gross, displayCurrency)}</small>}
                <span>{displaySign} {formatMoney(displayAmount, displayCurrency)}</span>
              </b>
            </div>
          );
        })}
        {!transactions.length && <div className="empty">Операций пока нет.</div>}
      </div>}
    </section>
  );
}

function formatPaymentSummary(transaction:Transaction,accounts:Account[]){const parts=transaction.parts?.filter(part=>part.direction==="out")??[];return parts.map(part=>{const account=accounts.find(item=>item.id===part.accountId);return `${account?.name??"Счёт"} ${formatMoney(part.amount,part.currency)}`}).join(" + ")}
