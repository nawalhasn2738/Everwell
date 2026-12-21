import { test, expect } from './lib/fixtures.mjs';
import { auditScreen } from './lib/screens.mjs';
import { qaEnvironment } from './lib/environment.mjs';
import { ensureCanary, processOwnedCanary } from './lib/canary.mjs';

test('analyses navigation and persisted completed progress render', async ({ adminPage: page, qa }, testInfo) => {
  await qa.monitor(page); await page.goto('/analyses');
  await expect(page.getByRole('heading', { name: 'Analyses', exact: true })).toBeVisible();
  await auditScreen(page, testInfo, '04-analyses');
  const env = await qaEnvironment(); await page.goto(`/analyses/${env.settings.fixtures.positive}`);
  await expect(page.locator('[data-status]')).toHaveText('completed'); await expect(page.locator('progress')).toHaveAttribute('value', '100');
  await page.getByRole('link', { name: 'Full results and recommendations' }).click(); await expect(page).toHaveURL(/\/results$/);
});

test('new queued and failed runs preserve the latest completed result', async ({ adminPage: page, qa }, testInfo) => {
  test.skip(testInfo.project.name === 'chromium-narrow', 'Owned queued/failure job runs once; narrow project reads persisted progress without another job.');
  await qa.monitor(page); const canary = await ensureCanary(page);
  await page.goto('/questionnaire'); const goals = page.getByLabel('Goals (required)', { exact: true });
  const original = await goals.inputValue(); expect(original.length).toBeLessThan(3800);
  const profile = page.getByLabel('Company profile (required)', { exact: true }); if (!(await profile.inputValue())) await profile.fill('Disposable synthetic browser QA company.');
  await goals.fill(`${original}\nSynthetic queued/failure browser case ${process.env.E2E_RUN_ID}.`);
  await page.getByRole('button', { name: 'Save company context' }).click();
  await expect(page.getByRole('status')).toContainText('Company context saved');
  await page.goto(`/surveys/${canary.surveyId}/validation`); await page.getByRole('button', { name: 'Start background analysis' }).click();
  const newer = page.url().split('/')[4]; expect(newer).not.toBe(canary.analysisId);
  await expect(page.locator('[data-status]')).toHaveText('queued'); await expect(page.locator('progress')).toHaveAttribute('value', '0');
  const poll = await page.waitForResponse(response => response.url().endsWith(`/analyses/${newer}/status`));
  expect((await poll.json()).status).toBe('queued');
  await page.screenshot({ path: testInfo.outputPath('04-owned-queued.png'), fullPage: true });
  await page.goto(`/analyses/latest/${canary.surveyId}`); await expect(page).toHaveURL(new RegExp(`/analyses/${canary.analysisId}/results$`));
  await processOwnedCanary(newer, true);
  await page.goto(`/analyses/${newer}`); await expect(page.locator('[data-status]')).toHaveText('failed'); await expect(page.getByRole('alert')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('04-owned-failed.png'), fullPage: true });
  await page.goto(`/analyses/latest/${canary.surveyId}`); await expect(page).toHaveURL(new RegExp(`/analyses/${canary.analysisId}/results$`));
  await testInfo.attach('owned-progress-fixtures', { body: JSON.stringify({ surveyId: canary.surveyId, completedAnalysisId: canary.analysisId, controlledFailedAnalysisId: newer, inferenceCallsAllowed: 0 }), contentType: 'application/json' });
});
