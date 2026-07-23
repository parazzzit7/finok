"use client";

import { useEffect, useState } from "react";
import { Bell, Cloud, RefreshCw, Smartphone, Trash2 } from "lucide-react";
import type { Forecast } from "@/lib/types";
import { DEFAULT_NOTIFICATION_PREFERENCES, NotificationPreferences, requestNotificationPermission, scheduleForecastNotifications } from "@/lib/mobileNotifications";

const PREFS_KEY = "finok-notification-preferences-v1";

export function MobileSettings({ forecasts, syncStatus, syncKey, onConfigureSync, onSync, onClear }: { forecasts: Forecast[]; syncStatus: string; syncKey: string; onConfigureSync: (key: string) => Promise<boolean>; onSync: () => Promise<void>; onClear: () => Promise<void> }) {
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [message, setMessage] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [code, setCode] = useState(syncKey);

  useEffect(() => setCode(syncKey), [syncKey]);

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
      <div className="panel-title"><div><h2><Trash2 size={20}/> Очистить кэш приложения</h2><small>Полное удаление финансовых данных на всех синхронизированных устройствах</small></div></div>
      <p>Будут удалены все счета, операции, активы, банковские продукты, бюджеты, цели, прогнозы и журнал изменений. Категории, валютные настройки и код синхронизации сохранятся.</p>
      <button className="clear-data-button" onClick={async()=>{
        if(!window.confirm("Удалить все финансовые данные FinOK? Это действие нельзя отменить."))return;
        if(!window.confirm("Подтвердите ещё раз: очистить счета, операции и активы также в облачной синхронизации?"))return;
        await onClear();
        setMessage("Все финансовые данные удалены. Пустое состояние будет синхронизировано с другими устройствами.");
      }}><Trash2 size={18}/> Очистить кэш</button>
    </section>
  </>;
}
