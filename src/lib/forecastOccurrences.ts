import type {Forecast} from "./types";

export type ForecastOccurrence={forecast:Forecast;date:string};
export type ForecastOccurrenceOptions={applyOccurrenceActions?:boolean};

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
  if(!options.applyOccurrenceActions)return dates.filter(date=>date>=from&&date<=to).map(date=>({forecast,date}));
  return dates.flatMap(date=>{
    const decision=forecast.occurrenceActions?.find(action=>action.occurrenceDate===date);
    if(decision?.action==="completed"||decision?.action==="skipped")return [];
    const resolvedDate=decision?.action==="postponed"&&decision.actualDate?decision.actualDate:date;
    return resolvedDate>=from&&resolvedDate<=to?[{forecast,date:resolvedDate}]:[];
  });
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
