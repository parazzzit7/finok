import type {FinancialEvent, InAppNotification, NotificationPreferences} from "./types";

export const DEFAULT_NOTIFICATION_PREFERENCES:NotificationPreferences={enabled:true,daysBefore:[1,3],onDueDate:true,onOverdue:true,onRateChange:true,onGraceEnd:true,onLimitThreshold:true,onInsufficientFunds:true};

export function generateInAppNotifications(events:FinancialEvent[],today:string,global:NotificationPreferences=DEFAULT_NOTIFICATION_PREFERENCES,overrides:Record<string,Partial<NotificationPreferences>>={}):InAppNotification[]{
  const result:InAppNotification[]=[];
  for(const event of events){
    const settings={...global,...(overrides[event.sourceId]??{})};if(!settings.enabled||event.status==="cancelled"||event.status==="completed")continue;
    if(event.sourceType==="rate_change"&&!settings.onRateChange)continue;
    if(event.sourceType==="grace_period_end"&&!settings.onGraceEnd)continue;
    const days=daysBetween(today,event.date);
    const shouldNotify=(days<0&&settings.onOverdue)||(days===0&&settings.onDueDate)||(days>0&&settings.daysBefore.includes(days));
    if(!shouldNotify)continue;
    const key=`notification:${event.deduplicationKey}:${today}`;
    result.push({id:key,eventId:event.id,date:today,title:event.title,description:days<0?`Просрочено на ${Math.abs(days)} дн.`:days===0?"Событие сегодня":`Через ${days} дн.`,severity:days<0?"critical":days===0?"warning":"info",deduplicationKey:key,read:false});
  }
  return [...new Map(result.map(item=>[item.deduplicationKey,item])).values()];
}

function daysBetween(from:string,to:string){return Math.round((Date.parse(`${to}T00:00:00Z`)-Date.parse(`${from}T00:00:00Z`))/86400000)}
