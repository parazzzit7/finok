import { validateAiImportMapping } from "./aiProvider";
import type { AiImportStructureProvider, ImportColumnMapping, ImportField, ImportMapper, ImportMapperResponse, NormalizedImportFile } from "../types/import";

export const IMPORT_FIELDS:ImportField[]=["entity","date","amount","currency","account","destinationAccount","category","icon","type","title","comment","accountType","balance","productType","interestRate","interestFrequency","capitalization","startDate","endDate","assetType","assetName","quantity","unitPrice","commission","rateToRub","allocations","payments"];

const ALIASES:Record<ImportField,RegExp>={
  entity:/^_?entity$|сущност|раздел|record kind/,
  date:/^date$|дата|operation date|дата операции/,
  amount:/^amount$|сумм|value|итого|total|principal|основн.*сумм/,
  currency:/^currency$|валют|curr|iso/,
  account:/^account$|сч[её]т$|card|кошел|source account|сч[её]т списания/,
  destinationAccount:/destination|to account|сч[её]т зачисления|сч[её]т назначения|получател/,
  category:/^category$|катег|статья/,
  icon:/^icon$|иконк|эмодзи|emoji/,
  type:/^type$|^тип$|тип операции|operation type|вид операции|направлен/,
  title:/^title$|^name$|назван|merchant|магазин|получатель|описан/,
  comment:/comment|коммент|note|примечан/,
  accountType:/account type|тип сч[её]та|вид сч[её]та/,
  balance:/balance|остаток|начальн.*баланс/,
  productType:/product type|тип продукт|кредит.*вклад/,
  interestRate:/interest rate|annual rate|ставк|процент/,
  interestFrequency:/interest frequency|начислен|периодичн.*процент/,
  capitalization:/capitalization|капитализац/,
  startDate:/start date|дата начала|открыт/,
  endDate:/end date|дата оконч|закрыт|срок до/,
  assetType:/asset type|тип актив/,
  assetName:/asset name|актив|тикер|instrument/,
  quantity:/quantity|количеств|qty/,
  unitPrice:/unit price|цена за|price/,
  commission:/commission|комисси|fee/,
  rateToRub:/rate to rub|курс.*руб|rate|курс/,
  allocations:/allocations|распределен.*катег|части покупки/,
  payments:/payments|источник.*оплат|части оплаты|счета оплаты/
};

export class DefaultImportMapper implements ImportMapper {
  async map(file:NormalizedImportFile,provider?:AiImportStructureProvider):Promise<ImportMapperResponse>{
    const local=suggestColumnMapping(file.headers);const required=Boolean(local.mapping.date&&local.mapping.amount&&local.mapping.account);const confidence=Math.min(1,(Object.keys(local.mapping).length/6)+(required?0.45:0));
    if((required||file.format==="json")&&confidence>=.55)return{mapping:local.mapping,confidence};
    if(provider){const raw=await provider.mapImportStructure({headers:file.headers,sampleRows:file.rows.slice(0,5).map(row=>row.values),knownFields:IMPORT_FIELDS});const ai=validateAiImportMapping(raw,file.headers,IMPORT_FIELDS);if(ai&&ai.confidence>confidence)return ai}
    return{mapping:local.mapping,confidence};
  }
}

export function suggestColumnMapping(headers:string[]):ImportMapperResponse{
  const mapping:ImportColumnMapping={};for(const header of headers){const normalized=normalize(header);for(const field of IMPORT_FIELDS){if(mapping[field])continue;if(ALIASES[field].test(normalized)){mapping[field]=header;break}}}
  if(headers.includes("_entity"))mapping.entity="_entity";
  return{mapping,confidence:Math.min(1,Object.keys(mapping).length/8)};
}

function normalize(value:string){return value.trim().replace(/([a-z])([A-Z])/g,"$1 $2").toLocaleLowerCase("ru-RU").replace(/[_-]+/g," ")}
