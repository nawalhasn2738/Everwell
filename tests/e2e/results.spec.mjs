import { test, expect } from './lib/fixtures.mjs';
import { qaEnvironment } from './lib/environment.mjs';
import { auditScreen } from './lib/screens.mjs';

test('verified themes, sentiment, sample sizes and evidence-linked recommendations render', async ({ adminPage: page, qa }, testInfo) => {
  await qa.monitor(page); const env = await qaEnvironment();
  await page.goto(`/analyses/${env.settings.fixtures.positive}/results`);
  await expect(page.getByText(/^Sample size: 12; low sample: No;/)).toBeVisible(); await expect(page.getByText(/^Positive:/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Evidence-backed gap comparisons' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Coverage and uncertainty' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Test a simpler interface|Test clearer navigation/ })).toBeVisible();
  await auditScreen(page, testInfo, '05-results-recommendations');
  await page.getByRole('link', { name: /^source response / }).first().click();
  await expect(page).toHaveURL(/\/verbatims\?.*response=/); await expect(page.getByRole('status')).toContainText('Matched responses: 1');
  await expect(page.locator('q').first()).toContainText('interface');
});

test('low samples suppress recommendations and Viewer cannot access write/admin actions', async ({ viewerPage: page, foreignPage, qa }) => {
  await qa.monitor(page); await qa.monitor(foreignPage); const env = await qaEnvironment();
  await page.goto(`/analyses/${env.settings.fixtures.lowSample}/results`);
  await expect(page.getByRole('note').filter({ hasText: 'Low sample' })).toBeVisible();
  await expect(page.getByText(/No recommendation met the evidence and sample thresholds/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate gaps and recommendation hypotheses' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Documents', exact: true })).toHaveCount(0);
  qa.allowHttp(403, '/documents'); const denied = await page.goto('/documents'); expect(denied.status()).toBe(403);
  const foreignPath = `/analyses/${env.settings.fixtures.positive}/results`; qa.allowHttp(404, foreignPath);
  const response = await foreignPage.goto(foreignPath); expect(response.status()).toBe(404);
});
