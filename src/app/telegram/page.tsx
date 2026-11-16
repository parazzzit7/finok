'use client';

import Script from 'next/script';
import { useEffect, useState } from 'react';
import styles from './telegram.module.css';

type TelegramWebApp = {
  initData: string;
  themeParams: { bg_color?: string; text_color?: string; hint_color?: string; button_color?: string; button_text_color?: string; secondary_bg_color?: string };
  ready(): void;
  expand(): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  onEvent?(event: string, callback: () => void): void;
  offEvent?(event: string, callback: () => void): void;
};
declare global { interface Window { Telegram?: { WebApp?: TelegramWebApp } } }
type Screen = 'loading' | 'outside' | 'error' | 'connected';

export default function TelegramPage() {
  const [sdkLoaded, setSdkLoaded] = useState(false);
  const [screen, setScreen] = useState<Screen>('loading');
  const [linked, setLinked] = useState(false);

  useEffect(() => {
    if (!sdkLoaded) return;
    const app = window.Telegram?.WebApp;
    if (!app?.initData) { setScreen('outside'); return; }
    const root = document.documentElement;
    const updateTheme = () => {
      const theme = app.themeParams || {};
      const colors: Record<string, string | undefined> = {
        '--lavi-bg': theme.bg_color, '--lavi-text': theme.text_color,
        '--lavi-hint': theme.hint_color, '--lavi-accent': theme.button_color,
        '--lavi-accent-text': theme.button_text_color, '--lavi-card': theme.secondary_bg_color
      };
      for (const [key, value] of Object.entries(colors)) if (value && /^#[\da-f]{6}$/i.test(value)) root.style.setProperty(key, value);
      try {
        if (theme.bg_color && /^#[\da-f]{6}$/i.test(theme.bg_color)) {
          app.setHeaderColor?.(theme.bg_color);
          app.setBackgroundColor?.(theme.bg_color);
        }
      } catch { /* Older Telegram clients may not support these methods. */ }
    };
    app.ready();
    app.expand();
    updateTheme();
    app.onEvent?.('themeChanged', updateTheme);
    const controller = new AbortController();
    const connect = async () => {
      let response = await fetch('/api/telegram/mini-app/session', { signal: controller.signal, cache: 'no-store' });
      if (response.status === 401) {
        response = await fetch('/api/telegram/mini-app/session', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ initData: app.initData }), signal: controller.signal, cache: 'no-store'
        });
      }
      if (!response.ok) throw new Error('Session unavailable');
      const result = await response.json() as { ok: boolean; authenticated: boolean; linked: boolean };
      if (!result.ok || !result.authenticated) throw new Error('Invalid session');
      setLinked(result.linked);
      setScreen('connected');
    };
    void connect().catch(() => { if (!controller.signal.aborted) setScreen('error'); });
    return () => {
      controller.abort();
      app.offEvent?.('themeChanged', updateTheme);
      for (const key of ['--lavi-bg', '--lavi-text', '--lavi-hint', '--lavi-accent', '--lavi-accent-text', '--lavi-card']) root.style.removeProperty(key);
    };
  }, [sdkLoaded]);

  return <main className={styles.screen}>
    <Script src="https://telegram.org/js/telegram-web-app.js" strategy="afterInteractive" onLoad={() => setSdkLoaded(true)} onError={() => setScreen('outside')} />
    <div className={styles.content}>
      <header className={styles.header}><span className={styles.mark} aria-hidden="true">L</span><h1>Lavi</h1></header>
      {screen === 'loading' && <section className={styles.hero} role="status"><h2>Подключаемся к Telegram</h2><p>Проверяем подключение…</p></section>}
      {screen === 'outside' && <section className={styles.hero}><h2>Откройте Lavi в Telegram</h2><p>Перейдите в бот Lavi и нажмите «Открыть FinOK».</p></section>}
      {screen === 'error' && <section className={styles.hero} role="alert"><h2>Не удалось подключиться</h2><p>Откройте приложение заново из Telegram и попробуйте ещё раз.</p></section>}
      {screen === 'connected' && <>
        <section className={styles.hero}><span className={styles.status}>● Подключено к Telegram</span><h2>Ваши финансы под рукой</h2><p>Данные Telegram хранятся отдельно. {linked ? 'Аккаунт FinOK привязан.' : 'Аккаунт FinOK пока не привязан.'}</p></section>
        <section className={styles.sections} aria-label="Разделы Lavi">
          {['Счета', 'Операции', 'Аналитика'].map((name, index) => <div className={styles.card} key={name}><span aria-hidden="true">{['◈', '↔', '◔'][index]}</span><h2>{name}</h2><p>Скоро в Lavi</p></div>)}
        </section>
        <p className={styles.note}>Синхронизация с FinOK будет подключена следующим этапом.</p>
      </>}
    </div>
  </main>;
}
