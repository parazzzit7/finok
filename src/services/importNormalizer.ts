import type { ImportNormalizer, NormalizedImportFile, ParsedImportFile } from "../types/import";

export class DefaultImportNormalizer implements ImportNormalizer {
  normalize(file:ParsedImportFile):NormalizedImportFile{
    return{...file,headers:file.headers.map(header=>header.trim()),rows:file.rows.map(row=>({index:row.index,values:Object.fromEntries(Object.entries(row.values).map(([key,value])=>[key.trim(),normalizeValue(value)]))}))};
  }
}

function normalizeValue(value:unknown):unknown{
  if(typeof value==="string")return value.replace(/^\uFEFF/,"").trim();
  if(Array.isArray(value))return value.map(normalizeValue);
  if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value as Record<string,unknown>).map(([key,item])=>[key,normalizeValue(item)]));
  return value;
}
