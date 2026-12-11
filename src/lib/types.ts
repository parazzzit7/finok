export type TransactionType = "income" | "expense" | "reimbursement" | "transfer" | "investment";
/** Provenance of a draft category. It is optional for legacy persisted state. */
export type CategorySource = "manual" | "rule" | "parser" | "receipt";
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
  // Legacy values remain readable while persisted state and backups migrate to v6.
  | "debit"
  | "credit"
  | "savings"
  | "investment";
export type AccountPurpose = "everyday" | "salary" | "savings" | "emergency_fund" | "travel" | "business" | "bills" | "investment" | "custom";
export type AccountSubtype = "salary_account" | "virtual_card" | "goal_savings" | "consumer_loan" | "mortgage" | "installment" | "other_debt" | "iis" | "investment_portfolio" | "other_investment" | "yoomoney" | "paypal" | "other_wallet";
export type AccountBaseKind = "asset" | "credit_card" | "loan" | "installment" | "savings" | "deposit" | "investment" | "wallet" | "other";
export type AccountCustomFieldType = "text" | "number" | "money" | "percentage" | "date" | "boolean" | "select";
export type AccountCustomFieldDefinition = {
  id: string;
  key: string;
  label: string;
  type: AccountCustomFieldType;
  required?: boolean;
  defaultValue?: unknown;
  options?: Array<{value:string;label:string}>;
  validation?: { min?: number; max?: number; pattern?: string };
};
export type AccountTypeDefinition = {
  id: string;
  name: string;
  icon: string;
  baseKind: AccountBaseKind;
  description?: string;
  isSystem: boolean;
  isEnabled: boolean;
  sortOrder: number;
  fieldSchema?: AccountCustomFieldDefinition[];
  createdAt: string;
  updatedAt: string;
};
/** Monetary values are expressed in the owning account's currency. */
export type Money = number;
export type CreditCardTerms = {
  creditLimit?: Money;
  annualRate?: number;
  minimumPaymentAmount?: Money;
  minimumPaymentPercent?: number;
  statementDay?: number;
  paymentDueDay?: number;
  paymentAccountId?: string;
};
export type GracePeriodRule = {
  id: string;
  effectiveFrom: string;
  effectiveTo?: string;
  durationDays?: number;
  startDate?: string;
  endDate?: string;
  appliesToPurchases: boolean;
  appliesToTransfers: boolean;
  appliesToCashWithdrawals: boolean;
  reminderDaysBefore?: number[];
};
export type WithdrawalLimitRule = {
  limitAmount: Money;
  period: "day" | "month" | "statement_period";
  effectiveFrom: string;
  effectiveTo?: string;
  excessAnnualRate?: number;
  excessFeeFixed?: Money;
  excessFeePercent?: number;
  warningThresholdPercent?: number;
};
export type LoanTerms = {
  principal?: Money;
  annualRate?: number;
  startDate?: string;
  endDate?: string;
  termMonths?: number;
  paymentType?: "annuity" | "differentiated" | "manual";
  paymentFrequency?: "monthly" | "weekly" | "custom";
  plannedPaymentAmount?: Money;
  firstPaymentDate?: string;
  paymentAccountId?: string;
};
export type InstallmentTerms = {
  originalAmount?: Money;
  startDate?: string;
  endDate?: string;
  termCount?: number;
  termUnit?: "month" | "week";
  plannedPaymentAmount?: Money;
  paymentFrequency?: "monthly" | "weekly";
  commissionFixed?: Money;
  commissionPercent?: number;
  annualRate?: number;
  interestAccrualPeriod?: "daily" | "monthly";
  nextPaymentDate?: string;
  paymentAccountId?: string;
};
export type CreditProductStatus = "active" | "frozen" | "closed" | "archived";
export type InterestAccrualMethod = "daily_balance" | "minimum_monthly_balance" | "fixed_reference_date" | "reference_date_balance";
export type InterestTier = { fromAmount: Money; toAmount?: Money; annualRate: number };
export type InterestTierCalculationMode = "whole_balance" | "progressive";
export type PromotionCondition = { minimumTopUp?: Money; minimumBalance?: Money; noWithdrawals?: boolean; requiredTurnover?: Money; manuallyConfirmed?: boolean };
export type PromotionalRateRule = { id:string; effectiveFrom:string; effectiveTo?:string; tiers?:InterestTier[]; annualRate?:number; condition?:PromotionCondition };
export type DepositTerms = { principal?:Money; annualRate?:number; startDate?:string; endDate?:string; interestAccrualMethod?:"daily_balance"|"minimum_monthly_balance"|"fixed_reference_date"; interestAccrualFrequency?:"daily"|"monthly"|"at_maturity"; payoutFrequency?:"monthly"|"quarterly"|"at_maturity"; capitalization?:boolean; topUpAllowed?:boolean; withdrawalAllowed?:boolean; sourceAccountId?:string; interestPayoutAccountId?:string; minimumBalance?:Money; tiers?:InterestTier[]; tierCalculationMode?:InterestTierCalculationMode; promotions?:PromotionalRateRule[] };
export type SavingsTerms = { annualRate?:Money; rateEffectiveFrom?:string; accrualMethod?:"daily_balance"|"minimum_monthly_balance"|"reference_date_balance"; accrualFrequency?:"daily"|"monthly"; payoutFrequency?:"monthly"|"quarterly"; capitalization?:boolean; minimumBalance?:Money; interestPayoutAccountId?:string; nextAccrualDate?:string; tiers?:InterestTier[]; tierCalculationMode?:InterestTierCalculationMode; promotions?:PromotionalRateRule[] };
export type InterestAccrual = { id:string; accountId:string; periodStart:string; periodEnd:string; rate:number; baseAmount:Money; calculatedAmount:Money; status:"planned"|"confirmed"|"paid"|"adjusted"; linkedTransactionId?:string; termsVersionId?:string };
export type PlannedPayment = {
  id: string;
  accountId: string;
  dueDate: string;
  plannedAmount: Money;
  paidAmount: Money;
  linkedTransactionIds: string[];
  status: "planned" | "partial" | "paid" | "overdue" | "cancelled";
  generatedFromTermsVersion?: string;
};
/** Contractual account settings only. Identity, balance and type remain outside temporal patches. */
export type AccountTerms = {
  annualRate?: number;
  interestFrequency?: InterestFrequency;
  capitalization?: InterestCapitalization;
  creditLimit?: number;
  paymentAccountId?: string;
  paymentDate?: string;
  nextPaymentDate?: string;
  minimumPayment?: number;
  minimumBalance?: number;
  interestPayoutAccountId?: string;
  startDate?: string;
  endDate?: string;
  note?: string;
  creditCard?: CreditCardTerms;
  gracePeriodRules?: GracePeriodRule[];
  withdrawalLimitRules?: WithdrawalLimitRule[];
  loan?: LoanTerms;
  installment?: InstallmentTerms;
  creditStatus?: CreditProductStatus;
  closedAt?: string;
  deposit?: DepositTerms;
  savings?: SavingsTerms;
};
export type AccountTermsPatch = Partial<AccountTerms>;
export type AccountTermsChangeStatus = "active" | "scheduled" | "cancelled";
export type AccountTermsChange = {
  id: string;
  accountId: string;
  effectiveFrom: string;
  createdAt: string;
  updatedAt?: string;
  patch: AccountTermsPatch;
  /** Explicit clear keeps an empty UI input unambiguously meaning "do not change". */
  clear?: Array<keyof AccountTerms>;
  source: "user" | "import" | "system";
  status: AccountTermsChangeStatus;
  note?: string;
};
export type ForecastRepeat = "once" | "weekly" | "monthly" | "yearly";
export type FinancialProductType = "loan" | "deposit";
export type InterestFrequency = "daily" | "monthly" | "yearly";
export type InterestCapitalization = "capitalized" | "simple";
export type PortfolioAssetType = "stock" | "bond" | "crypto" | "currency" | "metal";
export type InvestmentAssetStatus = "open" | "sold";
export type FinancialRecordStatus = "active" | "cancelled" | "archived" | "deleted" | "refunded";
export type ChatMessage = { id:string;author:"user"|"system";text:string;status?:"success"|"error";createdAt?:string;kind?:"text"|"voice"|"image"|"scenario"|"operation"|"system";voice?:{durationSeconds:number;transcript?:string;audioUrl?:string};attachment?:{id:string;name:string;mimeType:string} };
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
  baseKind?: AccountBaseKind;
  accountTypeDefinitionId?: string;
  purpose?: AccountPurpose;
  subtype?: AccountSubtype;
  currency: string;
  initialBalance: number;
  icon: string;
  comment?: string;
  /** Existing account fields are the base contractual terms; later versions are stored separately. */
  baseTerms?: AccountTerms;
  termsChanges?: AccountTermsChange[];
  customFieldValues?: Record<string, unknown>;
  archived?: boolean;
  archivedAt?: string;
  /** Product lifecycle is reversible until permanent deletion. */
  recordStatus?: FinancialRecordStatus;
  deactivatedTransactionStates?: Array<{id:string;recordStatus?:FinancialRecordStatus;cancellation?:CancellationInfo}>;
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
  /** A child can be folded into its nearest visible parent in analytics only. */
  showSeparatelyInAnalytics?: boolean;
  icon: string;
  expenseKind?: "fixed" | "variable";
  color?: string;
  order?: number;
  archived?: boolean;
  importBatchId?: string;
};

export type CategorizationRule = {
  id:string;
  name:string;
  /** Kept for saved legacy rules and deterministic user-selected conflict resolution. */
  priority:number;
  enabled:boolean;
  categoryId:string;
  text?:string;
  recipient?:string;
  minAmount?:number;
  maxAmount?:number;
  accountId?:string;
  currency?:string;
  transactionType?:"income"|"expense"|"transfer";
  operator?:"contains"|"equals"|"startsWith"|"endsWith"|"notContains";
  /** Additional human-readable title/recipient conditions. Legacy rules behave as "all". */
  textConditions?: Array<{text:string;operator?:"contains"|"equals"|"startsWith"|"endsWith"|"notContains"}>;
  matchMode?:"all"|"any";
};
export type UserFinancialEvent = { id:string; name:string; date:string; description?:string; categoryId?:string; status:"active"|"archived"; createdAt:string };
export type FinancialEvent = { id:string; sourceType:"credit_payment"|"installment_payment"|"grace_period_end"|"deposit_maturity"|"interest_payout"|"rate_change"|"withdrawal_limit_reset"|"account_condition"|"manual"; sourceId:string; date:string; amount?:Money; title:string; description?:string; status:"upcoming"|"due"|"completed"|"overdue"|"cancelled"; deduplicationKey:string; generated:boolean };
export type ReviewOption = { id:string; label:string };
export type ReviewItem = { id:string; type:"account_type"|"archive_status"|"category_icon"|"currency_rate"|"deleted_reference"|"duplicate_source_rows"|"terms_conflict"|"calculation_mismatch"; entityId?:string; importBatchId?:string; severity:"info"|"warning"|"critical"; title:string; description:string; options?:ReviewOption[]; status:"pending"|"resolved"|"ignored"; createdAt:string; resolvedAt?:string; resolution?:string };
export type NotificationPreferences = { enabled:boolean; daysBefore:number[]; onDueDate:boolean; onOverdue:boolean; onRateChange:boolean; onGraceEnd:boolean; onLimitThreshold:boolean; onInsufficientFunds:boolean };
export type InAppNotification = { id:string; eventId:string; date:string; title:string; description?:string; severity:"info"|"warning"|"critical"; deduplicationKey:string; read:boolean };
export type EventAccountingMode = "as_event"|"by_operations";

export type ChangeDigestType = "new_operations"|"balance_change"|"account_change"|"rate_change"|"payment_due"|"payment_overdue"|"grace_period"|"import_completed"|"drafts_pending"|"review_required"|"budget_deviation"|"subscription_detected"|"forecast_risk";
export type ChangeDigestItem = { id:string; type:ChangeDigestType; entityId?:string; title:string; description:string; occurredAt:string; severity:"info"|"warning"|"critical"; amount?:number; currency?:string; actionUrl?:string; deduplicationKey:string };
export type ChangeDigestPreferences = { minimumAmount:number; showRegularOperations:boolean; importantOnly:boolean; hiddenAccountIds:string[] };

export type OperationDraftSource = "manual"|"cash_chat"|"receipt"|"screenshot"|"import"|"system";
export type OperationDraftType = "expense"|"income"|"transfer"|"reimbursement"|"investment"|"debt_payment";
export type OperationDraftStatus = "incomplete"|"needs_review"|"ready"|"converted"|"discarded";
export type DraftMissingField = "operationType"|"amount"|"currency"|"date"|"sourceAccountId"|"destinationAccountId"|"destinationAmount"|"exchangeRate"|"assetType"|"quantity"|"unitPrice";
export type DraftWarning = { code:"possible_duplicate"|"missing_exchange_rate"|"low_confidence"|"data_conflict"|"import_ambiguity"; message:string; severity:"info"|"warning"|"critical" };
export type OperationDraft = {
  id:string;
  source:OperationDraftSource;
  operationType?:OperationDraftType;
  status:OperationDraftStatus;
  rawText?:string;
  rawPayload?:unknown;
  amount?:number;
  currency?:string;
  date?:string;
  sourceAccountId?:string;
  destinationAccountId?:string;
  destinationAmount?:number;
  destinationCurrency?:string;
  /** Explicit conversion to the base currency. Never inferred as 1 for foreign currency. */
  baseExchangeRate?:number;
  destinationBaseExchangeRate?:number;
  categoryId?:string;
  merchant?:string;
  description?:string;
  assetType?:PortfolioAssetType;
  quantity?:number;
  unitPrice?:number;
  sourceReference?:string;
  importRowId?:string;
  missingFields:DraftMissingField[];
  warnings:DraftWarning[];
  confidence?:{operationType?:number;amount?:number;account?:number;category?:number;date?:number};
  createdAt:string;
  updatedAt:string;
  convertedOperationId?:string;
};

export type FinancialGoal = {
  id: string;
  name: string;
  targetAmount: number;
  accountId: string;
  currentAmount?: number;
  manualSavedAmount?: number;
  monthlyContribution?: number;
  targetDate?: string;
  expectedReturn?: number;
  inflationRate?: number;
  priority?: "high"|"medium"|"low";
  linkedAccountIds?: string[];
  linkedTransactionIds?: string[];
};

export type ScenarioAssumptionType="salary_change"|"new_credit"|"purchase"|"expense_change"|"monthly_investment"|"exchange_rate"|"deposit_withdrawal";
/** Legacy dashboard scenario. Kept readable for existing backups. */
export type LegacyScenarioAssumption={id:string;type:ScenarioAssumptionType;amount:number;monthly?:boolean;categoryId?:string;currency?:string;description?:string};
export type Scenario={id:string;name:string;kind:"custom"|"optimistic"|"conservative";assumptions:LegacyScenarioAssumption[];createdAt:string};

export type FinancialScenarioType="new_loan"|"early_repayment"|"large_purchase"|"income_change"|"expense_change"|"subscription_cancel"|"deposit_withdrawal"|"savings_change"|"custom";
export type FinancialScenarioStatus="draft"|"calculated"|"saved"|"discarded";
export type FinancialScenarioPaymentType="annuity"|"differentiated";
export type ScenarioInput={
  rawText:string;
  amount?:number;
  currency?:string;
  termMonths?:number;
  annualRate?:number;
  startDate?:string;
  paymentType?:FinancialScenarioPaymentType;
  commission?:number;
  /** Whether `commission` is a fixed amount in `currency` or a percentage of borrowed principal. */
  commissionType?:"fixed"|"percent";
  upfrontPayment?:number;
  monthlyPayment?:number;
  extraMonthlyPayment?:number;
  monthlyChange?:number;
  sourceAccountId?:string;
  /** User wording such as "from savings" when it cannot be resolved to a concrete account id. */
  fundingSource?:string;
  horizonMonths?:number;
};
export type ScenarioAssumption={id:string;key:string;label:string;value:string|number|boolean;source:"user"|"baseline"|"default";reason:string;confidence?:number};
export type ScenarioBaselineBalance={accountId:string;name:string;currency:string;amount:number;baseAmount?:number;included:boolean;reason?:string};
export type ScenarioBaselineCashFlow={id:string;date:string;type:"income"|"expense"|"credit_payment";amount:number;title:string;sourceId:string;accountId?:string;sourceType?:"forecast"|"subscription"|"credit_account"|"credit_product"|"future_operation"|"historical_estimate";estimated?:boolean};
export type ScenarioBaselineDebt={id:string;sourceType:"account"|"product";name:string;currency:string;outstandingPrincipal:number;baseOutstandingPrincipal?:number;annualRate?:number;paymentType?:FinancialScenarioPaymentType|"manual";remainingTermMonths?:number;nextPaymentDate?:string;monthlyPayment?:number;dataComplete:boolean};
export type ScenarioDataQuality={level:"high"|"medium"|"low";score:number;missing:string[];warnings:string[];estimated:boolean};
export type ScenarioBaseline={
  capturedAt:string;
  asOfDate:string;
  horizonMonths:number;
  baseCurrency:string;
  availableBalance:number;
  reserveBalance:number;
  spendableBalance:number;
  monthlyPlannedIncome:number;
  monthlyMandatoryExpenses:number;
  monthlyCreditPayments:number;
  monthlySubscriptions:number;
  existingDebt:number;
  balances:ScenarioBaselineBalance[];
  cashFlows:ScenarioBaselineCashFlow[];
  debts?:ScenarioBaselineDebt[];
  exchangeRates:ExchangeRate[];
  quality:ScenarioDataQuality;
};
export type ScenarioProjectionPoint={date:string;baselineBalance:number;scenarioBalance:number};
export type ScenarioPaymentPoint={date:string;payment:number;principal:number;interest:number;remainingPrincipal:number};
export type ScenarioResult={
  currency:string;
  /** Currency in which the user entered scenario amounts. */
  inputCurrency?:string;
  /** Scenario amount converted to `currency` at the scenario start date. */
  scenarioAmount?:number;
  /** Borrowed principal after an upfront payment, converted to `currency`. */
  scenarioPrincipal?:number;
  monthlyPayment?:number;
  firstPayment?:number;
  lastPayment?:number;
  totalPayments?:number;
  overpayment?:number;
  endDate?:string;
  debtLoadBefore?:number;
  debtLoadAfter?:number;
  safeSpendingBefore:number;
  safeSpendingAfter:number;
  freeCashBefore:number;
  freeCashAfter:number;
  minimumForecastBalance:number;
  baselineMinimumForecastBalance?:number;
  firstCashGapDate?:string;
  cashGapAmount:number;
  projection:ScenarioProjectionPoint[];
  paymentSchedule?:ScenarioPaymentPoint[];
  risks:string[];
  saferConditions:string[];
  missingData:string[];
  formula:string;
  precisionNote:string;
};
export type FinancialScenario={id:string;type:FinancialScenarioType;status:FinancialScenarioStatus;input:ScenarioInput;assumptions:ScenarioAssumption[];baselineSnapshot:ScenarioBaseline;result?:ScenarioResult;createdAt:string;updatedAt:string};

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
  /**
   * Compensation keeps the analytical equivalent separate from the actual
   * money received by an account. `amount`/`parts` remain the source of truth
   * for the physical ledger movement; this metadata makes a cross-currency
   * reimbursement explainable after reload.
   */
  compensation?: CompensationDetails;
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
  /** Stable fingerprint shared by operations created from one confirmed receipt. */
  receiptFingerprint?: string;
  /** Versioned, OCR-text-independent identity for semantic receipt duplicate checks. */
  receiptFingerprintV2?: string;
  /** SHA-256 of the uploaded source bytes; never contains the receipt itself. */
  receiptSourceHash?: string;
  receiptGroupId?: string;
  /** Set explicitly by the user/importer; never inferred from arbitrary expenses. */
  cashWithdrawal?: boolean;
  plannedPaymentId?: string;
  interestAccrualId?: string;
};

export type CompensationDetails = {
  /** Amount reducing the linked expense, expressed in the app base currency. */
  expenseEquivalent: number;
  expenseCurrency: string;
  /** Actual amount credited to the destination account. */
  receivedAmount: number;
  receivedCurrency: string;
  /** Explicit quote: one `toCurrency` equals `rate` units of `fromCurrency`. */
  rate?: { fromCurrency: string; toCurrency: string; value: number };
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
  /** Original amount currency. Missing only on legacy forecasts, where account currency is used. */
  currency?: string;
  accountId: string;
  categoryId?: string;
  startDate: string;
  endDate?: string;
  comment?: string;
  isSubscription?: boolean;
  subscriptionStatus?: "active" | "paused" | "cancelled";
  previousAmount?: number;
  occurrenceActions?: ForecastOccurrenceAction[];
  /** Per-occurrence edits never replace the recurring rule or other occurrences. */
  occurrenceOverrides?: ForecastOccurrenceOverride[];
  /** A versioned rule change takes effect from its occurrence date onward. */
  changes?: ForecastChange[];
};

export type ForecastOccurrenceAction = { id:string; occurrenceDate:string; action:"completed"|"skipped"|"postponed"; actualAmount?:number; actualDate?:string; transactionId?:string; createdAt:string };
export type ForecastOccurrencePatch = Partial<Pick<Forecast,"type"|"amount"|"currency"|"accountId"|"categoryId"|"comment">> & {date?:string};
export type ForecastOccurrenceOverride = {id:string;occurrenceDate:string;patch:ForecastOccurrencePatch;updatedAt:string};
export type ForecastChange = {id:string;effectiveFrom:string;patch:ForecastOccurrencePatch;updatedAt:string};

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
  /** Transaction states captured when a product is soft-deleted, for atomic restore. */
  deactivatedTransactionStates?: Array<{id:string;recordStatus?:FinancialRecordStatus;cancellation?:CancellationInfo}>;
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
  updatedAt?: string;
  patch: ProductTermsPatch;
  source: "user" | "import" | "system";
  status?: "active" | "scheduled" | "cancelled";
  cancelledAt?: string;
};

export type FinancialProductEvent = {
  id: string;
  type: "deposit_contribution" | "deposit_interest" | "loan_payment" | "early_repayment" | "loan_interest";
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
  stateSchemaVersion?: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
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
  financialScenarios?: FinancialScenario[];
  chatMessages?: ChatMessage[];
  chatDefaults?: ChatDefaults;
  events?: UserFinancialEvent[];
  eventAccountingMode?: EventAccountingMode;
  dashboardSections?:DashboardSection[];
  calendarSettings?:CalendarSettings;
  importBatches?: ImportBatchRecord[];
  localPatterns?: LocalUserPattern[];
  categoryLearning?: CategoryLearningRule[];
  aiSettings?: AiSettings;
  reviewItems?: ReviewItem[];
  notificationPreferences?: NotificationPreferences;
  productNotificationPreferences?: Record<string,Partial<NotificationPreferences>>;
  operationDrafts?: OperationDraft[];
  draftReminderDays?: 1 | 3 | null;
  lastDigestViewedAt?: string;
  lastActiveAt?: string;
  seenDigestItemIds?: string[];
  /** Read digest entries remain visible for seven days; unread entries never expire by age. */
  digestReadAt?: Record<string,string>;
  changeDigestPreferences?: ChangeDigestPreferences;
  /** Number of recent operations shown in an account card. */
  accountRecentOperationsLimit?: number;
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
  warnings?: string[];
  affectedEntityIds?: string[];
  reviewItemIds?: string[];
  diff?: { newOperations:number; duplicates:number; changedSnapshots:number; newAccounts:number; missingReferences:number; adjustments:number; newCategories:number };
};

export type AuditAction = "create" | "update" | "archive" | "restore" | "delete" | "cancel" | "refund" | "import";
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
