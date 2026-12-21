import { test, expect } from './lib/fixtures.mjs';
import { auditScreen, uploadCsv, mapText, fieldSelect } from './lib/screens.mjs';
import { assertQueueExclusive } from './lib/environment.mjs';

test('CSV upload and mapping retain all respondents and show required mapping validation', async ({ adminPage: page, qa }, testInfo) => {
  await qa.monitor(page); await page.goto('/surveys'); await auditScreen(page, testInfo, '03-csv-upload');
  await assertQueueExclusive();
  await uploadCsv(page, `e2e-mapping-${process.env.E2E_RUN_ID}-${testInfo.project.name}.csv`, 'id,text\n1,Safe synthetic response one.\n2,Safe synthetic response two.\n3,Safe synthetic response three.\n');
  await auditScreen(page, testInfo, '03-csv-mapping');
  await fieldSelect(page, 'respondent_id').selectOption('');
  await page.getByRole('button', { name: 'Validate and save responses' }).click();
  expect(await fieldSelect(page, 'respondent_id').evaluate(el => el.validity.valueMissing)).toBe(true);
  expect(await fieldSelect(page, 'respondent_id').evaluate(el => el.validationMessage.length)).toBeGreaterThan(0);
  await fieldSelect(page, 'respondent_id').selectOption('id');
  for (const field of ['text', 'likes', 'dislikes']) await fieldSelect(page, field).selectOption('');
  await page.getByRole('button', { name: 'Validate and save responses' }).click();
  await expect(page.getByText(/Analysis blocked/)).toBeVisible();
  await page.getByRole('link', { name: 'Review mapping', exact: true }).click();
  await mapText(page); await expect(page.getByText(/Input records: 3; accepted respondents: 3; duplicate records: 0/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start background analysis' })).toBeVisible();
  // Rendering/upload coverage never starts a model job.
  await assertQueueExclusive();
});

test('malformed CSV and missing required response values are rejected in the UI', async ({ adminPage: page, qa }) => {
  await qa.monitor(page); await assertQueueExclusive(); qa.allowHttp(400, '/surveys');
  await page.goto('/surveys');
  await page.getByLabel('CSV file').setInputFiles({ name: 'e2e-malformed.csv', mimeType: 'text/csv', buffer: Buffer.from('id,text\n1,"unterminated') });
  await page.getByRole('button', { name: 'Upload and map columns' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/CSV|quote|parse/i);
  await uploadCsv(page, `e2e-missing-${process.env.E2E_RUN_ID}.csv`, 'id,text\n1,\n');
  await mapText(page); await expect(page.getByText(/Analysis blocked/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start background analysis' })).toHaveCount(0);
  await assertQueueExclusive();
});
