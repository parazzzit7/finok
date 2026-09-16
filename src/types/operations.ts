import { Account, Category, CategorySource, InvestmentAsset, PortfolioAssetType, Transaction } from "../lib/types";

export type PendingPaymentPart = {
  accountId?: string;
  accountName: string;
  amount: number;
  currency?: string;
};

export type OperationIntent =
  | "expense"
  | "income"
  | "reimbursement"
  | "transfer"
  | "investment_buy"
  | "investment_sell"
  | "crypto_buy"
  | "crypto_sell"
  | "currency_buy"
  | "cash_deposit"
  | "cash_withdrawal"
  | "debt"
  | "refund" | "dividend" | "coupon" | "tax" | "loan_repayment" | "deposit_contribution" | "adjustment";

export type PendingOperationStatus = "collecting_fields" | "awaiting_confirmation" | "completed" | "cancelled";

export type ChatOperationType =
  | "expense"
  | "income"
  | "reimbursement"
  | "transfer"
  | "investment_buy"
  | "investment_sell"
  | "currency_buy"
  | "cash_deposit"
  | "cash_withdrawal"
  | "debt";

export type ChatAssetType = "cryptocurrency" | "stock" | "bond" | "fund" | "other";

export type PendingOperationFields = {
  operationDate?: string;
  amount?: number;
  currency?: string;
  paymentCurrency?: string;
  accountName?: string;
  accountId?: string;
  destinationAccountName?: string;
  destinationAccountId?: string;
  categoryName?: string;
  categoryId?: string;
  assetType?: ChatAssetType;
  portfolioAssetType?: PortfolioAssetType;
  assetName?: string;
  assetSymbol?: string;
  assetId?: string;
  quantity?: number;
  unitPrice?: number;
  totalAmount?: number;
  feeAmount?: number;
  feeCurrency?: string;
  comment?: string;
  linkedExpenseId?:string;
  receiptFingerprint?: string;
  receiptFingerprintV2?: string;
  receiptSourceHash?: string;
  receiptGroupId?: string;
  /** Multiple physical account debits for one logical operation. */
  paymentParts?: PendingPaymentPart[];
};

export type PendingOperation = {
  id: string;
  intent: OperationIntent;
  operationType: ChatOperationType;
  fields: PendingOperationFields;
  missingFields: string[];
  status: PendingOperationStatus;
  createdAt: string;
  updatedAt: string;
  idempotencyKey: string;
  /** A rule may suggest a category, but an explicit user choice must always win. */
  categorySource?: CategorySource;
};

export type ChatParseResult = {
  action:
    | "create_pending_operation"
    | "update_pending_operation"
    | "request_missing_fields"
    | "request_confirmation"
    | "confirm_operation"
    | "cancel_operation"
    | "start_new_operation";
  intent?: OperationIntent;
  extractedFields: {
    operationDate?: string;
    amount?: number;
    currency?: string;
    accountName?: string;
    destinationAccountName?: string;
    categoryName?: string;
    assetType?: ChatAssetType;
    assetName?: string;
    assetSymbol?: string;
    quantity?: number;
    unitPrice?: number;
    totalAmount?: number;
    feeAmount?: number;
    feeCurrency?: string;
    comment?: string;
    paymentParts?: PendingPaymentPart[];
  };
  correctedFields?: Record<string, unknown>;
  explicitlyMentionedFields: string[];
  confidence: Record<string, number>;
};

export type ChatContext = {
  accounts: Account[];
  categories: Category[];
  categoryLearning?: import("../lib/types").CategoryLearningRule[];
  knownAssets: InvestmentAsset[];
  currentDate: Date;
  timeZone: string;
  defaultAccountId?: string;
  defaultCurrency?: string;
};

export type OperationCommitActions = {
  addTransaction: (tx: Omit<Transaction, "id">) => string | {ok:boolean;error?:string};
  addInvestmentAsset: (asset: Omit<InvestmentAsset, "id" | "status">) => string;
  sellInvestmentAsset?: (id:string,sale:{saleAmount:number;saleCommission:number;saleCurrency:string;saleCommissionCurrency:string;saleExchangeRate:number;saleCommissionExchangeRate:number;saleAccountExchangeRate:number;saleAccountAmount:number;saleBaseAmount:number;saleAccountId:string;saleDate:string;saleComment?:string;saleQuantity?:number})=>void;
};
