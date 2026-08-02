import type { FinanceState } from "../lib/types";
import type { ImportFileInput, ImportPreparationOptions, SmartImportPreview } from "../types/import";
import { DefaultDuplicateDetector } from "./duplicateDetector";
import { DefaultImportMapper } from "./importMapper";
import { DefaultImportNormalizer } from "./importNormalizer";
import { DefaultImportParser } from "./importParser";
import { DefaultImportValidator } from "./importValidator";
import { LocalAiProvider } from "./aiProvider";
import { IMPORT_FIELDS } from "./importMapper";
import type { ImportColumnMapping, ImportField } from "../types/import";
import { buildImportReconciliation } from "./importReportService";

export async function prepareSmartImport(input:ImportFileInput,state:FinanceState,options:ImportPreparationOptions={}):Promise<SmartImportPreview>{
  const started=clock();const memoryBefore=memory();const parser=new DefaultImportParser();const normalizer=new DefaultImportNormalizer();const mapper=new DefaultImportMapper();const validator=new DefaultImportValidator();const duplicates=new DefaultDuplicateDetector();const parseStarted=clock();const parsed=parser.parse(input);const parseMs=elapsed(parseStarted);const modelStarted=clock();const normalized=normalizer.normalize(parsed);const mapped=options.mapping?{mapping:options.mapping,confidence:1}:await mapper.map(normalized,options.provider??new LocalAiProvider());const mapping=options.mapping??{...mapped.mapping,...rememberedMapping(normalized.headers,state)};const batchId=options.batchId??`smart-${parsed.fileHash}-${Date.now().toString(36)}`;const validated=validator.validate(normalized,mapping,state,batchId,options.answers??{});const candidates=duplicates.mark(validated.candidates,state);const duplicateCount=candidates.filter(item=>item.status==="duplicate").length;const base={batchId,fileName:parsed.fileName,fileHash:parsed.fileHash,format:parsed.format,headers:normalized.headers,mapping,candidates,questions:validated.questions,corrections:validated.corrections,errors:validated.errors,sourceRows:parsed.rows.length,readyRows:new Set(candidates.filter(item=>item.status==="ready").map(item=>item.rowIndex)).size,skippedRows:validated.skippedRows,issueSummary:{...validated.issueSummary,ambiguous:validated.issueSummary.ambiguous+duplicateCount},canCommit:validated.canCommit&&candidates.some(item=>item.status==="ready"),categoryLearning:validated.categoryLearning} satisfies Omit<SmartImportPreview,"reconciliation"|"performance">;const modelMs=elapsed(modelStarted);const reconciliationStarted=clock();const reconciliation=buildImportReconciliation(base);const reconciliationMs=elapsed(reconciliationStarted);const memoryAfter=memory();const performance={fileReadMs:options.fileReadMs??0,parseMs,modelMs,reconciliationMs,writeMs:0,totalMs:elapsed(started)+(options.fileReadMs??0),...(memoryBefore!==undefined?{memoryBeforeBytes:memoryBefore}:{}),...(memoryAfter!==undefined?{memoryAfterBytes:memoryAfter}:{}),...(memoryBefore!==undefined&&memoryAfter!==undefined?{memoryDeltaBytes:memoryAfter-memoryBefore}:{}),...(options.maxUiDelayMs!==undefined?{maxUiDelayMs:options.maxUiDelayMs}:{})};return{...base,reconciliation,performance};
}

function rememberedMapping(headers:string[],state:FinanceState):ImportColumnMapping{
  const fields=new Set<string>(IMPORT_FIELDS);const patterns=new Map((state.localPatterns??[]).filter(item=>item.kind==="import_mapping").map(item=>[item.key,item.value]));const mapping:ImportColumnMapping={};
  for(const header of headers){const field=patterns.get(normalize(header));if(field&&fields.has(field))mapping[field as ImportField]=header}return mapping;
}
function normalize(value:string){return value.trim().replace(/([a-z])([A-Z])/g,"$1 $2").toLocaleLowerCase("ru-RU").replace(/[_-]+/g," ")}
function clock(){return typeof performance!=="undefined"?performance.now():Date.now()}
function elapsed(start:number){return Math.max(0,clock()-start)}
function memory(){const value=(globalThis.performance as Performance&{memory?:{usedJSHeapSize:number}}|undefined)?.memory?.usedJSHeapSize;return Number.isFinite(value)?value:undefined}
