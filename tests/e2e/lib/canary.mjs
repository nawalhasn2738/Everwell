import { readFile, writeFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { qaEnvironment, assertQueueExclusive } from './environment.mjs';
import { uploadCsv, mapText } from './screens.mjs';
import { withTenant } from '../../../src/db.js';
import { processNextJob } from '../../../src/worker/queue.js';
import { createAnalysisProvider } from '../../../src/analysis/provider.js';
import { analysisError } from '../../../src/analysis/util.js';

const statePath = qa => qa.mode === 'local-pglite' ? `${qa.localRoot}/html-canary.json` : 'tmp/e2e/html-canary.json';
export const canaryTexts = ['<script/>', '<b>x</b>', '<img/>', '&lt;x&gt;'];
export async function processOwnedCanary(analysisId, fail = false) {
  const qa = await qaEnvironment();
  const company = (await qa.appPool.query('SELECT id FROM companies WHERE slug=$1', [qa.settings.accounts.company])).rows[0].id;
  const analysis = await withTenant(qa.appPool, company, async db => (await db.query('SELECT a.job_id,s.filename FROM analyses a JOIN surveys s ON s.company_id=a.company_id AND s.id=a.survey_id WHERE a.company_id=$1 AND a.id=$2', [company, analysisId])).rows[0]);
  expect(analysis.filename).toMatch(/^e2e-html-canary-/);
  expect(await assertQueueExclusive(analysis.job_id)).toBe(1);
  await processNextJob(qa.workerPool, { providerFactory: config => {
    if (fail) throw analysisError('Controlled browser QA worker failure', { status: 409 });
    if (config.provider !== 'ollama') throw Error('E2E canary forbids external providers');
    const provider = createAnalysisProvider(config);
    const forbidden = async () => { throw analysisError('Short browser QA canary unexpectedly requested inference', { status: 409 }); };
    return { provenance: provider.provenance, embed: forbidden, json: forbidden };
  } });
  await assertQueueExclusive();
}

export async function ensureCanary(page) {
  const qa = await qaEnvironment();
  const stateFile = statePath(qa);
  let state;
  try { state = JSON.parse(await readFile(stateFile, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (state) {
    expect(state.target).toEqual(qa.settings.target); expect(state.completed).toBe(true);
    return state;
  }
  await assertQueueExclusive();
  const filename = `e2e-html-canary-${process.env.E2E_RUN_ID}.csv`;
  await uploadCsv(page, filename, 'id,text\n' + canaryTexts.map((text, i) => `${i + 1},${text}`).join('\n'));
  const surveyId = page.url().split('/')[4];
  await mapText(page); await expect(page.getByText(/accepted respondents: 4/)).toBeVisible();
  await page.getByRole('button', { name: 'Start background analysis' }).click();
  const analysisId = page.url().split('/')[4];
  state = { target: qa.settings.target, surveyId, analysisId, completed: false, sourceRows: 4, modelCallsAllowed: 0 };
  await writeFile(stateFile, JSON.stringify(state, null, 2), { flag: 'wx' });
  await processOwnedCanary(analysisId);
  await page.goto(`/analyses/${analysisId}`); await expect(page.locator('[data-status]')).toHaveText('completed');
  state.completed = true; await writeFile(stateFile, JSON.stringify(state, null, 2));
  return state;
}
