import { test, expect } from './lib/fixtures.mjs';
import { qaEnvironment, questionnaireSnapshot } from './lib/environment.mjs';
import { withTenant } from '../../src/db.js';
import { hash } from '../../src/analysis/util.js';
import { auditScreen } from './lib/screens.mjs';

test('saved questionnaire renders and invalid required fields receive browser validation', async ({ adminPage: page, qa }, testInfo) => {
  await qa.monitor(page); await page.goto('/questionnaire');
  const snapshot = await questionnaireSnapshot();
  // HTML textarea parsing normalizes stored CRLF to LF; preserve every other
  // character and compare the complete value rather than weakening the check.
  const textareaValue = value => (value || '').replace(/\r\n?/g, '\n');
  await expect(page.getByLabel('Company profile (required)', { exact: true })).toHaveValue(textareaValue(snapshot?.context.company_profile));
  await expect(page.getByLabel('Goals (required)', { exact: true })).toHaveValue(textareaValue(snapshot?.context.goals || snapshot?.context.goal));
  await auditScreen(page, testInfo, '02-questionnaire');
  await page.getByLabel('Goals (required)', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Save company context' }).click();
  expect(await page.getByLabel('Goals (required)', { exact: true }).evaluate(el => el.validity.valueMissing)).toBe(true);
  expect(await page.getByLabel('Goals (required)', { exact: true }).evaluate(el => el.validationMessage.length)).toBeGreaterThan(0);
  qa.allowHttp(400, '/questionnaire');
  await page.locator('form[action="/questionnaire"]').evaluate(form => { form.noValidate = true; });
  await page.getByRole('button', { name: 'Save company context' }).click();
  await expect(page.getByRole('alert')).toContainText('Company profile and goals are required');
  expect((await questionnaireSnapshot())?.version || 0).toBe(snapshot?.version || 0);
  await expect(page).toHaveURL(/\/questionnaire$/);
});

test('questionnaire submission appends a version and preserves historical analysis context', async ({ adminPage: page, qa }, testInfo) => {
  test.skip(testInfo.project.name === 'chromium-narrow', 'Persistent questionnaire edit executes once; the narrow project exercises the same form without another saved version.');
  await qa.monitor(page); await page.goto('/questionnaire');
  let before = await questionnaireSnapshot(); const env = await qaEnvironment();
  const company = (await env.appPool.query('SELECT id FROM companies WHERE slug=$1', [env.settings.accounts.company])).rows[0].id;
  const analysisId = env.settings.fixtures.positive;
  const saved = await withTenant(env.appPool, company, async db => (await db.query('SELECT questionnaire,questionnaire_version FROM analyses WHERE company_id=$1 AND id=$2', [company, analysisId])).rows[0]);
  if (!before) {
    await page.getByLabel('Company profile (required)', { exact: true }).fill('Disposable synthetic browser QA company.');
    await page.getByLabel('Goals (required)', { exact: true }).fill('Validate synthetic browser workflows without production data or inference.');
    await page.getByRole('button', { name: 'Save company context' }).click();
    await expect(page.getByRole('status')).toContainText('Company context saved');
    before = await questionnaireSnapshot();
  }
  const goals = page.getByLabel('Goals (required)', { exact: true });
  const original = await goals.inputValue(); expect(original.length).toBeLessThan(3800);
  const profile = page.getByLabel('Company profile (required)', { exact: true });
  if (!(await profile.inputValue())) await profile.fill('Disposable synthetic browser QA company.');
  await goals.fill(`${original}\nSynthetic browser QA revision ${process.env.E2E_RUN_ID}.`);
  await page.getByRole('button', { name: 'Save company context' }).click();
  await expect(page.getByRole('status')).toContainText('Company context saved');
  const after = await questionnaireSnapshot(); expect(after.version).toBe(before.version + 1);
  await expect(goals).toHaveValue(`${original}\nSynthetic browser QA revision ${process.env.E2E_RUN_ID}.`);
  await page.screenshot({ path: testInfo.outputPath('02-saved-version.png'), fullPage: true });
  const historical = await withTenant(env.appPool, company, async db => (await db.query('SELECT context FROM questionnaires WHERE company_id=$1 AND version=$2', [company, before.version])).rows[0]);
  expect(hash(historical.context)).toBe(hash(before.context));
  const currentAnalysis = await withTenant(env.appPool, company, async db => (await db.query('SELECT questionnaire,questionnaire_version FROM analyses WHERE company_id=$1 AND id=$2', [company, analysisId])).rows[0]);
  expect(currentAnalysis).toEqual(saved);
});
