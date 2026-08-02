import type { Account, AccountType, Category, CategoryLearningRule, DecisionConfidence, ExchangeRate, FinanceState, FinancialProduct, ImportPerformanceMetrics, ImportReconciliationReport, InvestmentAsset, Transaction } from "../lib/types";

export type ImportFileFormat = "csv" | "tsv" | "json" | "xlsx" | "unknown";
export type ImportEntityKind = "account" | "transaction" | "transfer" | "category" | "loan" | "deposit" | "investment" | "exchangeRate";
export type ImportCandidateStatus = "ready" | "needsReview" | "duplicate" | "skipped" | "error";
export type ImportIssueClass = "autoFixed" | "suggested" | "ambiguous" | "critical";
export type ImportIssueGroup = "accounts" | "categories" | "amounts" | "dates" | "transfers" | "duplicates" | "other";
export type ImportField = "entity" | "date" | "amount" | "currency" | "account" | "destinationAccount" | "category" | "icon" | "type" | "title" | "comment" | "accountType" | "balance" | "productType" | "interestRate" | "interestFrequency" | "capitalization" | "startDate" | "endDate" | "assetType" | "assetName" | "quantity" | "unitPrice" | "commission" | "rateToRub" | "allocations" | "payments";
export type ImportColumnMapping = Partial<Record<ImportField,string>>;

export type ImportFileInput = { name:string; mimeType?:string; text:string };
export type ParsedImportRow = { index:number; values:Record<string,unknown> };
export type ParsedImportFile = { fileName:string; fileHash:string; format:ImportFileFormat; headers:string[]; rows:ParsedImportRow[]; errors:string[] };
export type ImportCorrection = {id:string;rowIndexes:number[];field:string;before?:string;after?:string;reason:string;count:number};
export type NormalizedImportFile = ParsedImportFile & { rows:ParsedImportRow[];rawRows:ParsedImportRow[];corrections:ImportCorrection[];skippedRows:Array<{rowIndex:number;reason:string}> };

export type ImportQuestionOption = {value:string;label:string;description?:string;recommended?:boolean;valid:true};
export type ImportQuestionContext = {
  rowIndex:number;
  rawValues:Record<string,unknown>;
  transformedValues:Record<string,unknown>;
  neighborRows:Array<{rowIndex:number;values:Record<string,unknown>}>;
  sourceValue?:string;
  date?:string;
  description?:string;
  amount?:string;
  account?:string;
  currency?:string;
};

export type ImportQuestion = {
  id:string;
  rowIndexes:number[];
  field:string;
  prompt:string;
  explanation:string;
  group:ImportIssueGroup;
  issueClass:"suggested"|"ambiguous"|"critical";
  confidence:"high"|"medium"|"low";
  decision?:DecisionConfidence;
  reason:string;
  impact:string;
  context:ImportQuestionContext;
  options:ImportQuestionOption[];
  recommendation?:ImportQuestionOption;
  allowManual:true;
  allowSkip:true;
  allowDefer:true;
  applyScope?:"row"|"same_value"|"account"|"category"|"similar";
};
export type ImportAnswers = Record<string,string>;

type CandidateBase = { id:string; rowIndex:number; status:ImportCandidateStatus; issues:string[]; confidence:number; issueClass?:ImportIssueClass };
export type ImportCandidate =
  | (CandidateBase & { kind:"account"; entity:Account })
  | (CandidateBase & { kind:"category"; entity:Category })
  | (CandidateBase & { kind:"transaction"|"transfer"; entity:Transaction })
  | (CandidateBase & { kind:"loan"|"deposit"; entity:FinancialProduct })
  | (CandidateBase & { kind:"investment"; entity:InvestmentAsset })
  | (CandidateBase & { kind:"exchangeRate"; entity:ExchangeRate });

export type SmartImportPreview = {
  batchId:string;
  fileName:string;
  fileHash:string;
  format:ImportFileFormat;
  headers:string[];
  mapping:ImportColumnMapping;
  candidates:ImportCandidate[];
  questions:ImportQuestion[];
  corrections:ImportCorrection[];
  errors:string[];
  sourceRows:number;
  readyRows:number;
  skippedRows:number;
  issueSummary:Record<ImportIssueClass,number>;
  canCommit:boolean;
  categoryLearning?:CategoryLearningRule[];
  performance?:ImportPerformanceMetrics;
  reconciliation?:ImportReconciliationReport;
};

export type ImportCommitReport = {
  batchId:string;
  created:Record<ImportEntityKind,number>;
  duplicates:number;
  skippedNeedsReview:number;
  errors:string[];
};
export type ImportCommitResult = { ok:true; state:FinanceState; report:ImportCommitReport; backupKey:string } | { ok:false; state:FinanceState; errors:string[] };
export type ImportRollbackResult = { ok:true; state:FinanceState; batchId:string } | { ok:false; state:FinanceState; error:string };

export type ImportMapperRequest = { headers:string[]; sampleRows:Array<Record<string,unknown>>; knownFields:ImportField[] };
export type ImportMapperResponse = { mapping:ImportColumnMapping; confidence:number };
export type ImportPreparationOptions = { mapping?:ImportColumnMapping; answers?:ImportAnswers; provider?:AiImportStructureProvider; batchId?:string; fileReadMs?:number; maxUiDelayMs?:number };

export interface ImportParser { parse(input:ImportFileInput):ParsedImportFile }
export interface ImportNormalizer { normalize(file:ParsedImportFile):NormalizedImportFile }
export interface ImportMapper { map(file:NormalizedImportFile,provider?:AiImportStructureProvider):Promise<ImportMapperResponse> }
export interface ImportValidator { validate(file:NormalizedImportFile,mapping:ImportColumnMapping,state:FinanceState,batchId:string,answers:ImportAnswers):Omit<SmartImportPreview,"mapping"|"headers"|"format"|"fileName"|"fileHash"|"sourceRows"|"batchId"> }
export interface DuplicateDetector { mark(candidates:ImportCandidate[],state:FinanceState):ImportCandidate[] }
export interface ImportCommitService { commit(state:FinanceState,preview:SmartImportPreview,now?:Date):ImportCommitResult }
export interface ImportRollbackService { rollback(state:FinanceState,batchId:string,now?:Date):ImportRollbackResult }
export interface AiImportStructureProvider { mapImportStructure(request:ImportMapperRequest):Promise<unknown> }

export const ACCOUNT_TYPE_OPTIONS:Array<{value:AccountType;label:string;description:string;valid:true}>=[
  {value:"cash",label:"Наличные",description:"Кошелёк или касса",valid:true},
  {value:"debit_card",label:"Дебетовая карта",description:"Покупки и переводы в пределах остатка",valid:true},
  {value:"bank_account",label:"Банковский счёт или карта",description:"Точный подтип можно уточнить позже",valid:true},
  {value:"savings_account",label:"Накопительный счёт",description:"Свободные пополнения и снятия",valid:true},
  {value:"deposit",label:"Вклад",description:"Ставка и фиксированный срок",valid:true},
  {value:"credit_card",label:"Кредитная карта",description:"Кредитный лимит и минимальный платёж",valid:true},
  {value:"loan",label:"Кредит или другой долг",description:"Обязательство с платежами",valid:true},
  {value:"brokerage",label:"Брокерский счёт",description:"Акции, облигации и фонды",valid:true},
  {value:"crypto_wallet",label:"Криптокошелёк",description:"Криптовалюты и токены",valid:true},
  {value:"electronic_wallet",label:"Электронный кошелёк",description:"ЮMoney, PayPal или другой сервис",valid:true},
  {value:"other",label:"Другой",description:"Тип можно уточнить позже",valid:true}
];
