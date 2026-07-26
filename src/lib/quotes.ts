import { ExchangeId, InvestmentAsset, QuoteProviderId, QuoteProviderPreference } from "./types";

export const EXCHANGES: Array<{id:ExchangeId;name:string;country:string}> = [
  {id:"MOEX",name:"Московская биржа (MOEX)",country:"Россия"},
  {id:"SPB",name:"СПБ Биржа",country:"Россия"},
  {id:"NYSE",name:"New York Stock Exchange",country:"США"},
  {id:"NASDAQ",name:"NASDAQ",country:"США"},
  {id:"LSE",name:"London Stock Exchange",country:"Великобритания"},
  {id:"EURONEXT",name:"Euronext",country:"Европа"},
  {id:"XETRA",name:"Xetra",country:"Германия"},
  {id:"HKEX",name:"Hong Kong Stock Exchange",country:"Гонконг"},
  {id:"SSE",name:"Shanghai Stock Exchange",country:"Китай"},
  {id:"SZSE",name:"Shenzhen Stock Exchange",country:"Китай"},
  {id:"TSE_JPX",name:"Tokyo Stock Exchange / JPX",country:"Япония"}
];

export type QuoteRequestAsset=Pick<InvestmentAsset,"id"|"assetType"|"exchangeId"|"ticker"|"isin"|"figi"|"providerInstrumentId"|"quoteProvider">;
export type MarketQuote={assetId:string;price:number;currency:string;change?:number;updatedAt:string;source:QuoteProviderId;providerInstrumentId?:string;figi?:string;isin?:string;ticker?:string;cached?:boolean;error?:string};
export type QuoteResult={assetId:string;quote?:MarketQuote;error?:string;attempted:QuoteProviderId[]};

export function providerSupports(provider:QuoteProviderId,asset:QuoteRequestAsset){
  if(provider==="moex")return asset.exchangeId==="MOEX"&&["stock","bond","currency"].includes(asset.assetType);
  return Boolean(asset.exchangeId&&asset.ticker||asset.providerInstrumentId||asset.figi||asset.isin);
}

export function providerOrder(asset:QuoteRequestAsset,preference:QuoteProviderPreference=asset.quoteProvider??"auto"){
  if(preference!=="auto")return providerSupports(preference,asset)?[preference]:[];
  const order:QuoteProviderId[]=["t-invest"];
  if(asset.exchangeId==="MOEX")order.push("moex");
  return order.filter(provider=>providerSupports(provider,asset));
}

export function stableInstrumentKey(asset:QuoteRequestAsset){
  return asset.providerInstrumentId||asset.figi||asset.isin||`${asset.exchangeId??"UNKNOWN"}:${(asset.ticker??"").toUpperCase()}`;
}

export function matchesInstrument(asset:QuoteRequestAsset,candidate:{providerInstrumentId?:string;figi?:string;isin?:string;ticker?:string;exchangeId?:ExchangeId}){
  if(asset.providerInstrumentId)return asset.providerInstrumentId===candidate.providerInstrumentId;
  if(asset.figi)return asset.figi===candidate.figi;
  if(asset.isin)return asset.isin===candidate.isin;
  return Boolean(asset.ticker&&candidate.ticker&&asset.exchangeId===candidate.exchangeId&&asset.ticker.toUpperCase()===candidate.ticker.toUpperCase());
}

export function exchangeName(id?:ExchangeId){return EXCHANGES.find(item=>item.id===id)?.name??"Биржа не указана"}
