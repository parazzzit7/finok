export type CacheKind="quotes"|"temporary"|"suggestions"|"offline";
export const CACHE_LABELS:Record<CacheKind,string>={quotes:"Котировки",temporary:"Временные файлы",suggestions:"История подсказок",offline:"Офлайн-кэш интерфейса"};
export function selectedCacheKeys(kinds:CacheKind[],storageKeys:string[],cacheKeys:string[]){return{
  storage:storageKeys.filter(key=>
    (key.startsWith("finok-suggestions")&&kinds.includes("suggestions"))||
    (key.startsWith("finok-quote")&&kinds.includes("quotes"))||
    (key.startsWith("finok-temp")&&kinds.includes("temporary"))
  ),
  caches:cacheKeys.filter(key=>key.startsWith("finok-")&&kinds.includes("offline"))
}}
export function bytesLabel(bytes:number){if(bytes<1024)return String(bytes)+" Б";if(bytes<1048576)return(bytes/1024).toFixed(1)+" КБ";return(bytes/1048576).toFixed(1)+" МБ"}
