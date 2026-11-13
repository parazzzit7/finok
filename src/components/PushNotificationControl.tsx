"use client";

import {useEffect,useState} from "react";
import {Bell} from "lucide-react";
import {enableWebPush,getPushStatus,type PushStatus} from "@/lib/webPush";
import type {NotificationPreferences} from "@/lib/types";

const label:Record<PushStatus,string>={enabled:"Включены",permission_required:"Требуется разрешение",denied:"Уведомления запрещены в настройках устройства или браузера",unsupported:"Недоступны на этом устройстве",server_unconfigured:"Требуется настройка сервера доставки",error:"Не удалось подключить push"};

export function PushNotificationControl({syncKey,preferences}:{syncKey:string;preferences:NotificationPreferences}){
  const [status,setStatus]=useState<PushStatus>("permission_required"),[busy,setBusy]=useState(false);
  useEffect(()=>{void getPushStatus().then(setStatus).catch(()=>setStatus("unsupported"))},[]);
  const enable=async()=>{setBusy(true);setStatus(await enableWebPush(syncKey,preferences));setBusy(false)};
  return <div className="push-notification-control"><span className="setting-icon"><Bell size={20}/></span><span><b>Push-уведомления</b><small>{label[status]}</small>{status==="server_unconfigured"&&<small>Нужны VAPID, облачная синхронизация и серверный scheduler; внутренний центр уведомлений продолжает работать.</small>}</span>{status!=="enabled"&&status!=="denied"&&status!=="unsupported"&&<button type="button" className="small-button" disabled={busy} onClick={()=>void enable()}>{busy?"Подключаем…":"Включить push-уведомления"}</button>}</div>
}
