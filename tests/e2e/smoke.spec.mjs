import { test, expect } from '@playwright/test';
import { login, verifyEndpoint } from './lib/auth.mjs';
import { closeQaPools } from './lib/environment.mjs';

test.afterAll(closeQaPools);
test('safe login smoke uses the verified QA application in a real browser', async ({ page }, testInfo) => {
  await verifyEndpoint(page.request);
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Log in', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('login-smoke.png'), fullPage: true, mask: [page.locator('input[type=password]')] });
  await login(page);
  await page.getByRole('link', { name: 'Analyses & results', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Analyses', exact: true })).toBeVisible();
});
