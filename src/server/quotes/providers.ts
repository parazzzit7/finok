import { ExchangeId, QuoteProviderId } from "../../lib/types";
import { MarketQuote, QuoteRequestAsset, matchesInstrument, providerOrder, stableInstrumentKey } from "../../lib/quotes";

type FetchLike=typeof fetch;
type Candidate={providerInstrumentId?:string;figi?:string;isin?:string;ticker?:string;exchangeId?:ExchangeId;currency?:string;classCode?:string};
export interface QuoteProvider{id:QuoteProviderId;getQuote(asset:QuoteRequestAsset,fetcher?:FetchLike):Promise<MarketQuote>}

const quotation=(value:{units?:string|number;nano?:number}|undefined)=>Number(value?.units??0)+Number(value?.nano??0)/1e9;
const tExchange=(value?:string,classCode?:string):ExchangeId|undefined=>value?.includes("MOEX")||classCode?.startsWith("TQ")?"MOEX":value?.includes("SPB")?"SPB":undefined;

export const tInvestProvider:QuoteProvider={id:"t-invest",async getQuote(asset,fetcher=fetch){
  const token=process.env.T_INVEST_API_TOKEN;if(!token)throw new Error("Для T‑Инвестиций не настроен серверный API‑ключ.");
  const headers={Authorization:`Bearer ${token}`,"Content-Type":"application/json"};
  let candidate:Candidate|undefined;
  if(asset.providerInstrumentId||asset.figi){candidate={providerInstrumentId:asset.providerInstrumentId,figi:asset.figi,ticker:asset.ticker,isin:asset.isin,exchangeId:asset.exchangeId};}
  else {
    const query=asset.isin||asset.ticker;if(!query)throw new Error("Укажите тикер, FIGI или ISIN.");
    const response=await fetcher("https://invest-public-api.tbank.ru/rest/tinkoff.public.invest.api.contract.v1.InstrumentsService/FindInstrument",{method:"POST",headers,body:JSON.stringify({query,instrumentKind:"INSTRUMENT_TYPE_UNSPECIFIED",apiTradeAvailableFlag:false})});
    if(!response.ok)throw new Error(`T‑Инвестиции: ошибка поиска (${response.status}).`);
    const data=await response.json() as {instruments?:Array<{uid?:string;instrumentUid?:string;figi?:string;isin?:string;ticker?:string;realExchange?:string;classCode?:string;currency?:string}>};
    const candidates=(data.instruments??[]).map(item=>({providerInstrumentId:item.uid??item.instrumentUid,figi:item.figi,isin:item.isin,ticker:item.ticker,exchangeId:tExchange(item.realExchange,item.classCode),classCode:item.classCode,currency:item.currency?.toUpperCase()}));
    candidate=candidates.find(item=>matchesInstrument(asset,item));
  }
  const instrumentId=candidate?.providerInstrumentId||candidate?.figi;if(!candidate||!instrumentId)throw new Error("T‑Инвестиции не нашли точное совпадение инструмента на выбранной бирже.");
  const response=await fetcher("https://invest-public-api.tbank.ru/rest/tinkoff.public.invest.api.contract.v1.MarketDataService/GetLastPrices",{method:"POST",headers,body:JSON.stringify({instrumentId:[instrumentId],lastPriceType:"LAST_PRICE_EXCHANGE"})});
  if(!response.ok)throw new Error(`T‑Инвестиции: котировка недоступна (${response.status}).`);
  const data=await response.json() as {lastPrices?:Array<{figi?:string;instrumentUid?:string;price?:{units?:string; nano?:number};time?:string;closePrice?:{units?:string;nano?:number}}>};const item=data.lastPrices?.[0];const price=quotation(item?.price);if(!(price>0))throw new Error("T‑Инвестиции вернули пустую котировку.");const close=quotation(item?.closePrice);
  return{assetId:asset.id,price,currency:candidate.currency??"RUB",change:close>0?(price-close)/close*100:undefined,updatedAt:item?.time??new Date().toISOString(),source:"t-invest",providerInstrumentId:item?.instrumentUid??candidate.providerInstrumentId,figi:item?.figi??candidate.figi,isin:candidate.isin,ticker:candidate.ticker??asset.ticker};
}};

const moexMarket=(asset:QuoteRequestAsset)=>asset.assetType==="bond"?"bonds":asset.assetType==="currency"?"currency":"shares";
export const moexProvider:QuoteProvider={id:"moex",async getQuote(asset,fetcher=fetch){
  const secid=(asset.providerInstrumentId||asset.isin||asset.ticker)?.toUpperCase();if(!secid)throw new Error("Для MOEX укажите тикер или ISIN.");
  const market=moexMarket(asset);const url=market==="currency"?`https://iss.moex.com/iss/engines/currency/markets/selt/securities/${encodeURIComponent(secid)}.json?iss.meta=off&iss.only=securities,marketdata`:`https://iss.moex.com/iss/engines/stock/markets/${market}/securities/${encodeURIComponent(secid)}.json?iss.meta=off&iss.only=securities,marketdata`;
  const response=await fetcher(url,{headers:{Accept:"application/json","User-Agent":"FinOK/1.0"}});if(!response.ok)throw new Error(`MOEX ISS: котировка недоступна (${response.status}).`);
  const data=await response.json() as Record<string,{columns?:string[];data?:unknown[][]}>;const rows=(block?:{columns?:string[];data?:unknown[][]})=>(block?.data??[]).map(row=>Object.fromEntries((block?.columns??[]).map((column,index)=>[column,row[index]]))) as Array<Record<string,unknown>>;
  const securities=rows(data.securities);const marketdata=rows(data.marketdata);const security=securities.find(item=>String(item.SECID).toUpperCase()===secid)||securities[0];const board=String(security?.PRIMARY_BOARDID??security?.BOARDID??"");const quote=marketdata.find(item=>String(item.BOARDID)===board)||marketdata.find(item=>Number(item.LAST)>0)||marketdata[0];const price=Number(quote?.LAST??quote?.MARKETPRICE??quote?.LCURRENTPRICE);if(!(price>0))throw new Error("MOEX ISS не вернул актуальную цену инструмента.");
  return{assetId:asset.id,price,currency:normalizeCurrency(String(security?.CURRENCYID??security?.FACEUNIT??"RUB")),change:numberOrUndefined(quote?.LASTTOPREVPRICE??quote?.CHANGE),updatedAt:moexTime(quote),source:"moex",providerInstrumentId:String(security?.SECID??secid),isin:String(security?.ISIN??asset.isin??"")||undefined,ticker:String(security?.SECID??asset.ticker??"")||undefined};
}};

const providers:Record<QuoteProviderId,QuoteProvider>={"t-invest":tInvestProvider,moex:moexProvider};
export async function loadQuote(asset:QuoteRequestAsset,fetcher:FetchLike=fetch){const attempted:QuoteProviderId[]=[];const errors:string[]=[];for(const id of providerOrder(asset)){attempted.push(id);try{return{assetId:asset.id,quote:await providers[id].getQuote(asset,fetcher),attempted}}catch(error){errors.push(error instanceof Error?error.message:String(error));if(asset.quoteProvider&&asset.quoteProvider!=="auto")break;}}return{assetId:asset.id,error:errors.join(" ")||"Нет провайдера для выбранной биржи и инструмента.",attempted};}

const cache=new Map<string,{expires:number;quote:MarketQuote}>();const pending=new Map<string,Promise<ReturnType<typeof loadQuote> extends Promise<infer T>?T:never>>();
export function clearQuoteCache(){const count=cache.size;cache.clear();return count}
export async function cachedQuote(asset:QuoteRequestAsset,fetcher:FetchLike=fetch,force=false){const key=`${asset.quoteProvider??"auto"}:${stableInstrumentKey(asset)}`;const saved=cache.get(key);if(!force&&saved&&saved.expires>Date.now())return{assetId:asset.id,quote:{...saved.quote,assetId:asset.id,cached:true},attempted:[saved.quote.source]};const current=pending.get(key);if(current)return current;const request=loadQuote(asset,fetcher).then(result=>{if(result.quote)cache.set(key,{quote:result.quote,expires:Date.now()+60_000});return result}).finally(()=>pending.delete(key));pending.set(key,request);return request;}
function numberOrUndefined(value:unknown){const number=Number(value);return Number.isFinite(number)?number:undefined}
function normalizeCurrency(value:string){const upper=value.toUpperCase();return upper==="SUR"||upper==="RUR"?"RUB":upper}
function moexTime(row?:Record<string,unknown>){const date=String(row?.SYSTIME??row?.UPDATETIME??"");return date&& !Number.isNaN(Date.parse(date))?new Date(date).toISOString():new Date().toISOString()}
