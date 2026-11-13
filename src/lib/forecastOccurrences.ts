import type {Forecast, ForecastOccurrencePatch} from "./types";

/** `sourceDate` is the stable recurrence identity; `date` is its displayed date. */
export type ForecastOccurrence={forecast:Forecast;date:string;sourceDate:string};
export type ForecastOccurrenceOptions={applyOccurrenceActions?:boolean;includeCompleted?:boolean};

export function forecastOccurrences(forecasts:Forecast[],from:string,to:string,options:ForecastOccurrenceOptions={}):ForecastOccurrence[]{
  return forecasts
    .filter(forecast=>forecast.subscriptionStatus!=="paused"&&forecast.subscriptionStatus!=="cancelled")
    .flatMap(forecast=>occurrencesForForecast(forecast,from,to,options))
    .sort((a,b)=>a.date.localeCompare(b.date)||a.forecast.id.localeCompare(b.forecast.id));
}

export function forecastMonthlyAmount(forecast:Forecast){
  if(forecast.repeat==="weekly")return forecast.amount*52/12;
  if(forecast.repeat==="yearly")return forecast.amount/12;
  if(forecast.repeat==="once")return 0;
  return forecast.amount;
}

function occurrencesForForecast(forecast:Forecast,from:string,to:string,options:ForecastOccurrenceOptions):ForecastOccurrence[]{
  const dates:string[]=[];
  if(forecast.repeat==="once"){
    if(forecast.startDate<=to&&(forecast.startDate>=from||options.applyOccurrenceActions))dates.push(forecast.startDate);
  }else{
    const end=forecast.endDate&&forecast.endDate<to?forecast.endDate:to;
    let current=forecast.startDate,guard=0;
    while(current<=end&&guard<1200){if(current>=from||options.applyOccurrenceActions)dates.push(current);current=addInterval(current,forecast.repeat);guard++}
  }
  if(!options.applyOccurrenceActions)return dates.flatMap(date=>{
    const resolvedDate=resolvedOccurrenceDate(forecast,date);
    return resolvedDate>=from&&resolvedDate<=to?[{forecast:resolvedForecastAt(forecast,date),date:resolvedDate,sourceDate:date}]:[];
  });
  return dates.flatMap(date=>{
    const decision=forecast.occurrenceActions?.find(action=>action.occurrenceDate===date);
    if(decision?.action==="skipped"||(!options.includeCompleted&&decision?.action==="completed"))return [];
    const resolvedDate=decision?.action==="postponed"&&decision.actualDate?decision.actualDate:resolvedOccurrenceDate(forecast,date);
    return resolvedDate>=from&&resolvedDate<=to?[{forecast:resolvedForecastAt(forecast,date),date:resolvedDate,sourceDate:date}]:[];
  });
}

/** Resolves immutable base rule + dated patches + a single occurrence override. */
function resolvedForecastAt(forecast:Forecast,date:string):Forecast{
  const patch=(forecast.changes??[])
    .filter(change=>change.effectiveFrom<=date)
    .sort((left,right)=>left.effectiveFrom.localeCompare(right.effectiveFrom)||left.id.localeCompare(right.id))
    .reduce<ForecastOccurrencePatch>((result,change)=>({...result,...change.patch}),{});
  const override=forecast.occurrenceOverrides?.find(item=>item.occurrenceDate===date)?.patch;
  const {date:_patchDate,...forecastPatch}=patch;
  const {date:_overrideDate,...overridePatch}=override??{};
  return {...forecast,...forecastPatch,...overridePatch,id:forecast.id,occurrenceActions:forecast.occurrenceActions,occurrenceOverrides:forecast.occurrenceOverrides,changes:forecast.changes};
}

/**
 * Date edits remain derived too. A dated change establishes a new cadence at
 * its selected occurrence, while a one-off override affects just one date.
 */
function resolvedOccurrenceDate(forecast:Forecast,sourceDate:string){
  const dateChange=(forecast.changes??[])
    .filter(change=>change.effectiveFrom<=sourceDate&&Boolean(change.patch.date))
    .sort((left,right)=>left.effectiveFrom.localeCompare(right.effectiveFrom)||left.id.localeCompare(right.id))
    .at(-1);
  const shifted=dateChange?.patch.date
    ? addIntervals(dateChange.patch.date,intervalsBetween(dateChange.effectiveFrom,sourceDate,forecast.repeat),forecast.repeat)
    : sourceDate;
  return forecast.occurrenceOverrides?.find(item=>item.occurrenceDate===sourceDate)?.patch.date??shifted;
}

function intervalsBetween(from:string,to:string,repeat:Forecast["repeat"]){
  let current=from,count=0;
  while(current<to&&count<1200){current=addInterval(current,repeat);count++}
  return current===to?count:0;
}

function addIntervals(value:string,count:number,repeat:Forecast["repeat"]){
  let current=value;
  for(let index=0;index<count;index++)current=addInterval(current,repeat);
  return current;
}

function addInterval(value:string,repeat:Forecast["repeat"]){
  const date=parseDate(value);
  if(repeat==="weekly")date.setUTCDate(date.getUTCDate()+7);
  else addUtcMonths(date,repeat==="yearly"?12:1);
  return date.toISOString().slice(0,10);
}

function addUtcMonths(date:Date,months:number){
  const day=date.getUTCDate();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+months);
  const max=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();date.setUTCDate(Math.min(day,max));
}

function parseDate(value:string){return new Date(`${value}T00:00:00Z`)}
