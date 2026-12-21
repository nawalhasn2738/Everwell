import 'dotenv/config';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import pg from 'pg';
import request from 'supertest';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { existingQaEnvironment } from './lib/existing-qa.js';

if (process.argv.includes('--reuse-existing-test-credentials')) throw new Error('Test-source credential reuse was removed; supply private QA credentials explicitly.');
import { readConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { assertRuntimeRole } from '../src/db.js';

// Authenticated read/export recovery only: no uploads, queue work, model calls,
// migrations, role changes or historical result mutations.
const input = process.argv.find(a => a.startsWith('--report='))?.slice(9);
assert.match(input || '', /^tmp\/[a-zA-Z0-9._-]+\.json$/);
const previous = JSON.parse(await readFile(input, 'utf8'));
assert.equal(previous.target.branch, 'br-quiet-lab-bifm2056');
const env = await existingQaEnvironment(process.env);
const qa = new URL(env.TEST_DATABASE_URL), identity = JSON.parse(await readFile('tmp/mvp-qa-preflight.json', 'utf8'));
assert.equal(identity.endpointSha256, createHash('sha256').update(qa.hostname.replace('-pooler', '')).digest('hex'));
assert.notEqual(qa.hostname.replace('-pooler', ''), new URL(env.DATABASE_URL_UNPOOLED).hostname.replace('-pooler', ''));
qa.username = 'everwell_app'; qa.password = env.OLLAMA_QA_APP_PASSWORD;
const pool = new pg.Pool({ connectionString: qa.href, max: 2, connectionTimeoutMillis: 10000 });
const store = new (connectPgSimple(session))({ pool, tableName: 'sessions', createTableIfMissing: false, pruneSessionInterval: false });
const config = readConfig({ ...env, DATABASE_URL: qa.href, DATABASE_URL_UNPOOLED: qa.href, APP_DATABASE_URL: qa.href,
  WORKER_DATABASE_URL: qa.href, NEON_BRANCH_ID: previous.target.branch, NODE_ENV: 'development', COOKIE_SECURE: 'false', UPLOAD_STORAGE: 'local', NEON_AUTH_BASE_URL: '' });
const app = createApp({ config, pool, sessionStore: store });
const token = response => response.text.match(/name="_csrf" value="([a-f0-9]+)"/)[1];
const started = Date.now();
const report = { target: previous.target, analysisId: previous.analysisId, status: 'running', mode: 'fresh authenticated HTTP export verification of existing completed run', modelCalls: 0 };
try {
  await assertRuntimeRole(pool);
  async function login(company, role = 'admin') {
    const agent = request.agent(app), page = await agent.get('/login').expect(200);
    await agent.post('/login').type('form').send({ _csrf: token(page), company, email: `${role}@everwell.local`, password: env.SEED_PASSWORD, provider: 'local' }).expect(302);
    return agent;
  }
  const admin = await login('everwell-demo');
  const state = await admin.get(`/analyses/${previous.analysisId}/status`).expect(200); assert.equal(state.body.status, 'completed');
  const result = (await admin.get(`/analyses/${previous.analysisId}/export?format=json`).expect(200)).body;
  const csv = await admin.get(`/analyses/${previous.analysisId}/export?format=csv`).expect(200);
  const rows = parse(csv.text, { columns: true });
  const bytes = await readFile('examples/benchmarks/ollama-1000/survey.csv');
  const manifest = JSON.parse(await readFile('examples/benchmarks/ollama-1000/manifest.json', 'utf8'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest.files['survey.csv']);
  const sources = parse(bytes, { columns: true });
  assert.equal(result.sampleSize, 1000); assert.equal(result.verbatims.length, 1000); assert.equal(new Set(result.verbatims.map(r => r.id)).size, 1000);
  assert.equal(result.sentiment.positive + result.sentiment.negative + result.sentiment.neutral, 1000);
  assert.equal(rows.filter(r => r.record_type === 'verbatim').length, 1000);
  assert.equal(result.verification.status, 'verified_before_export');
  const tally = values => [...values.reduce((map, value) => map.set(value, (map.get(value) || 0) + 1), new Map())].sort((a, b) => a[0].localeCompare(b[0]));
  assert.deepEqual(tally(result.verbatims.map(r => r.originalFields.find(f => f.field === 'text').text)), tally(sources.map(r => r.text)));
  const foreign = await login('second-demo');
  for (const path of ['results', 'export?format=json', 'export?format=csv']) await foreign.get(`/analyses/${previous.analysisId}/${path}`).expect(404);
  const viewer = await login('everwell-demo', 'viewer'); const csrf = token(await viewer.get('/'));
  await viewer.get(`/analyses/${previous.analysisId}/results`).expect(200);
  await viewer.post(`/analyses/${previous.analysisId}/recommendations`).type('form').send({ _csrf: csrf }).expect(403);
  report.accounting = { sourceRespondents: sources.length, exportedRespondents: result.verbatims.length, csvVerbatimRows: 1000, uniqueSourceIds: 1000, sourceTextMultisetMatched: true };
  report.verification = result.verification; report.provenance = result.provenance; report.sentiment = result.sentiment;
  report.exports = { jsonSha256: createHash('sha256').update(JSON.stringify(result)).digest('hex'), csvSha256: createHash('sha256').update(csv.text).digest('hex'), csvBytes: Buffer.byteLength(csv.text) };
  report.foreignTenantDenied = true; report.viewerWritesDenied = true; report.status = 'passed';
} catch (error) { report.status = 'failed'; report.failure = { code: error.code, reason: 'Authenticated export verification failed; no model work rerun' }; process.exitCode = 1; }
finally {
  report.elapsedSeconds = (Date.now() - started) / 1000;
  await writeFile(input.replace(/\.json$/, '-export-verification.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report)); await store.close(); await pool.end();
}
