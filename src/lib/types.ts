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
export type AccountKind = "asset" | "credit" | "installment" | "savings" | "investment" | "wallet" | "other";
export type AccountFieldType = "text" | "number" | "money" | "percentage" | "date" | "boolean" | "select" | "recurrence";
export type AccountFieldDefinition = {
  id: string;
  label: string;
  type: AccountFieldType;
  required?: boolean;
  defaultValue?: string | number | boolean;
  options?: string[];
  validation?: { min?: number; max?: number; pattern?: string };
  showWhen?: { fieldId: string; equals: string | number | boolean };
};
export type AccountTypeDefinition = {
  id: string;
  name: string;
  icon: string;
  baseKind: AccountKind;
  description?: string;
  enabled: boolean;
  custom: boolean;
  order?: number;
  fieldSchema?: AccountFieldDefinition[];
};
export type AccountTerms = {
  creditLimit?: number;
  annualInterestRate?: number;
  paymentAccountId?: string;
  statementDay?: number;
  mandatoryPaymentDay?: number;
  statementDate?: string;
  mandatoryPaymentDate?: string;
  minimumPayment?: number;
  graceEnabled?: boolean;
  gracePeriodDays?: number;
  graceStartDate?: string;
  graceEndDate?: string;
  gracePurchases?: boolean;
  graceCashWithdrawals?: boolean;
  graceTransfers?: boolean;
  notifyBeforeGraceDays?: number;
  notifyOnGraceEnd?: boolean;
  notifyBeforePaymentDays?: number;
  cashFreeLimit?: number;
  cashFreeLimitPeriod?: "day" | "month" | "billing_period";
  cashRuleStartDate?: string;
  cashRuleEndDate?: string;
  cashOverLimitRate?: number;
  cashOverLimitFee?: number;
  cashThresholdNotification?: boolean;
  installmentAmount?: number;
  installmentTerm?: number;
  installmentTermUnit?: "months" | "years";
  installmentStartDate?: string;
  installmentEndDate?: string;
  installmentPayment?: number;
  paymentFrequency?: "weekly" | "monthly" | "quarterly" | "yearly";
  commission?: number;
  interestAccrualPeriod?: "daily" | "monthly" | "yearly";
  nextPaymentDate?: string;
  savingsRateEffectiveFrom?: string;
  savingsAccrualFrequency?: "daily" | "monthly" | "yearly";
  savingsPayoutFrequency?: "monthly" | "quarterly" | "yearly";
  savingsCapitalization?: boolean;
  minimumBalance?: number;
  interestPayoutAccountId?: string;
  nextAccrualDate?: string;
  comment?: string;
};
export type AccountTermsPatch = Partial<AccountTerms>;
export type AccountTermsChange = {
  id: string;
  accountId: string;
  effectiveFrom: string;
  createdAt: string;
  patch: Partial<AccountTerms>;
  source: "user" | "import" | "system";
  cancelledAt?: string;
};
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
export type ConfidenceLevel="high"|"medium"|"low";
export type ConfidenceFactor={id:string;label:string;score:number;weight:number;contribution:number;reason:string};
export type DecisionConfidence={score:number;threshold:number;level:ConfidenceLevel;requiresReview:boolean;method:string;factors:ConfidenceFactor[]};
export type CategoryLearningSource="moneyok"|"bank_csv"|"finok_csv"|"receipt"|"chat"|"ai"|"manual";
export type CategoryLearningRule={id:string;sourceText:string;normalizedSource:string;parentText?:string;type:Category["type"];targetCategoryId:string;icon?:string;uses:number;sources:CategoryLearningSource[];updatedAt:string};
export type ImportPerformanceMetrics={fileReadMs:number;parseMs:number;modelMs:number;reconciliationMs:number;writeMs:number;totalMs:number;memoryBeforeBytes?:number;memoryAfterBytes?:number;memoryDeltaBytes?:number;maxUiDelayMs?:number};
export type ImportQualityMetrics={accountsImported:number;accountsFound:number;operationsImported:number;operationsFound:number;balanceMatchPercent:number;currencyMatchPercent:number;categoryAutoMatchPercent:number;reviewPercent:number;errors:number;warnings:number;lostData:number};
export type ImportReconciliationCheck={id:string;label:string;status:"passed"|"warning"|"failed";value:string;details?:string[]};
export type ImportReconciliationReport={status:"passed"|"warning"|"failed";checks:ImportReconciliationCheck[];quality:ImportQualityMetrics};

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
  /** Stable financial semantics. Legacy `type` remains for imports and backwards compatibility. */
  baseKind?: AccountKind;
  accountTypeDefinitionId?: string;
  purpose?: AccountPurpose;
  subtype?: AccountSubtype;
  currency: string;
  initialBalance: number;
  icon: string;
  creditLimit?: number;
  annualInterestRate?: number;
  gracePeriodDays?: number;
  paymentDate?: string;
  comment?: string;
  baseTerms?: AccountTerms;
  termsChanges?: AccountTermsChange[];
  customFieldValues?: Record<string, string | number | boolean>;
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
  importSemanticId?: string;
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
  /** Changes to contractual terms. The base fields above remain the original terms. */
  termsChanges?: ProductTermsChange[];
  openingExchangeRate?: number;
  importBatchId?: string;
};

export type ProductTerms = Pick<FinancialProduct,
  "name" | "principal" | "currency" | "annualRate" | "interestFrequency" |
  "capitalization" | "startDate" | "endDate" | "comment" | "accountId"
>;

export type ProductTermsPatch = Partial<ProductTerms>;

export type ProductTermsChange = {
  id: string;
  productId: string;
  effectiveFrom: string;
  createdAt: string;
  patch: ProductTermsPatch;
  source: "user" | "import" | "system";
  cancelledAt?: string;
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
  stateSchemaVersion?: 2 | 3 | 4 | 5;
  dataMode?: "uninitialized" | "user" | "demo";
  onboardingCompleted?: boolean;
  accounts: Account[];
  accountTypeDefinitions?: AccountTypeDefinition[];
  simplifiedAccountTypes?: boolean;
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
  categoryLearning?: CategoryLearningRule[];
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
  source?: "moneyok"|"bank_csv"|"finok_csv"|"receipt"|"chat"|"ai"|"generic";
  sourceRows?: number;
  warningCount?: number;
  skippedCount?: number;
  mergedCategoryCount?: number;
  createdCategoryCount?: number;
  reviewCount?: number;
  performance?: ImportPerformanceMetrics;
  reconciliation?: ImportReconciliationReport;
  rolledBackAt?: string;
  rolledBackWithBatchIds?: string[];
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
