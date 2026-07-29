import type { Account, AccountType, Category, ExchangeRate, FinanceState, FinancialProduct, InvestmentAsset, Transaction } from "../lib/types";

export type ImportFileFormat = "csv" | "tsv" | "json" | "xlsx" | "unknown";
export type ImportEntityKind = "account" | "transaction" | "transfer" | "category" | "loan" | "deposit" | "investment" | "exchangeRate";
export type ImportCandidateStatus = "ready" | "needsReview" | "duplicate" | "error";
export type ImportField = "entity" | "date" | "amount" | "currency" | "account" | "destinationAccount" | "category" | "icon" | "type" | "title" | "comment" | "accountType" | "balance" | "productType" | "interestRate" | "interestFrequency" | "capitalization" | "startDate" | "endDate" | "assetType" | "assetName" | "quantity" | "unitPrice" | "commission" | "rateToRub" | "allocations" | "payments";
export type ImportColumnMapping = Partial<Record<ImportField,string>>;

export type ImportFileInput = { name:string; mimeType?:string; text:string };
export type ParsedImportRow = { index:number; values:Record<string,unknown> };
export type ParsedImportFile = { fileName:string; fileHash:string; format:ImportFileFormat; headers:string[]; rows:ParsedImportRow[]; errors:string[] };
export type NormalizedImportFile = ParsedImportFile & { rows:ParsedImportRow[] };

export type ImportQuestion = {
  id:string;
  rowIndexes:number[];
  field:string;
  prompt:string;
  explanation:string;
  options?:Array<{value:string;label:string}>;
};
export type ImportAnswers = Record<string,string>;

type CandidateBase = { id:string; rowIndex:number; status:ImportCandidateStatus; issues:string[]; confidence:number };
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
  errors:string[];
  sourceRows:number;
  canCommit:boolean;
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
export type ImportPreparationOptions = { mapping?:ImportColumnMapping; answers?:ImportAnswers; provider?:AiImportStructureProvider; batchId?:string };

export interface ImportParser { parse(input:ImportFileInput):ParsedImportFile }
export interface ImportNormalizer { normalize(file:ParsedImportFile):NormalizedImportFile }
export interface ImportMapper { map(file:NormalizedImportFile,provider?:AiImportStructureProvider):Promise<ImportMapperResponse> }
export interface ImportValidator { validate(file:NormalizedImportFile,mapping:ImportColumnMapping,state:FinanceState,batchId:string,answers:ImportAnswers):Omit<SmartImportPreview,"mapping"|"headers"|"format"|"fileName"|"fileHash"|"sourceRows"|"batchId"> }
export interface DuplicateDetector { mark(candidates:ImportCandidate[],state:FinanceState):ImportCandidate[] }
export interface ImportCommitService { commit(state:FinanceState,preview:SmartImportPreview,now?:Date):ImportCommitResult }
export interface ImportRollbackService { rollback(state:FinanceState,batchId:string,now?:Date):ImportRollbackResult }
export interface AiImportStructureProvider { mapImportStructure(request:ImportMapperRequest):Promise<unknown> }

export const ACCOUNT_TYPE_OPTIONS:Array<{value:AccountType;label:string}>=[
  {value:"cash",label:"Наличные"},{value:"debit",label:"Дебетовый"},{value:"credit",label:"Кредитный"},{value:"savings",label:"Накопительный"},{value:"deposit",label:"Вклад"},{value:"investment",label:"Инвестиционный"},{value:"other",label:"Другой"}
];
