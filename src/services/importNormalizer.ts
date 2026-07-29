import type { ImportCorrection, ImportNormalizer, NormalizedImportFile, ParsedImportFile, ParsedImportRow } from "../types/import";

type CorrectionAccumulator=Map<string,ImportCorrection>;

export class DefaultImportNormalizer implements ImportNormalizer {
  normalize(file:ParsedImportFile):NormalizedImportFile{
    const corrections:CorrectionAccumulator=new Map();
    const headers=file.headers.map((header,index)=>normalizeHeader(header,index,corrections));
    const skippedRows:Array<{rowIndex:number;reason:string}>=[];
    const rows:ParsedImportRow[]=[];

    for(const row of file.rows){
      const normalizedValues:Record<string,unknown>={};
      for(const [rawKey,rawValue] of Object.entries(row.values)){
        const header=normalizeHeaderValue(rawKey);
        normalizedValues[header]=normalizeValue(rawValue,header,row.index,corrections);
      }
      if(isEmptyRow(normalizedValues)){skippedRows.push({rowIndex:row.index,reason:"Пустая строка"});addCorrection(corrections,"technical:empty",row.index,"row",undefined,undefined,"Удалена пустая техническая строка");continue}
      if(isRepeatedHeader(headers,normalizedValues)){skippedRows.push({rowIndex:row.index,reason:"Повторный заголовок внутри файла"});addCorrection(corrections,"technical:header",row.index,"row",undefined,undefined,"Удалён повторный заголовок внутри таблицы");continue}
      if(isTotalRow(normalizedValues)){skippedRows.push({rowIndex:row.index,reason:"Строка итога"});addCorrection(corrections,"technical:total",row.index,"row",undefined,undefined,"Исключена техническая строка итога");continue}
      rows.push({index:row.index,values:normalizedValues});
    }

    return{...file,headers,rows,rawRows:file.rows,corrections:[...corrections.values()],skippedRows};
  }
}

function normalizeHeader(header:string,index:number,corrections:CorrectionAccumulator){
  const next=normalizeHeaderValue(header);
  if(next!==header)addCorrection(corrections,`header:${index}`,0,"header",header,next,"Очищено название колонки");
  return next;
}

function normalizeHeaderValue(value:string){return value.replace(/^\uFEFF/,"").trim().replace(/\s+/g," ")}

function normalizeValue(value:unknown,header:string,rowIndex:number,corrections:CorrectionAccumulator):unknown{
  if(Array.isArray(value))return value.map(item=>normalizeValue(item,header,rowIndex,corrections));
  if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value as Record<string,unknown>).map(([key,item])=>[key,normalizeValue(item,key,rowIndex,corrections)]));
  if(typeof value!=="string")return value;
  let next=value.replace(/^\uFEFF/,"").replace(/[\u00A0\u202F]/g," ").replace(/−/g,"-").trim().replace(/\s+/g," ");
  if(isCurrencyHeader(header))next=normalizeCurrency(next);
  if(isNumberHeader(header))next=normalizeNumber(next);
  if(isDateHeader(header))next=normalizeDate(next)??next;
  if(next!==value)addCorrection(corrections,`value:${normalizeKey(header)}`,rowIndex,header,value,next,correctionReason(header));
  return next;
}

function normalizeNumber(value:string){
  const negative=/^\s*[-(]/.test(value)||/\)\s*$/.test(value);
  let clean=value.replace(/[₽$€£¥]/g,"").replace(/[()]/g,"").replace(/\s+/g,"").replace(/,(?=\d{1,2}$)/,".");
  if(/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(clean))clean=clean.replace(/,/g,"");
  if(/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(clean))clean=clean.replace(/\./g,"").replace(",",".");
  if(negative&&!clean.startsWith("-"))clean=`-${clean}`;
  return clean;
}

function normalizeCurrency(value:string){const upper=value.toUpperCase().replace(/\.$/,"");const aliases:Record<string,string>={"₽":"RUB","РУБ":"RUB","RUR":"RUB","$":"USD","US$":"USD","€":"EUR","¥":"CNY"};return aliases[upper]??upper}
function normalizeDate(value:string){const iso=value.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);if(iso)return`${iso[1]}-${iso[2].padStart(2,"0")}-${iso[3].padStart(2,"0")}`;const ru=value.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?:\D|$)/);if(!ru)return;const year=ru[3].length===2?`20${ru[3]}`:ru[3];return`${year}-${ru[2].padStart(2,"0")}-${ru[1].padStart(2,"0")}`}
function isNumberHeader(header:string){return /сумм|amount|balance|остат|комисс|цен|price|rate|курс|колич|quantity|ставк|principal/i.test(header)}
function isCurrencyHeader(header:string){return /валют|currency|currencycode/i.test(header)}
function isDateHeader(header:string){return /дата|date|time/i.test(header)}
function normalizeKey(value:string){return value.toLocaleLowerCase("ru-RU").replace(/ё/g,"е").replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-|-$/g,"")}
function correctionReason(header:string){return isNumberHeader(header)?"Нормализован формат числа и знак":isDateHeader(header)?"Распознана дата":isCurrencyHeader(header)?"Распознано обозначение валюты":"Удалены лишние пробелы и технические символы"}
function isEmptyRow(values:Record<string,unknown>){return Object.values(values).every(value=>value===undefined||value===null||String(value).trim()==="")}
function isRepeatedHeader(headers:string[],values:Record<string,unknown>){const row=Object.values(values).map(value=>normalizeKey(String(value)));const expected=headers.map(normalizeKey);return row.length>1&&row.filter((value,index)=>value&&value===expected[index]).length>=Math.min(2,expected.length)}
function isTotalRow(values:Record<string,unknown>){const first=Object.values(values).find(value=>String(value).trim());return typeof first==="string"&&/^(итого|всего|total|subtotal)(?:\s|:|$)/i.test(first.trim())}
function addCorrection(map:CorrectionAccumulator,id:string,rowIndex:number,field:string,before:string|undefined,after:string|undefined,reason:string){const current=map.get(id);if(current){current.count+=1;if(rowIndex&&!current.rowIndexes.includes(rowIndex))current.rowIndexes.push(rowIndex);return}map.set(id,{id,rowIndexes:rowIndex?[rowIndex]:[],field,before,after,reason,count:1})}
