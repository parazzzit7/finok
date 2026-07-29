import { parseDelimited } from "../lib/transactionImport";
import type { ImportFileFormat, ImportFileInput, ImportParser, ParsedImportFile, ParsedImportRow } from "../types/import";

const JSON_COLLECTIONS:Record<string,string>={accounts:"account",categories:"category",transactions:"transaction",operations:"transaction",products:"product",loans:"loan",deposits:"deposit",portfolio:"investment",investments:"investment",exchangeRates:"exchangeRate",rates:"exchangeRate"};

export class DefaultImportParser implements ImportParser {
  parse(input:ImportFileInput):ParsedImportFile{
    const fileName=input.name||"import";const format=detectFormat(input);const fileHash=stableHash(input.text);const base={fileName,fileHash,format,headers:[] as string[],rows:[] as ParsedImportRow[],errors:[] as string[]};
    if(format==="xlsx")return{...base,errors:["XLSX пока не поддерживается: в проекте нет лёгкой зависимости для безопасного чтения книг. Сохраните файл как CSV или JSON."]};
    if(format==="json")return parseJson(input.text,base);
    if(format==="csv"||format==="tsv"||format==="unknown"){
      try{const parsed=parseDelimited(input.text);if(!parsed.headers.length||!parsed.rows.length)return{...base,errors:["Файл не содержит таблицу с заголовками и строками."]};return{...base,format:format==="unknown"?(input.text.includes("\t")?"tsv":"csv"):format,headers:parsed.headers,rows:parsed.rows.map((values,index)=>({index:index+2,values}))}}catch{return{...base,errors:["Не удалось разобрать табличный файл. Проверьте кодировку и разделитель."]}}
    }
    return{...base,errors:["Формат файла не поддерживается."]};
  }
}

export function detectFormat(input:ImportFileInput):ImportFileFormat{
  const name=input.name.toLocaleLowerCase();const mime=(input.mimeType??"").toLocaleLowerCase();const clean=input.text.trimStart();
  if(name.endsWith(".xlsx")||mime.includes("spreadsheetml"))return"xlsx";
  if(name.endsWith(".json")||mime.includes("json")||clean.startsWith("[")||clean.startsWith("{"))return"json";
  if(name.endsWith(".tsv")||mime.includes("tab-separated"))return"tsv";
  if(name.endsWith(".csv")||mime.includes("csv"))return"csv";
  return"unknown";
}

function parseJson(text:string,base:ParsedImportFile):ParsedImportFile{
  try{
    const input=JSON.parse(text) as unknown;const rows:ParsedImportRow[]=[];
    if(Array.isArray(input))input.forEach((value,index)=>{if(isRecord(value))rows.push({index:index+1,values:value})});
    else if(isRecord(input)){
      let index=1;for(const [key,kind] of Object.entries(JSON_COLLECTIONS)){const collection=input[key];if(!Array.isArray(collection))continue;for(const item of collection)if(isRecord(item))rows.push({index:index++,values:{_entity:kind,...item}})}
      if(!rows.length&&Array.isArray(input.rows))input.rows.forEach(value=>{if(isRecord(value))rows.push({index:index++,values:value})});
      if(!rows.length&&Object.keys(input).length)rows.push({index:1,values:input});
    }
    if(!rows.length)return{...base,errors:["JSON не содержит распознаваемых объектов или массивов."]};
    const headers=Array.from(new Set(rows.flatMap(row=>Object.keys(row.values))));return{...base,headers,rows};
  }catch{return{...base,errors:["JSON повреждён или имеет незавершённую структуру."]}}
}

function stableHash(value:string){let hash=2166136261;for(let index=0;index<value.length;index++){hash^=value.charCodeAt(index);hash=Math.imul(hash,16777619)}return(hash>>>0).toString(36)}
function isRecord(value:unknown):value is Record<string,unknown>{return typeof value==="object"&&value!==null&&!Array.isArray(value)}
