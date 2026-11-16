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
