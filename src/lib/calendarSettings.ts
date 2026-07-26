import { CalendarSettings } from "./types";
export const DEFAULT_CALENDAR_SETTINGS:CalendarSettings={firstDayOfWeek:1,firstDayOfMonth:1};
export function normalizeCalendarSettings(value?:Partial<CalendarSettings>):CalendarSettings{return{firstDayOfWeek:value?.firstDayOfWeek===0?0:1,firstDayOfMonth:Math.min(28,Math.max(1,Math.round(value?.firstDayOfMonth??1)))}}
export function weekRange(date:Date,firstDay:0|1){const end=new Date(date);const offset=(end.getDay()-firstDay+7)%7;const start=new Date(end);start.setDate(end.getDate()-offset);return{from:localDate(start),to:localDate(end)}}
export function accountingMonthRange(date:Date,firstDay:number){const day=Math.min(28,Math.max(1,firstDay));const start=new Date(date);if(start.getDate()<day)start.setMonth(start.getMonth()-1);start.setDate(day);const end=new Date(start);end.setMonth(end.getMonth()+1);end.setDate(day-1);return{from:localDate(start),to:localDate(end)}}
function localDate(date:Date){return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10)}
