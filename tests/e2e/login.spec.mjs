import { test, expect } from './lib/fixtures.mjs';
import { login, verifyEndpoint } from './lib/auth.mjs';
import { qaEnvironment } from './lib/environment.mjs';
import { auditScreen } from './lib/screens.mjs';

test('login renders with keyboard, labels, focus and responsive layout', async ({ page, qa }, testInfo) => {
  await verifyEndpoint(page.request); await qa.monitor(page); await page.goto('/login');
  await expect(page.getByLabel('Company slug')).toBeVisible(); await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password');
  await auditScreen(page, testInfo, '01-login');
});

test('invalid login is rejected and unauthenticated protected navigation redirects', async ({ page, qa }) => {
  await qa.monitor(page); qa.allowHttp(401, '/login');
  await page.goto('/analyses'); await expect(page).toHaveURL(/\/login$/);
  const env = await qaEnvironment();
  await page.getByLabel('Company slug').fill(env.settings.accounts.company); await page.getByLabel('Email', { exact: true }).fill('invalid-e2e-user@everwell.local');
  await page.getByLabel('Password', { exact: true }).fill('not-a-real-account-password');
  const rejection = page.waitForResponse(response => response.url().endsWith('/login') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  expect((await rejection).status()).toBe(401);
  await expect(page.getByRole('alert')).toHaveText('Invalid company, email or password.');
  await page.goto('/analyses'); await expect(page).toHaveURL(/\/login$/);
});

test('valid login persists across navigation and logout removes protected access', async ({ page, qa }) => {
  await login(page); await qa.monitor(page);
  await page.getByRole('link', { name: 'Analyses & results', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Analyses', exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click(); await expect(page).toHaveURL(/\/login$/);
  await page.goto('/analyses'); await expect(page).toHaveURL(/\/login$/);
});
