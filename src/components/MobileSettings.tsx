"use client";

import { useEffect, useState } from "react";
import { Bell, Cloud, RefreshCw, Smartphone, Trash2 } from "lucide-react";
import type { Forecast } from "@/lib/types";
import { DEFAULT_NOTIFICATION_PREFERENCES, NotificationPreferences, requestNotificationPermission, scheduleForecastNotifications } from "@/lib/mobileNotifications";
import { bytesLabel, CacheKind, CACHE_LABELS, selectedCacheKeys } from "@/lib/cacheManager";
import { USER_DATA_LABELS, UserDataKind } from "@/lib/dataCleanup";
import {finokApiUrl} from "@/lib/apiUrl";

const PREFS_KEY = "finok-notification-preferences-v1";

export function MobileSettings({ forecasts, syncStatus, syncKey, dataCounts, onConfigureSync, onSync, onClearUserData }: { forecasts: Forecast[]; syncStatus: string; syncKey: string; dataCounts:Record<UserDataKind,number>; onConfigureSync: (key: string) => Promise<boolean>; onSync: () => Promise<void>;onClearUserData:(kinds:UserDataKind[])=>void }) {
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [message, setMessage] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [code, setCode] = useState(syncKey);
  const [cacheKinds,setCacheKinds]=useState<CacheKind[]>(["quotes","temporary","suggestions","offline"]);const [cacheSizes,setCacheSizes]=useState<Record<CacheKind,number>>({quotes:0,temporary:0,suggestions:0,offline:0});
  const [dataKinds,setDataKinds]=useState<UserDataKind[]>([]);

  useEffect(() => setCode(syncKey), [syncKey]);
  useEffect(()=>{void inspectCache().then(setCacheSizes)},[]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      if (saved) setPreferences({ ...DEFAULT_NOTIFICATION_PREFERENCES, ...JSON.parse(saved) });
    } catch { /* use safe defaults */ }
  }, []);

  const save = async (next: NotificationPreferences) => {
    if (next.enabled) {
      const permission = await requestNotificationPermission();
      if (permission !== "granted") {
        setMessage(permission === "unsupported" ? "Уведомления недоступны в этом режиме." : "Разрешите уведомления в настройках iPhone.");
        return;
      }
    }
    setPreferences(next);
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    const count = await scheduleForecastNotifications(forecasts, next);
    setMessage(next.enabled ? `Напоминания включены${count ? ` · запланировано ${count}` : ""}.` : "Напоминания выключены.");
  };

  return <>
    <section className="panel settings-panel">
      <div className="panel-title"><div><h2><Bell size={20}/> Уведомления</h2><small>Напоминания о прогнозах, подписках и платежах</small></div></div>
      <div className="settings-list">
        <label className="setting-row"><span className="setting-icon"><Bell size={20}/></span><span><b>Напоминать о событиях</b><small>В iOS уведомления приходят даже при закрытом приложении</small></span><input type="checkbox" checked={preferences.enabled} onChange={event => void save({ ...preferences, enabled: event.target.checked })}/><i/></label>
        <label className="mobile-setting-field"><span>За сколько дней</span><select value={preferences.daysBefore} onChange={event => void save({ ...preferences, daysBefore: Number(event.target.value) })}><option value={0}>В день события</option><option value={1}>За 1 день</option><option value={3}>За 3 дня</option><option value={7}>За неделю</option></select></label>
        <label className="mobile-setting-field"><span>Время уведомления</span><select value={preferences.reminderHour} onChange={event => void save({ ...preferences, reminderHour: Number(event.target.value) })}>{[8,9,10,12,18,20].map(hour=><option value={hour} key={hour}>{String(hour).padStart(2,"0")}:00</option>)}</select></label>
      </div>
      {message && <p className="settings-message">{message}</p>}
    </section>
    <section className="panel settings-panel">
      <div className="panel-title"><div><h2><Cloud size={20}/> Синхронизация</h2><small>Единые данные на iPhone и MacBook</small></div></div>
      <div className="mobile-sync-card"><span className={`sync-dot ${syncStatus}`}/><div><b>{syncStatus === "synced" ? "Данные синхронизированы" : syncStatus === "connecting" ? "Подключение…" : syncStatus === "offline" ? "Нет связи с облаком" : "Облако не настроено"}</b><small>Локальная копия всегда остаётся на устройстве</small></div><button className="small-button" disabled={syncing || !syncKey} onClick={async()=>{setSyncing(true);await onSync();setSyncing(false)}}><RefreshCw size={16}/> Обновить</button></div>
      <label className="sync-code-field"><span>Личный код синхронизации</span><div><input type="password" value={code} minLength={8} placeholder="Не менее 8 символов" onChange={event=>setCode(event.target.value)}/><button className="small-button" onClick={async()=>{const ok=await onConfigureSync(code);setMessage(ok?(code.trim()?"Код сохранён. Введите такой же код на MacBook.":"Синхронизация отключена."):"Код должен содержать не менее 8 символов.")}}>Сохранить</button></div><small>Код хранится только на устройстве и не попадает в резервную копию.</small></label>
    </section>
    <section className="panel settings-panel"><div className="panel-title"><div><h2><Smartphone size={20}/> Приложение iPhone</h2><small>Нативная оболочка Capacitor подготовлена для Xcode и App Store</small></div></div><p className="settings-note">Bundle ID: <code>app.finok.mobile</code>. Для сборки откройте проект командой <code>npm run ios:open</code>.</p></section>
    <section className="panel settings-panel danger-zone">
      <div className="panel-title"><div><h2><Trash2 size={20}/> Очистить кэш приложения</h2><small>Удаляются только безопасно восстанавливаемые данные</small></div></div><div className="cache-kind-list">{(Object.keys(CACHE_LABELS) as CacheKind[]).map(kind=><label key={kind}><input type="checkbox" checked={cacheKinds.includes(kind)} onChange={e=>setCacheKinds(value=>e.target.checked?[...value,kind]:value.filter(item=>item!==kind))}/><span><b>{CACHE_LABELS[kind]}</b><small>{bytesLabel(cacheSizes[kind])}</small></span></label>)}</div><p>Счета, операции, события, активы и настройки останутся без изменений.</p>
      <button className="clear-data-button" disabled={!cacheKinds.length} onClick={async()=>{if(!window.confirm("Очистить выбранные временные данные? Финансовые записи не будут затронуты."))return;await clearSelectedCache(cacheKinds);setCacheSizes(await inspectCache());setMessage("Выбранный кэш очищен. Пользовательские данные сохранены.")}}><Trash2 size={18}/> Очистить выбранное</button>
    </section>
    <section className="panel settings-panel danger-zone user-data-cleanup">
      <div className="panel-title"><div><h2><Trash2 size={20}/> Удалить данные приложения</h2><small>Необратимое удаление выбранных пользовательских данных</small></div></div>
      <div className="cache-kind-list">{(Object.keys(USER_DATA_LABELS) as UserDataKind[]).map(kind=><label key={kind}><input type="checkbox" checked={dataKinds.includes(kind)} onChange={e=>setDataKinds(value=>e.target.checked?[...value,kind]:value.filter(item=>item!==kind))}/><span><b>{USER_DATA_LABELS[kind]}</b><small>{dataCounts[kind]}</small></span></label>)}</div>
      <div className="data-cleanup-actions"><button className="small-button" onClick={()=>setDataKinds(Object.keys(USER_DATA_LABELS) as UserDataKind[])}>Выбрать всё</button><button className="small-button" onClick={()=>setDataKinds([])}>Снять выбор</button></div>
      <p>При удалении счетов также удаляются связанные операции, продукты, активы, прогнозы и цели. Перед очисткой рекомендуется экспортировать резервную копию.</p>
      <button className="clear-data-button" disabled={!dataKinds.length} onClick={()=>{const labels=dataKinds.map(kind=>USER_DATA_LABELS[kind]).join(", ");if(!window.confirm(`Удалить без возможности восстановления: ${labels}?`))return;if(dataKinds.length===Object.keys(USER_DATA_LABELS).length&&!window.confirm("Вы выбрали ВСЕ данные FinOK. Подтвердить полный сброс?"))return;onClearUserData(dataKinds);setDataKinds([]);setMessage("Выбранные данные приложения удалены.")}}><Trash2 size={18}/> Удалить выбранные данные</button>
    </section>
  </>;
}

async function inspectCache(){const sizes:Record<CacheKind,number>={quotes:0,temporary:0,suggestions:0,offline:0};for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i)??"";const bytes=new Blob([localStorage.getItem(key)??""]).size;if(key.startsWith("finok-suggestions"))sizes.suggestions+=bytes;else if(key.startsWith("finok-quote"))sizes.quotes+=bytes;else if(key.startsWith("finok-temp"))sizes.temporary+=bytes}if("caches" in window){for(const key of await caches.keys()){if(key.startsWith("finok-")){const cache=await caches.open(key);const requests=await cache.keys();sizes.offline+=requests.length*1024}}}return sizes}
async function clearSelectedCache(kinds:CacheKind[]){const storage=Array.from({length:localStorage.length},(_,index)=>localStorage.key(index)??"");const cacheKeys="caches" in window?await caches.keys():[];const selected=selectedCacheKeys(kinds,storage,cacheKeys);selected.storage.forEach(key=>localStorage.removeItem(key));await Promise.all(selected.caches.map(key=>caches.delete(key)));if(kinds.includes("quotes"))await fetch(finokApiUrl("/api/quotes"),{method:"DELETE"}).catch(()=>undefined)}
