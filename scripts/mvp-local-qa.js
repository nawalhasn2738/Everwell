import 'dotenv/config';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import pg from 'pg';
import request from 'supertest';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import { processNextJob } from '../src/worker/queue.js';
import { withTenant, assertRuntimeRole } from '../src/db.js';
import { existingQaEnvironment } from './lib/existing-qa.js';

if (!process.argv.includes('--allow-write')) throw Error('Explicit synthetic QA write permission required');
if (process.argv.includes('--reuse-existing-test-credentials')) throw Error('Test-source credential reuse was removed; supply private QA credentials explicitly.');
const env = await existingQaEnvironment(process.env);
const small = JSON.parse(await readFile('tmp/ollama-small-results.json', 'utf8'));
assert.equal(small.status, 'passed');
assert.equal(small.target.branch, 'br-quiet-lab-bifm2056');
const qa = new URL(env.TEST_DATABASE_URL);
assert.notEqual(qa.hostname, new URL(process.env.DATABASE_URL_UNPOOLED).hostname);
function roleUrl(role) { const url = new URL(qa); url.username = role; url.password = role === 'everwell_app' ? env.OLLAMA_QA_APP_PASSWORD : env.OLLAMA_QA_WORKER_PASSWORD; return url.href; }
const pool = new pg.Pool({ connectionString: roleUrl('everwell_app'), max: 3 });
const worker = new pg.Pool({ connectionString: roleUrl('everwell_worker'), max: 2 });
const store = new (connectPgSimple(session))({ pool, tableName: 'sessions', createTableIfMissing: false, pruneSessionInterval: false });
const config = readConfig({ ...process.env, DATABASE_URL: qa.href, DATABASE_URL_UNPOOLED: qa.href,
  APP_DATABASE_URL: roleUrl('everwell_app'), WORKER_DATABASE_URL: roleUrl('everwell_worker'),
  NEON_BRANCH_ID: small.target.branch, NODE_ENV: 'development', COOKIE_SECURE: 'false', UPLOAD_STORAGE: 'local', NEON_AUTH_BASE_URL: '', UPLOAD_DIR: 'tmp/ollama-uploads' });
// Duplicate-request acceptance must reuse the original immutable recipe, even
// after the default policy changes. Serve-only exposes current defaults.
if (!process.argv.includes('--serve-only')) config.analysis = small.configuration;
const app = createApp({ config, pool, sessionStore: store });
const csrf = page => page.text.match(/name="_csrf" value="([a-f0-9]+)"/)[1];
const report = { checks: [], analysisId: small.analysisId, target: small.target };
const pass = name => { report.checks.push({ name, status: 'passed' }); console.log(name + ': passed'); };
async function login(role = 'admin', company = 'everwell-demo') {
  const agent = request.agent(app); const page = await agent.get('/login');
  await agent.post('/login').type('form').send({ _csrf: csrf(page), company, email: `${role}@everwell.local`, password: process.env.SEED_PASSWORD }).expect(302); return agent;
}
try {
  await assertRuntimeRole(pool); await assertRuntimeRole(worker);
  if (process.argv.includes('--serve-only')) {
    app.listen(3001, '127.0.0.1', () => console.log('Disposable QA app ready with current code at http://127.0.0.1:3001'));
    await new Promise(() => {});
  }
  const admin = await login(); const token = csrf(await admin.get('/'));
  await admin.get(`/analyses/${small.analysisId}/results`).expect(200); pass('completed live Ollama result display');
  const duplicate = await admin.post('/analyses').type('form').send({ _csrf: token, survey_id: small.surveyId }).expect(302);
  assert.equal(duplicate.headers.location, `/analyses/${small.analysisId}`); pass('duplicate analysis reuses immutable run');
  const rec = await admin.post(`/analyses/${small.analysisId}/recommendations`).type('form').send({ _csrf: token }).expect(302);
  report.recommendationId = rec.headers.location.split('/')[2];
  const repeated = await admin.post(`/analyses/${small.analysisId}/recommendations`).type('form').send({ _csrf: token }).expect(302);
  assert.equal(repeated.headers.location, rec.headers.location); pass('duplicate recommendation reuses immutable run');
  // The approved QA branch is exclusive to this runner; do not claim other work.
  const inspector = new pg.Client({ connectionString: qa.href });
  try { await inspector.connect(); const count = (await inspector.query("SELECT count(*)::int AS n FROM jobs WHERE status='pending'")).rows[0].n; assert.ok(count <= 1, 'Unrelated work present'); } finally { await inspector.end(); }
  await processNextJob(worker);
  const state = await admin.get(`${rec.headers.location}/status`).expect(200); assert.equal(state.body.status, 'completed');
  await admin.get(rec.headers.location).expect(200); pass('recommendation worker persistence and display');
  const result = await admin.get(`/analyses/${small.analysisId}/export?format=json`).expect(200);
  assert.equal(result.body.recommendationRun.status, 'completed'); assert.equal(result.body.sampleSize, 4);
  assert.equal(result.body.recommendationRun.recommendations.length, 0); assert.ok(result.body.lowSample);
  report.recommendationCount = 0; report.ruleCount = result.body.recommendationRun.rules.length;
  pass('low-sample recommendations suppressed without lowering thresholds');
  assert.equal(result.body.verification.status, 'verified_before_export');
  const csv = await admin.get(`/analyses/${small.analysisId}/export?format=csv`).expect(200); assert.match(csv.text, /method/); pass('verified JSON and CSV exports');
  const foreign = await login('admin', 'second-demo');
  for (const path of [`/analyses/${small.analysisId}/results`, `/analyses/${small.analysisId}/export`, rec.headers.location]) await foreign.get(path).expect(404);
  pass('foreign tenant results exports and recommendations denied');
  const viewer = await login('viewer'); const viewerToken = csrf(await viewer.get('/'));
  await viewer.post(`/analyses/${small.analysisId}/recommendations`).type('form').send({ _csrf: viewerToken }).expect(403); pass('Viewer recommendation write denied');
  const empty = await admin.post('/surveys').field('_csrf', token).field('reference_year', '2026').attach('file', Buffer.from('id,text\n1,\n'), 'mvp-empty-response.csv').expect(302);
  await admin.post(empty.headers.location).type('form').send({ _csrf: token, map_respondent_id: 'id', map_text: 'text' }).expect(302);
  const id = empty.headers.location.split('/')[2]; await admin.post('/analyses').type('form').send({ _csrf: token, survey_id: id }).expect(409); pass('empty response cannot enqueue AI');
  report.status = 'passed';
  await mkdir('tmp', { recursive: true }); await writeFile('tmp/mvp-phase2-results.json', JSON.stringify(report, null, 2));
  if (process.argv.includes('--serve')) {
    app.listen(3001, '127.0.0.1', () => console.log('Disposable QA browser app ready at http://127.0.0.1:3001'));
  } else { await store.close(); await pool.end(); await worker.end(); }
} catch (error) {
  report.status = 'failed'; report.failure = error.code || 'QA assertion failed; inspect sanitized log';
  await writeFile('tmp/mvp-phase2-results.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report)); await store.close(); await pool.end(); await worker.end(); process.exitCode = 1;
}
