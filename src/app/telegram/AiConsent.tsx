'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from './financeClient';
import styles from './aiConsent.module.css';
type Preferences = { ai_parser_enabled: boolean; ai_consent_version: string | null; version: string };
// Public consent document version, not a secret. Keep in sync with the server consent contract.
const CONSENT = 'lavi-ai-1';
export default function AiConsent() {
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [explain, setExplain] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const sending = useRef(false), toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    void api<{ preferences: Preferences }>('preferences', 'GET', undefined, controller.signal).then(r => setPreferences(r.preferences)).catch(() => {
      if (!controller.signal.aborted) setError('Настройка пока недоступна. Попробуйте позже.');
    });
    return () => controller.abort();
  }, []);
  async function save(enabled: boolean) {
    if (!preferences || sending.current) return;
    sending.current = true; setBusy(true); setError('');
    try {
      const r = await api<{ preferences: Preferences }>('preferences', 'PATCH', { enabled, version: preferences.version, consent_version: enabled ? CONSENT : null });
      setPreferences(r.preferences); setExplain(false); toggle.current?.focus();
    } catch {
      setError('Не удалось сохранить. Обновите настройку и повторите.');
      try { const r = await api<{ preferences: Preferences }>('preferences'); setPreferences(r.preferences); } catch { /* Keep explicit failure; never display an unsaved enabled state. */ }
    } finally { sending.current = false; setBusy(false); }
  }
  return <section className={styles.settings} aria-labelledby="ai-setting-title">
    <div className={styles.heading}><h3 id="ai-setting-title">Умное распознавание сообщений</h3>
      <button ref={toggle} type="button" role="switch" aria-checked={preferences?.ai_parser_enabled ?? false} aria-label="Умное распознавание сообщений" disabled={!preferences || busy}
        onClick={() => preferences?.ai_parser_enabled ? void save(false) : setExplain(true)}>{preferences?.ai_parser_enabled ? 'Включено' : 'Выключено'}</button></div>
    <p>Помогает понимать свободные фразы. Станет доступно после запуска функции в боте.</p>
    {explain && <div className={styles.consent} role="group" aria-label="Согласие на AI-распознавание">
      <p>Текст нераспознанного сообщения может быть передан AI-провайдеру OpenAI. Счета, остатки, история и Telegram-профиль отдельно не передаются. Не включайте личные данные в сообщение.</p>
      <p>Операция всё равно требует вашего подтверждения. Функцию можно выключить в любой момент.</p>
      <p>Мы не сохраняем текст AI-запросов и ответов. Провайдер может временно хранить данные для безопасности.</p>
      <button type="button" disabled={busy} onClick={() => void save(true)}>{busy ? 'Сохраняем…' : 'Согласен, включить'}</button>
      <button type="button" disabled={busy} onClick={() => { setExplain(false); toggle.current?.focus(); }}>Не сейчас</button>
    </div>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
