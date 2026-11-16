'use client';

import Script from 'next/script';
import Finance from './Finance';
import { useEffect, useState } from 'react';
import styles from './telegram.module.css';

type TelegramWebApp = {
  BackButton?: { show():void; hide():void; onClick(fn:()=>void):void; offClick(fn:()=>void):void };
  colorScheme?: 'light' | 'dark';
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
      const bg=theme.bg_color;
      const dark=app.colorScheme==='dark'||(!app.colorScheme&&bg&&/^#[\da-f]{6}$/i.test(bg)&&(parseInt(bg.slice(1,3),16)*299+parseInt(bg.slice(3,5),16)*587+parseInt(bg.slice(5,7),16)*114)<128000);
      root.style.setProperty('--lavi-color-scheme',dark?'dark':'light');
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

      setScreen('connected');
    };
    void connect().catch(() => { if (!controller.signal.aborted) setScreen('error'); });
    return () => {
      controller.abort();
      app.offEvent?.('themeChanged', updateTheme);
      for (const key of ['--lavi-color-scheme', '--lavi-bg', '--lavi-text', '--lavi-hint', '--lavi-accent', '--lavi-accent-text', '--lavi-card']) root.style.removeProperty(key);
    };
  }, [sdkLoaded]);

  return <main className={styles.screen}>
    <Script src="https://telegram.org/js/telegram-web-app.js" strategy="afterInteractive" onLoad={() => setSdkLoaded(true)} onError={() => setScreen('outside')} />
    <div className={styles.content}>
      <header className={styles.header}><span className={styles.mark} aria-hidden="true">L</span><div><h1>Lavi</h1><span className={styles.subtitle}>Ваш финансовый помощник</span></div></header>
      {screen === 'loading' && <section className={styles.hero} role="status"><h2>Подключаемся к Telegram</h2><p>Проверяем подключение…</p></section>}
      {screen === 'outside' && <section className={styles.hero}><h2>Откройте Lavi в Telegram</h2><p>Перейдите в бот Lavi и нажмите «Открыть FinOK».</p></section>}
      {screen === 'error' && <section className={styles.hero} role="alert"><h2>Не удалось подключиться</h2><p>Откройте приложение заново из Telegram и попробуйте ещё раз.</p><button onClick={() => {setScreen('loading');setSdkLoaded(false);setTimeout(()=>setSdkLoaded(true),0);}}>Попробовать снова</button></section>}
      {screen === 'connected' && <>
        <span className={styles.status} aria-label="Подключено к Telegram" title="Подключено к Telegram">●</span>
        <Finance reauthorize={() => {setScreen('loading');setSdkLoaded(false);setTimeout(()=>setSdkLoaded(true),0);}} />

      </>}
    </div>
  </main>;
}
