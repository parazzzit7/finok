import { test, expect } from '@playwright/test';
test('AI consent is explicit, persisted, reversible and fails safely', async ({ page }, info) => {
  test.skip(!['iphone-393', 'desktop-1440'].includes(info.project.name), 'Consent scope: requested viewports only');
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { (window as any).Telegram = { WebApp: { initData: 'synthetic', themeParams: {}, ready() {}, expand() {} } }; });
  await page.route('https://telegram.org/js/telegram-web-app.js', r => r.fulfill({ body: '' }));
  let enabled = false, version = '0', mutations = 0, failNext = false;
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    expect(path.startsWith('/api/telegram/mini-app/')).toBe(true);
    if (path.endsWith('/session')) return route.fulfill({ json: { ok: true, authenticated: true } });
    if (path.endsWith('/bootstrap')) return route.fulfill({ json: { accounts: [], categories: [], operations: [], analytics: { operation_count: 0, total_balance: [], totals: [], categories: [] } } });
    if (path.endsWith('/preferences')) {
      if (request.method() === 'PATCH') {
        mutations++; const input = request.postDataJSON(); expect(input.telegram_user_id).toBeUndefined(); expect(input.version).toBe(version);
        if (failNext) { failNext = false; return route.fulfill({ status: 500, json: { ok: false, error: 'internal_error' } }); }
        if (input.enabled) expect(input.consent_version).toBe('lavi-ai-1');
        enabled = input.enabled; version = String(Number(version) + 1);
      }
      return route.fulfill({ json: { ok: true, preferences: { ai_parser_enabled: enabled, ai_consent_version: enabled ? 'lavi-ai-1' : null, version } } });
    }
    throw new Error('Unexpected finance mutation');
  });
  await page.goto('/telegram'); await expect(page.getByText('Начнём с первого счёта')).toBeVisible();
  await page.getByRole('button', { name: 'Счета', exact: true }).click();
  const toggle = page.getByRole('switch', { name: 'Умное распознавание сообщений' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false'); await expect(toggle).toBeEnabled(); expect(mutations).toBe(0);
  await toggle.click(); await expect(page.getByRole('group', { name: 'Согласие на AI-распознавание' })).toBeVisible();
  await expect(page.getByText(/Текст нераспознанного сообщения может быть передан/)).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-checked', 'false'); expect(mutations).toBe(0);
  await page.getByRole('button', { name: 'Не сейчас', exact: true }).click(); expect(mutations).toBe(0);
  await toggle.click(); await page.getByRole('button', { name: 'Согласен, включить' }).click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true'); expect(mutations).toBe(1);
  await page.screenshot({ path: `/private/tmp/lavi06-consent-${info.project.name}.png`, fullPage: true });
  await page.reload(); await page.getByRole('button', { name: 'Счета', exact: true }).click(); await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await toggle.click(); await expect(toggle).toHaveAttribute('aria-checked', 'false');
  failNext = true; await toggle.click(); await page.getByRole('button', { name: 'Согласен, включить' }).click();
  await expect(page.getByRole('region', { name: 'Умное распознавание сообщений' }).getByRole('alert')).toContainText('Не удалось сохранить'); await expect(toggle).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect(await toggle.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  expect(errors).toEqual([]); await expect(page).toHaveTitle(/FinOK/);
  await page.screenshot({ path: `/private/tmp/lavi06-consent-error-${info.project.name}.png`, fullPage: true });
});
