import { readFile } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import { test, expect } from './lib/fixtures.mjs';
import { qaEnvironment } from './lib/environment.mjs';
import { auditScreen, fieldSelect } from './lib/screens.mjs';
import { ensureCanary, canaryTexts } from './lib/canary.mjs';

test('verbatims support filters, pagination and keyboard/responsive navigation', async ({ adminPage: page, qa }, testInfo) => {
  await qa.monitor(page); const env = await qaEnvironment();
  await page.goto(`/analyses/${env.settings.fixtures.pagination}/verbatims`);
  await expect(page.getByRole('status')).toContainText('Matched responses: 1000 of 1000');
  await auditScreen(page, testInfo, '06-verbatims');
  await page.getByRole('link', { name: 'Next page', exact: true }).click(); await expect(page.getByRole('status')).toContainText('Page 2 of 20');
  await page.getByRole('link', { name: 'Previous page', exact: true }).click(); await expect(page.getByRole('status')).toContainText('Page 1 of 20');
  await fieldSelect(page, 'Sentiment').selectOption('negative'); await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/sentiment=negative/); await expect(page.getByRole('status')).toContainText('Matched responses: 500 of 1000');
});

test('HTML-like original source is escaped without executing or creating markup', async ({ adminPage: page, qa }, testInfo) => {
  await qa.monitor(page); const canary = await ensureCanary(page);
  await page.goto(`/analyses/${canary.analysisId}/verbatims`);
  for (const text of canaryTexts) await expect(page.getByText(text, { exact: true })).toBeVisible();
  await expect(page.locator('main tbody script,main tbody img,main tbody svg,main tbody b')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('06-escaped-source.png'), fullPage: true });
});

test('JSON and CSV download in the browser and retain all expected source data', async ({ adminPage: page, qa }, testInfo) => {
  await qa.monitor(page); const env = await qaEnvironment(); const id = env.settings.fixtures.pagination;
  await page.goto(`/analyses/${id}/results`); qa.allowDownload(`/analyses/${id}/export`);
  const download = async (name, extension) => {
    const pending = page.waitForEvent('download'); await page.getByRole('link', { name, exact: true }).click();
    const file = await pending; expect(file.suggestedFilename()).toBe(`everwell-analysis-${id}.${extension}`);
    const path = testInfo.outputPath(`verified-export.${extension}`); await file.saveAs(path); expect(await file.failure()).toBeNull();
    return readFile(path, 'utf8');
  };
  const json = JSON.parse(await download('Export verified JSON', 'json'));
  expect(json.verification.status).toBe('verified_before_export'); expect(json.sampleSize).toBe(1000); expect(json.verbatims).toHaveLength(1000);
  const csv = parse(await download('Export verified CSV', 'csv'), { columns: true });
  const csvVerbatims = csv.filter(r => r.record_type === 'verbatim'); expect(csvVerbatims).toHaveLength(1000);
  const source = parse(await readFile('examples/benchmarks/ollama-1000/survey.csv', 'utf8'), { columns: true });
  const tally = values => [...values.reduce((map, value) => map.set(value, (map.get(value) || 0) + 1), new Map())].sort((a, b) => a[0].localeCompare(b[0]));
  expect(tally(json.verbatims.map(r => r.originalFields.find(f => f.field === 'text').text))).toEqual(tally(source.map(r => r.text)));
  expect(tally(csvVerbatims.map(r => JSON.parse(r.references).originalFields.find(f => f.field === 'text').text))).toEqual(tally(source.map(r => r.text)));
  expect(csvVerbatims.map(r => r.id).sort()).toEqual(json.verbatims.map(r => r.id).sort());
  expect(new Set(json.verbatims.map(r => r.id)).size).toBe(1000);
});
