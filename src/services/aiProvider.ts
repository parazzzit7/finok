import type { AiCapabilityTier } from "../lib/types";
import type { AiImportStructureProvider, ImportColumnMapping, ImportField, ImportMapperRequest, ImportMapperResponse } from "../types/import";

export type AiCapability = "chat" | "import_mapping" | "receipt" | "bank_screenshot" | "pattern_suggestion";
export type AiProviderContext = { tier:AiCapabilityTier; locale:string; timeZone:string };
export interface AiProvider extends AiImportStructureProvider {
  readonly id:string;
  readonly capabilities:ReadonlySet<AiCapability>;
  analyzeDocument?(input:{mimeType:string;base64:string},context:AiProviderContext):Promise<unknown>;
  parseChat?(input:{text:string},context:AiProviderContext):Promise<unknown>;
}

export const AI_IMPORT_MAPPING_SCHEMA={type:"object",additionalProperties:false,required:["mapping","confidence"],properties:{mapping:{type:"object",additionalProperties:{type:"string"}},confidence:{type:"number",minimum:0,maximum:1}}} as const;

export class LocalAiProvider implements AiProvider {
  readonly id="local";
  readonly capabilities=new Set<AiCapability>(["import_mapping","pattern_suggestion"]);
  async mapImportStructure(request:ImportMapperRequest):Promise<unknown>{
    const mapping:ImportColumnMapping={};const used=new Set<ImportField>();
    for(const header of request.headers){
      const values=request.sampleRows.map(row=>row[header]).filter(value=>value!==undefined&&value!==null&&String(value).trim());
      const strings=values.map(String);let field:ImportField|undefined;
      if(strings.length&&strings.every(value=>isDateLike(value)))field="date";
      else if(strings.length&&strings.every(value=>isMoneyLike(value)))field="amount";
      else if(strings.some(value=>/^(RUB|USD|EUR|GBP|CNY|₽|\$|€)$/i.test(value.trim())))field="currency";
      else if(strings.some(value=>/доход|расход|перевод|income|expense|transfer/i.test(value)))field="type";
      if(field&&!used.has(field)){mapping[field]=header;used.add(field)}
    }
    return{mapping,confidence:Object.keys(mapping).length?Math.min(.72,.25+Object.keys(mapping).length*.12):0};
  }
}

export class MockAiProvider implements AiProvider {
  readonly id="mock";
  readonly capabilities=new Set<AiCapability>(["import_mapping","receipt","bank_screenshot","chat"]);
  constructor(private readonly mapping:ImportMapperResponse|null=null){}
  async mapImportStructure(_request:ImportMapperRequest):Promise<unknown>{return this.mapping}
}

export function validateAiImportMapping(value:unknown,headers:string[],knownFields:ImportField[]):ImportMapperResponse|null{
  if(!isRecord(value)||!isRecord(value.mapping)||typeof value.confidence!=="number"||value.confidence<0||value.confidence>1)return null;
  const headerSet=new Set(headers);const fieldSet=new Set<string>(knownFields);const mapping:ImportColumnMapping={};
  for(const [field,column] of Object.entries(value.mapping)){
    if(!fieldSet.has(field)||typeof column!=="string"||!headerSet.has(column))return null;
    mapping[field as ImportField]=column;
  }
  return{mapping,confidence:value.confidence};
}

function isRecord(value:unknown):value is Record<string,unknown>{return typeof value==="object"&&value!==null&&!Array.isArray(value)}
function isDateLike(value:string){return /^\d{4}[-./]\d{1,2}[-./]\d{1,2}/.test(value.trim())||/^\d{1,2}[./-]\d{1,2}[./-]\d{4}/.test(value.trim())}
function isMoneyLike(value:string){const clean=value.replace(/[\s\u00A0₽$€]/g,"").replace(",",".");return clean!==""&&Number.isFinite(Number(clean))}
