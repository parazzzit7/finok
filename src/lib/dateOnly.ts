export const DATE_PICKER_MIN_YEAR = 1999;
export const DATE_PICKER_MAX_YEAR = 2222;

export type DateOnlyParts = { year:number; month:number; day:number };

export const DATE_ONLY_MONTHS = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"] as const;

export function daysInDateOnlyMonth(year:number,month:number) {
  if(!Number.isInteger(year)||!Number.isInteger(month)||month<1||month>12)return 0;
  return month===2?(isLeapYear(year)?29:28):[4,6,9,11].includes(month)?30:31;
}

export function isLeapYear(year:number) { return year%4===0&&(year%100!==0||year%400===0); }

export function parseDateOnly(value:string|undefined):DateOnlyParts|undefined {
  const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value??"");
  if(!match)return undefined;
  const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
  return year>=1&&month>=1&&month<=12&&day>=1&&day<=daysInDateOnlyMonth(year,month)?{year,month,day}:undefined;
}

export function formatDateOnly({year,month,day}:DateOnlyParts) { return `${String(year).padStart(4,"0")}-${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`; }

export function todayDateOnly(date=new Date()):string { return formatDateOnly({year:date.getFullYear(),month:date.getMonth()+1,day:date.getDate()}); }

/** Calendar-date comparison only; never let a UTC timestamp move an operation into today early. */
export function isDateOnlyOnOrBefore(value:string,on=todayDateOnly()) { return Boolean(parseDateOnly(value)&&parseDateOnly(on)&&value<=on); }
export function isDateOnlyAfter(value:string,on=todayDateOnly()) { return Boolean(parseDateOnly(value)&&parseDateOnly(on)&&value>on); }

export function clampDateOnly(value:DateOnlyParts,minDate?:string,maxDate?:string):DateOnlyParts {
  const current=formatDateOnly(value),min=parseDateOnly(minDate),max=parseDateOnly(maxDate);
  if(min&&current<formatDateOnly(min))return min;
  if(max&&current>formatDateOnly(max))return max;
  return value;
}

export function pickerDateOnly(value:string|undefined,minDate?:string,maxDate?:string):DateOnlyParts {
  const fallback=parseDateOnly(todayDateOnly())!;
  const requested=parseDateOnly(value)??fallback;
  const min=parseDateOnly(minDate)??{year:DATE_PICKER_MIN_YEAR,month:1,day:1};
  const max=parseDateOnly(maxDate)??{year:DATE_PICKER_MAX_YEAR,month:12,day:31};
  return clampDateOnly({year:Math.min(max.year,Math.max(min.year,requested.year)),month:requested.month,day:Math.min(requested.day,daysInDateOnlyMonth(Math.min(max.year,Math.max(min.year,requested.year)),requested.month))},formatDateOnly(min),formatDateOnly(max));
}

export function formatDateOnlyLabel(value:string,withYear=true) {
  const date=parseDateOnly(value)??pickerDateOnly(undefined);
  return `${date.day} ${DATE_ONLY_MONTHS[date.month-1]}${withYear?` ${date.year} г.`:""}`;
}
