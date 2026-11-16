import { test, expect } from '@playwright/test';

test('outside Telegram shows an explanation without crashing', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://telegram.org/js/telegram-web-app.js', route => route.abort());
  await page.goto('/telegram');
  await expect(page.getByRole('heading', { name: 'Откройте Lavi в Telegram' })).toBeVisible();
  await expect(page.getByText('Откройте Lavi в Telegram')).toBeVisible();
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('authenticated session renders Lavi and leaves financial APIs untouched', async ({ page }) => {
  const requests: string[] = [];
  await page.addInitScript(() => {
    (window as any).Telegram = { WebApp: { initData: 'synthetic', themeParams: { bg_color: '#ffffff' }, ready() {}, expand() {} } };
  });
  await page.route('https://telegram.org/js/telegram-web-app.js', route => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.route('**/api/**', async route => {
    requests.push(new URL(route.request().url()).pathname);
    if (route.request().url().endsWith('/api/telegram/mini-app/session')) {
      return route.fulfill({ json: { ok: true, authenticated: true, user: { id: '42', firstName: 'Test', username: null }, linked: false } });
    }
    return route.abort();
  });
  await page.goto('/telegram');
  await expect(page.getByText('Подключено к Telegram')).toBeVisible();
  await expect(page.locator('main')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.evaluate(() => document.documentElement.style.setProperty('--tg-safe-area-inset-top', '50px'));
  await expect(page.locator('main')).toHaveCSS('padding-top', '50px');
  for (const name of ['Счета', 'Операции', 'Аналитика']) await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.getByText('Аккаунт FinOK пока не привязан.')).toBeVisible();
  expect(requests).toEqual(['/api/telegram/mini-app/session']);
});
