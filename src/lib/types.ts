export type TransactionType = "income" | "expense" | "reimbursement" | "transfer" | "investment";
export type AccountType =
  | "cash"
  | "debit_card"
  | "bank_account"
  | "credit_card"
  | "savings_account"
  | "deposit"
  | "loan"
  | "brokerage"
  | "crypto_wallet"
  | "electronic_wallet"
  | "other"
  // Legacy values remain readable while persisted state and backups migrate to v4.
  | "debit"
  | "credit"
  | "savings"
  | "investment";
export type AccountPurpose = "everyday" | "salary" | "savings" | "emergency_fund" | "travel" | "business" | "bills" | "investment" | "custom";
export type AccountSubtype = "salary_account" | "virtual_card" | "goal_savings" | "consumer_loan" | "mortgage" | "installment" | "other_debt" | "iis" | "investment_portfolio" | "other_investment" | "yoomoney" | "paypal" | "other_wallet";
export type ForecastRepeat = "once" | "weekly" | "monthly" | "yearly";
export type FinancialProductType = "loan" | "deposit";
export type InterestFrequency = "daily" | "monthly" | "yearly";
export type InterestCapitalization = "capitalized" | "simple";
export type PortfolioAssetType = "stock" | "bond" | "crypto" | "currency" | "metal";
export type InvestmentAssetStatus = "open" | "sold";
export type FinancialRecordStatus = "active" | "cancelled" | "archived" | "refunded";
export type ChatMessage = { id:string;author:"user"|"system";text:string;status?:"success"|"error";createdAt?:string };
export type CancellationInfo = { id: string; cancelledAt: string; effectiveDate: string; reason: string };
export type RefundInfo = { id:string; refundedAt:string; effectiveDate:string; amount:number; reason:string };
export type DashboardWidgetId = "categories" | "cashflow" | "expenseKinds" | "investments" | "goals" | "budget" | "savingsRate" | "budgetForecast" | "budgetPace" | "calendar" | "weekday" | "categoryStats" | "expenseChange" | "fixedRatio" | "anomalies" | "netWorth" | "currencyAllocation" | "capitalStructure" | "runway" | "currencyEffect";
export type DashboardSection={id:string;name:string;widgets:DashboardWidgetId[];order:number;system?:boolean;template?:string};
export type CalendarSettings={firstDayOfWeek:0|1;firstDayOfMonth:number};

export type ExchangeRate = {
  id: string;
  currency: string;
  date: string;
  rateToRub: number;
  importBatchId?: string;
};

export type LedgerEntry = {
  id: string;
  sourceType: "operation" | "investment" | "credit" | "deposit" | "adjustment";
  sourceId: string;
  accountId: string;
  direction: "in" | "out";
  amount: number;
  currency: string;
  accountAmount: number;
  accountCurrency: string;
  baseAmount: number;
  baseCurrency: string;
  exchangeRate: number;
  date: string;
};

export type Account = {
  id: string;
  name: string;
  type: AccountType;
  purpose?: AccountPurpose;
  subtype?: AccountSubtype;
  currency: string;
  initialBalance: number;
  icon: string;
  archived?: boolean;
  archivedAt?: string;
  importBatchId?: string;
};

export type BalanceAdjustment = { id:string; accountId:string; actualBalance:number; calculatedBalance:number; amount:number; currency:string; exchangeRate:number; baseAmount:number; date:string; comment?:string; createdAt:string; importBatchId?:string };
export type ReconciliationStatus = "not_reconciled" | "matched" | "discrepancy" | "fixed";
export type AccountReconciliation = { id:string; accountId:string; date:string; actualBalance:number; calculatedBalance:number; difference:number; confirmed:boolean; status:ReconciliationStatus; adjustmentId?:string; comment?:string; createdAt:string };

export type Category = {
  id: string;
  name: string;
  type: "income" | "expense";
  parentId?: string;
  icon: string;
  expenseKind?: "fixed" | "variable";
  color?: string;
  order?: number;
  archived?: boolean;
  importBatchId?: string;
};

export type CategorizationRule = { id:string; name:string; priority:number; enabled:boolean; categoryId:string; text?:string; recipient?:string; minAmount?:number; maxAmount?:number; accountId?:string; currency?:string; transactionType?:"income"|"expense"|"transfer" };
export type FinancialEvent = { id:string; name:string; date:string; description?:string; categoryId?:string; status:"active"|"archived"; createdAt:string };
export type EventAccountingMode = "as_event"|"by_operations";

export type FinancialGoal = {
  id: string;
  name: string;
  targetAmount: number;
  accountId: string;
  currentAmount?: number;
  monthlyContribution?: number;
  targetDate?: string;
  expectedReturn?: number;
  inflationRate?: number;
  priority?: "high"|"medium"|"low";
  linkedAccountIds?: string[];
  linkedTransactionIds?: string[];
};

export type ScenarioAssumptionType="salary_change"|"new_credit"|"purchase"|"expense_change"|"monthly_investment"|"exchange_rate"|"deposit_withdrawal";
export type ScenarioAssumption={id:string;type:ScenarioAssumptionType;amount:number;monthly?:boolean;categoryId?:string;currency?:string;description?:string};
export type Scenario={id:string;name:string;kind:"custom"|"optimistic"|"conservative";assumptions:ScenarioAssumption[];createdAt:string};

export type Transaction = {
  id: string;
  type: TransactionType;
  amount: number;
  baseAmount?: number;
  accountId: string;
  destinationAccountId?: string;
  categoryId?: string;
  title?: string;
  date: string;
  comment?: string;
  transferExchangeRate?: number;
  parts?: OperationPart[];
  allocations?: TransactionAllocation[];
  revisions?: TransactionRevision[];
  recordStatus?: FinancialRecordStatus;
  cancellation?: CancellationInfo;
  refund?: RefundInfo;
  linkedExpenseId?: string;
  eventId?: string;
  relatedAccountIds?: string[];
  isEventSummary?: boolean;
  importSource?: "moneyok" | string;
  externalImportId?: string;
  sourceFileHash?: string;
  sourceRecordIndex?: number;
  legacyCounterparty?: string;
  importBatchId?: string;
};

export type TransactionRevision = {
  id: string;
  date: string;
  snapshot: Omit<Transaction, "revisions">;
};

export type OperationPart = {
  id: string;
  operationGroupId?: string;
  accountId: string;
  currency: string;
  amount: number;
  inputAmount?: number;
  inputCurrency?: string;
  conversionRate?: number;
  exchangeRate: number;
  baseAmount: number;
  direction: "in" | "out";
};

export type TransactionAllocation = {
  id: string;
  categoryId: string;
  amount: number;
  currency: string;
  exchangeRate: number;
  baseAmount: number;
};

export type Budget = {
  id: string;
  categoryId: string;
  limit: number;
  month: string;
};

export type Forecast = {
  id: string;
  type: "income" | "expense";
  repeat: ForecastRepeat;
  amount: number;
  accountId: string;
  categoryId?: string;
  startDate: string;
  endDate?: string;
  comment?: string;
  isSubscription?: boolean;
  subscriptionStatus?: "active" | "paused" | "cancelled";
  previousAmount?: number;
  occurrenceActions?: ForecastOccurrenceAction[];
};

export type ForecastOccurrenceAction = { id:string; occurrenceDate:string; action:"completed"|"skipped"|"postponed"; actualAmount?:number; actualDate?:string; transactionId?:string; createdAt:string };

export type FinancialProduct = {
  id: string;
  type: FinancialProductType;
  name: string;
  principal: number;
  currency: string;
  annualRate: number;
  interestFrequency: InterestFrequency;
  capitalization: InterestCapitalization;
  startDate: string;
  endDate?: string;
  comment?: string;
  accountId?: string;
  openingTransactionId?: string;
  events?: FinancialProductEvent[];
  archived?: boolean;
  archivedAt?: string;
  recordStatus?: FinancialRecordStatus;
  cancellation?: CancellationInfo;
  rateHistory?: Array<{date:string;annualRate:number}>;
  openingExchangeRate?: number;
  importBatchId?: string;
};

export type FinancialProductEvent = {
  id: string;
  type: "deposit_contribution" | "deposit_interest" | "loan_payment" | "early_repayment";
  amount: number;
  principalAmount: number;
  interestAmount: number;
  date: string;
  accountId?: string;
  transactionId?: string;
  interestTransactionId?: string;
  comment?: string;
};

export type InvestmentAsset = {
  id: string;
  assetType: PortfolioAssetType;
  name: string;
  purchaseAmount: number;
  purchaseCommission: number;
  purchaseCommissionCurrency?: string;
  purchaseExchangeRate?: number;
  purchaseCommissionExchangeRate?: number;
  purchaseAccountExchangeRate?: number;
  purchaseAccountAmount?: number;
  purchaseBaseAmount?: number;
  purchaseAccountId: string;
  quantity?: number;
  currentPrice?: number;
  currentPriceCurrency?: string;
  currentPriceExchangeRate?: number;
  currentPriceUpdatedAt?: string;
  currentPriceChange?: number;
  exchangeId?: ExchangeId;
  ticker?: string;
  isin?: string;
  figi?: string;
  providerInstrumentId?: string;
  quoteProvider?: QuoteProviderPreference;
  quoteSource?: QuoteProviderId;
  quoteError?: string;
  sales?: InvestmentSale[];
  saleAmount?: number;
  saleCommission?: number;
  saleCurrency?: string;
  saleCommissionCurrency?: string;
  saleExchangeRate?: number;
  saleCommissionExchangeRate?: number;
  saleAccountExchangeRate?: number;
  saleAccountAmount?: number;
  saleBaseAmount?: number;
  saleAccountId?: string;
  currency: string;
  purchaseDate: string;
  saleDate?: string;
  status: InvestmentAssetStatus;
  comment?: string;
  saleComment?: string;
  recordStatus?: FinancialRecordStatus;
  cancellation?: CancellationInfo;
  importBatchId?: string;
};

export type ExchangeId = "MOEX" | "SPB" | "NYSE" | "NASDAQ" | "LSE" | "EURONEXT" | "XETRA" | "HKEX" | "SSE" | "SZSE" | "TSE_JPX";
export type QuoteProviderId = "t-invest" | "moex";
export type QuoteProviderPreference = "auto" | QuoteProviderId;

export type InvestmentSale = {
  id: string;
  quantity?: number;
  amount: number;
  commission: number;
  currency: string;
  commissionCurrency: string;
  exchangeRate: number;
  commissionExchangeRate: number;
  accountExchangeRate: number;
  accountAmount: number;
  baseAmount: number;
  accountId: string;
  date: string;
  comment?: string;
};

export type FinanceState = {
  stateSchemaVersion?: 2 | 3 | 4;
  dataMode?: "uninitialized" | "user" | "demo";
  onboardingCompleted?: boolean;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  forecasts: Forecast[];
  products: FinancialProduct[];
  portfolio: InvestmentAsset[];
  goals: FinancialGoal[];
  hiddenDashboardWidgets: DashboardWidgetId[];
  showArchivedData: boolean;
  baseCurrency: string;
  exchangeRates: ExchangeRate[];
  reserveAccountIds: string[];
  auditEvents?: AuditEvent[];
  adjustments?: BalanceAdjustment[];
  reconciliations?: AccountReconciliation[];
  categorizationRules?: CategorizationRule[];
  scenarios?: Scenario[];
  chatMessages?: ChatMessage[];
  chatDefaults?: ChatDefaults;
  events?: FinancialEvent[];
  eventAccountingMode?: EventAccountingMode;
  dashboardSections?:DashboardSection[];
  calendarSettings?:CalendarSettings;
  importBatches?: ImportBatchRecord[];
  localPatterns?: LocalUserPattern[];
  aiSettings?: AiSettings;
};

export type ChatDefaults = {
  accountId?: string;
  currency: string;
  mode?: "auto" | "local" | "economy" | "premium";
};

export type AiCapabilityTier = "local" | "economy" | "premium";
export type AiSettings = {
  plan: "free" | "plus";
  localPatternLearning: boolean;
  cloudProcessingConsent: boolean;
  monthlyReceiptLimit?: number;
};
export type LocalUserPattern = {
  id: string;
  kind: "category" | "account" | "merchant" | "import_mapping";
  key: string;
  value: string;
  uses: number;
  updatedAt: string;
};
export type ImportBatchStatus = "completed" | "rolled_back" | "failed";
export type ImportBatchRecord = {
  id: string;
  fileName: string;
  fileHash: string;
  createdAt: string;
  status: ImportBatchStatus;
  counts: Partial<Record<"accounts"|"transactions"|"transfers"|"categories"|"products"|"investments"|"exchangeRates",number>>;
  duplicateCount: number;
  errorCount: number;
  backupKey: string;
  rolledBackAt?: string;
};

export type AuditAction = "create" | "update" | "archive" | "restore" | "cancel" | "refund" | "import";
export type AuditEvent = {
  id: string;
  entityType: string;
  entityId: string;
  action: AuditAction;
  previousValue?: unknown;
  nextValue?: unknown;
  createdAt: string;
  details?: string;
};
