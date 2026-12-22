import 'dotenv/config';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import pg from 'pg';
import { hash } from '../../../src/analysis/util.js';
import { existingQaEnvironment } from '../../../scripts/lib/existing-qa.js';
import { withTenant } from '../../../src/db.js';
import { createAnalysisRepository } from '../../../src/repositories/analyses.js';
import { localBrowserEnvironment } from './local-database.mjs';

let cached;
export async function qaEnvironment() {
  if (cached) return cached;
  if (process.env.E2E_LOCAL_QA === '1') { cached = await localBrowserEnvironment(); return cached; }
  try {
    const file = resolve(process.env.E2E_QA_CONFIG || 'tmp/e2e/qa.local.json');
    const settings = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
    assert.equal(settings.allowQaWrites, true, 'Explicit QA configuration required even for login/session writes');
    assert.equal(settings.baseURL, 'http://127.0.0.1:3107');
    assert.equal(settings.target.project, 'wandering-sky-60616421');
    assert.equal(settings.target.branch, 'br-quiet-lab-bifm2056');
    assert.equal(settings.target.database, 'neondb');
    assert.notEqual(settings.reuseExistingTestCredentials, true, 'Test-source credential reuse was removed; supply private QA credentials and disable the obsolete option.');
    if (settings.credentialFile && process.env.OLLAMA_QA_CREDENTIAL_FILE && settings.credentialFile !== process.env.OLLAMA_QA_CREDENTIAL_FILE) throw Error('Conflicting explicit QA credential files');
    const env = await existingQaEnvironment({ ...process.env, ...(settings.credentialFile ? { OLLAMA_QA_CREDENTIAL_FILE: settings.credentialFile } : {}) });
    assert.equal(env.LLM_PROVIDER, 'ollama'); assert.equal(env.OLLAMA_BASE_URL, 'http://localhost:11434');
    const qa = new URL(env[settings.databaseEnv || 'TEST_DATABASE_URL']);
    const production = new URL(env.DATABASE_URL_UNPOOLED);
    const normalize = host => host.replace('-pooler', '');
    assert.notEqual(normalize(qa.hostname), normalize(production.hostname));
    const metadata = async path => {
      assert.ok(Date.now() - (await stat(path)).mtimeMs < 30 * 60 * 1000, 'Refresh QA metadata before browser testing');
      return JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
    };
    const branch = await metadata(settings.branchMetadataFile), computes = await metadata(settings.computeMetadataFile);
    assert.equal(branch.id, settings.target.branch); assert.equal(branch.project_id, settings.target.project);
    assert.equal(branch.default, false); assert.equal(branch.primary, false);
    assert.ok(computes.some(c => c.branch_id === branch.id && normalize(c.host) === normalize(qa.hostname)));
    const roleUrl = (role, secret) => { assert.ok(secret); const url = new URL(qa); url.username = role; url.password = secret; return url.href; };
    const appUrl = roleUrl('everwell_app', env.OLLAMA_QA_APP_PASSWORD);
    const workerUrl = roleUrl('everwell_worker', env.OLLAMA_QA_WORKER_PASSWORD);
    assert.ok(env.SEED_PASSWORD && settings.accounts.admin && settings.accounts.viewer && settings.accounts.company && settings.accounts.foreignCompany);
    cached = { settings, env, qa, appUrl, workerUrl, endpointHash: hash(normalize(qa.hostname)),
      appPool: new pg.Pool({ connectionString: appUrl, max: 2, connectionTimeoutMillis: 10000 }),
      workerPool: new pg.Pool({ connectionString: workerUrl, max: 2, connectionTimeoutMillis: 10000 }) };
    return cached;
  } catch { throw Error('E2E QA configuration/identity is unavailable or unsafe. Refresh QA metadata and explicit private configuration; no browser writes allowed.'); }
}

export async function assertQueueExclusive(ownedJobId = null) {
  const qa = await qaEnvironment();
  if (qa.mode === 'local-pglite') {
    const rows = (await qa.inspectionPool.query("SELECT id,status FROM jobs WHERE status IN ('pending','running')")).rows;
    assert.ok(rows.every(row => row.id === ownedJobId), 'Unrelated local fixture job present'); return rows.length;
  }
  const client = new pg.Client({ connectionString: qa.qa.href, connectionTimeoutMillis: 10000 });
  try {
    await client.connect();
    const rows = (await client.query("SELECT id,status FROM jobs WHERE status IN ('pending','running')")).rows;
    assert.ok(rows.every(row => row.id === ownedJobId), 'Unrelated QA jobs are present; browser writes stopped');
    return rows.length;
  } finally { await client.end(); }
}

export async function preflight() {
  const qa = await qaEnvironment(), roles = [];
  if (qa.mode === 'local-pglite') return qa.identity;
  for (const [pool, expected] of [[qa.appPool, 'everwell_app'], [qa.workerPool, 'everwell_worker']]) {
    const role = (await pool.query('SELECT current_user,current_database() AS database,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user')).rows[0];
    assert.equal(role.current_user, expected); assert.equal(role.database, qa.settings.target.database);
    assert.equal(role.rolsuper, false); assert.equal(role.rolbypassrls, false); roles.push(role);
  }
  const pendingOrRunningJobs = await assertQueueExclusive();
  const company = (await qa.appPool.query('SELECT id FROM companies WHERE slug=$1', [qa.settings.accounts.company])).rows[0];
  assert.ok(company);
  const repository = createAnalysisRepository(qa.appPool), fixtures = {};
  for (const [key, id] of Object.entries(qa.settings.fixtures)) {
    const analysis = await repository.find(company.id, id);
    assert.ok(analysis && analysis.status === 'completed');
    fixtures[key] = { analysisId: id, surveyId: analysis.survey_id, sampleSize: analysis.result.sampleSize,
      questionnaireVersion: analysis.questionnaire_version, questionnaireHash: hash(analysis.questionnaire) };
  }
  const result = { target: qa.settings.target, endpointHash: qa.endpointHash, roles, pendingOrRunningJobs, baseURL: qa.settings.baseURL,
    fixtures, observedAt: new Date().toISOString(), runId: process.env.E2E_RUN_ID };
  await mkdir('tmp/e2e', { recursive: true });
  await writeFile(`tmp/e2e/preflight-${process.env.E2E_RUN_ID}.json`, JSON.stringify(result, null, 2));
  return result;
}

export async function closeQaPools() {
  if (cached) { await cached.appPool.end(); await cached.workerPool.end(); cached = null; }
}

export async function questionnaireSnapshot() {
  const qa = await qaEnvironment();
  const company = (await qa.appPool.query('SELECT id FROM companies WHERE slug=$1', [qa.settings.accounts.company])).rows[0];
  return withTenant(qa.appPool, company.id, async db => (await db.query('SELECT version,context FROM questionnaires WHERE company_id=$1 ORDER BY version DESC LIMIT 1', [company.id])).rows[0]);
}
