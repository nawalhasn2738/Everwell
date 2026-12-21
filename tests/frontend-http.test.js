import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import session from 'express-session';
import request from 'supertest';
import { parse } from 'csv-parse/sync';
import { migrate } from '../scripts/migrate.js';
import { provisionRoles } from '../scripts/roles.js';
import { databaseTestCredentials } from './fixtures/database-credentials.js';
import { createApp } from '../src/app.js';
import { analysisConfig } from '../src/analysis/config.js';
import { ingestionConfig } from '../src/ingestion/config.js';
import { processNextJob } from '../src/worker/queue.js';
import { testProvider } from './fixtures/analysis-provider.js';
import { hash, login, token } from './helpers.js';
import { createAnalysisRepository } from '../src/repositories/analyses.js';
import { withTenant } from '../src/db.js';

test('Phase 6 persisted six-screen workflow and verified exports', async t => {
  const database = new PGlite({ extensions: { vector } });
  const pool = new pg.Pool({ ...createPgConfig(database), max: 1 });
  const directory = await mkdtemp(join(tmpdir(), 'everwell-frontend-'));
  const role = async name => { await pool.query('RESET ROLE'); if (name) await pool.query(`SET ROLE ${name}`); };
  let company, surveyId, analysisId, recId, sourceResult;
  const store = new session.MemoryStore();
  try {
    await migrate(pool);
    await provisionRoles(pool, databaseTestCredentials({}));
    for (const slug of ['a','b']) {
      const cid = (await pool.query('INSERT INTO companies(slug,name) VALUES($1,$1) RETURNING id', [slug])).rows[0].id;
      if (slug === 'a') company = cid;
      for (const r of ['admin','analyst','viewer']) await pool.query('INSERT INTO users(company_id,email,password_hash,role) VALUES($1,$2,$3,$4)', [cid, `${r}@test.local`, hash, r]);
    }
    await role('everwell_app');
    const app = createApp({ pool, sessionStore: store, config: { sessionSecret: 'phase-six-test-session-secret-long-enough', cookieSecure: false, trustProxy: false, production: false, uploadDir: directory, ingestion: ingestionConfig({}), analysis: analysisConfig({}) } });
    const { agent } = await login(app, 'admin', 'a');
    const csrf = token(await agent.get('/'));
    const form = { _csrf: csrf, base_version: '0', company_profile: 'A survey company', goals: 'Improve usability', competitors: '', pain_points: '', area_ui_clutter_expectation: 'strong', area_ui_clutter_statement: 'A simple interface is a strength.' };

    await t.test('navigation, authenticated empty states and public assets', async () => {
      await agent.get('/').expect(200).expect(/Questionnaire/);
      await agent.get('/analyses').expect(200).expect(/No analyses yet/);
      await agent.get('/surveys').expect(200);
      await request(app).get('/assets/app.css').expect(200).expect(/focus/);
      await request(app).get('/assets/progress.js').expect(200).expect(/textContent/);
      await agent.get('/assets/.env').expect(404);
      await request(app).get('/questionnaire').expect(302).expect('Location', '/login');
    });
    await t.test('questionnaire creates immutable versions, is idempotent and rejects stale edits', async () => {
      await agent.get('/questionnaire').expect(200).expect(/Not saved yet/);
      await agent.post('/questionnaire').type('form').send({ ...form, goals: '' }).expect(400).expect(/A survey company/);
      await agent.post('/questionnaire').type('form').send(form).expect(302);
      await agent.post('/questionnaire').type('form').send(form).expect(302);
      await agent.get('/questionnaire').expect(200).expect(/Current version: <strong>1/);
      await agent.post('/questionnaire').type('form').send({ ...form, base_version: '1', goals: 'Improve accessibility' }).expect(302);
      await agent.post('/questionnaire').type('form').send({ ...form, base_version: '1', goals: 'Stale draft' }).expect(409).expect(/Stale draft/).expect(/Reload/);
      await agent.get('/questionnaire').expect(200).expect(/Improve accessibility/).expect(/Current version: <strong>2/);
      await role();
      assert.equal((await pool.query('SELECT * FROM questionnaires WHERE company_id=$1', [company])).rowCount, 2);
      await assert.rejects(database.query('UPDATE questionnaires SET context=$2 WHERE company_id=$1', [company, {}]), /immutable|append|version/i);
      await role('everwell_app');
    });
    await t.test('upload, mapping, validation and generation previews use persisted data', async () => {
      const text = 'id,year,text,private\n' + Array.from({ length: 60 }, (_, i) => `${i},${i === 0 ? '' : i === 1 ? 1950 : 1999},The UI feels cluttered with too many steps.,UNMAPPED_PRIVATE_CANARY`).join('\n');
      const upload = await agent.post('/surveys').field('_csrf', csrf).field('reference_year', '2026').attach('file', Buffer.from(text), 'frontend.csv').expect(302);
      surveyId = upload.headers.location.split('/')[2];
      await agent.get(upload.headers.location).expect(200).expect(/Map/);
      await agent.post(`/surveys/${surveyId}/mapping`).type('form').send({ _csrf: csrf, map_respondent_id: 'id', map_birth_year: 'year', map_text: 'text' }).expect(302);
      await agent.get(`/surveys/${surveyId}/validation`).expect(200).expect(/Unknown/).expect(/Boomers/).expect(/60/);
    });
    await t.test('malformed uploads and conflicting duplicate/missing fields show errors and block analysis', async () => {
      await agent.post('/surveys').field('_csrf', csrf).attach('file', Buffer.from('id,text\n1,"unclosed'), 'broken.csv').expect(400);
      const text = 'id,year,text\n1,1999,First response\n1,2000,Conflicting duplicate\n,not-a-year,Missing respondent';
      const uploaded = await agent.post('/surveys').field('_csrf', csrf).attach('file', Buffer.from(text), 'invalid.csv').expect(302);
      const id = uploaded.headers.location.split('/')[2];
      await agent.post(`/surveys/${id}/mapping`).type('form').send({ _csrf: csrf, map_respondent_id: 'id', map_birth_year: 'year', map_text: 'text' }).expect(302);
      const report = await agent.get(`/surveys/${id}/validation`).expect(200);
      assert.match(report.text, /Analysis blocked/); assert.match(report.text, /duplicate/i); assert.match(report.text, /Errors/);
      assert.doesNotMatch(report.text, /<button>Start background analysis/);
      await agent.post('/analyses').type('form').send({ _csrf: csrf, survey_id: id }).expect(409);
    });
    await t.test('duplicate submissions reuse queued analysis; progress and incomplete exports are safe', async () => {
      const started = await agent.post('/analyses').type('form').send({ _csrf: csrf, survey_id: surveyId }).expect(302);
      analysisId = started.headers.location.split('/')[2];
      await agent.post('/analyses').type('form').send({ _csrf: csrf, survey_id: surveyId }).expect(302).expect('Location', started.headers.location);
      await agent.get(`/analyses/${analysisId}`).expect(200).expect(/queued/).expect(/data-status-url/);
      const status = await agent.get(`/analyses/${analysisId}/status`).expect(200);
      assert.equal(status.body.status, 'queued');
      await agent.get(`/analyses/latest/${surveyId}`).expect(404);
      for (const path of ['results','verbatims','export?format=json','export?format=csv']) await agent.get(`/analyses/${analysisId}/${path}`).expect(409);
      await agent.get('/analyses').expect(200).expect(/frontend.csv/).expect(/queued/);
      await agent.post('/questionnaire').type('form').send({ ...form, base_version: '2', goals: 'Later context' }).expect(302);
    });
    await t.test('worker completion renders verified results and exact source links', async () => {
      await role('everwell_worker'); await processNextJob(pool, { providerFactory: () => testProvider() }); await role('everwell_app');
      const status = await agent.get(`/analyses/${analysisId}/status`).expect(200);
      assert.equal(status.body.status, 'completed');
      const page = await agent.get(`/analyses/${analysisId}/results`).expect(200);
      assert.match(page.text, /Company context version: 2/); assert.match(page.text, /Export verified JSON/);
      assert.match(page.text, /verbatims\?theme=t1&amp;response=/); assert.match(page.text, /Low sample/i);
      await agent.get('/analyses').expect(200).expect(/Results/).expect(/Verbatims/);
      await agent.get(`/analyses/latest/${surveyId}`).expect(302).expect('Location', `/analyses/${analysisId}/results`);
      const owner = await withTenant(pool, company, async db => (await db.query("SELECT * FROM users WHERE company_id=$1 AND role='admin'", [company])).rows[0]);
      const newer = await createAnalysisRepository(pool).enqueue(owner, surveyId, analysisConfig({ CLUSTER_SIMILARITY_THRESHOLD: '0.8' }));
      await agent.get(`/analyses/latest/${surveyId}`).expect(302).expect('Location', `/analyses/${analysisId}/results`);
      await role();
      await pool.query("UPDATE jobs SET status='failed' WHERE id=(SELECT job_id FROM analyses WHERE id=$1)", [newer]);
      await pool.query("UPDATE analyses SET status='failed' WHERE id=$1", [newer]);
      await role('everwell_app');
      await agent.get(`/analyses/latest/${surveyId}`).expect(302).expect('Location', `/analyses/${analysisId}/results`);
      const link = page.text.match(/href="(\/analyses\/[^\"]+\/verbatims\?theme=t1&amp;response=[^\"]+)"/)[1].replaceAll('&amp;', '&');
      await agent.get(link.split('#')[0]).expect(200).expect(/Matched responses: 1 of 60/);
    });
    await t.test('verbatim filters, pagination and original mapped cells survive refresh', async () => {
      const page = await agent.get(`/analyses/${analysisId}/verbatims`).expect(200);
      assert.match(page.text, /Page 1 of 2/); assert.match(page.text, /original CSV cell/);
      assert.doesNotMatch(page.text, /UNMAPPED_PRIVATE_CANARY/);
      await agent.get(`/analyses/${analysisId}/verbatims?page=2`).expect(200).expect(/Page 2 of 2/);
      await agent.get(`/analyses/${analysisId}/verbatims?segment=Unknown`).expect(200).expect(/Matched responses: 1 of 60/).expect(/Low sample/);
      await agent.get(`/analyses/${analysisId}/verbatims?sentiment=invalid`).expect(400);
      await agent.get(`/analyses/${analysisId}/verbatims?theme=foreign`).expect(400);
    });
    await t.test('recommendation jobs show progress, audit, hypotheses and verified exports', async () => {
      const started = await agent.post(`/analyses/${analysisId}/recommendations`).type('form').send({ _csrf: csrf }).expect(302);
      recId = started.headers.location.split('/')[2];
      await agent.post(`/analyses/${analysisId}/recommendations`).type('form').send({ _csrf: csrf }).expect(302).expect('Location', started.headers.location);
      await agent.get(`/recommendations/${recId}/status`).expect(200).expect(r => assert.equal(r.body.status, 'queued'));
      await agent.get(`/analyses/${analysisId}/results`).expect(200).expect(/No partial recommendations/);
      await role('everwell_worker'); await processNextJob(pool); await role('everwell_app');
      await agent.get(`/analyses/${analysisId}/results`).expect(200).expect(/hypothes/i).expect(/Rule/);
      const json = await agent.get(`/analyses/${analysisId}/export?format=json`).expect(200).expect('Content-Type', /json/).expect('Content-Disposition', /attachment/);
      assert.equal(json.body.sampleSize, 60); assert.equal(json.body.analysis.questionnaireVersion, 2);
      assert.equal(json.body.recommendationRun.status, 'completed'); assert.equal(json.body.verbatims.length, 60);
      assert.doesNotMatch(json.text, /UNMAPPED_PRIVATE_CANARY|file_path|password_hash|sessionSecret/);
      const csv = await agent.get(`/analyses/${analysisId}/export?format=csv`).expect(200).expect('Content-Type', /csv/);
      const rows = parse(csv.text, { columns: true });
      assert.equal(rows.filter(r => r.record_type === 'verbatim').length, 60);
      assert.ok(rows.some(r => r.record_type === 'rule_audit'));
      await agent.get(`/analyses/${analysisId}/export?format=xml`).expect(400);
    });
    await t.test('role visibility, authorization, tenant scope and logout cover all new routes', async () => {
      for (const r of ['analyst','viewer']) {
        const { agent: person } = await login(app, r, 'a'); const c = token(await person.get('/'));
        const home = await person.get('/').expect(200);
        if (r === 'viewer') assert.doesNotMatch(home.text, /href="\/questionnaire"|href="\/surveys"/);
        await person.get('/questionnaire').expect(r === 'viewer' ? 403 : 200);
        await person.post('/questionnaire').type('form').send({ ...form, _csrf: c }).expect(403);
        for (const suffix of ['results','verbatims','status','export?format=json','export?format=csv']) await person.get(`/analyses/${analysisId}/${suffix}`).expect(200);
        const results = await person.get(`/analyses/${analysisId}/results`);
        if (r === 'viewer') assert.doesNotMatch(results.text, /<button>Generate/);
      }
      const { agent: other } = await login(app, 'admin', 'b');
      await other.get('/questionnaire').expect(200).expect(/Not saved yet/);
      await other.get(`/analyses/latest/${surveyId}`).expect(404);
      for (const suffix of ['results','verbatims','status','export?format=json','export?format=csv']) {
        await other.get(`/analyses/${analysisId}/${suffix}${suffix.includes('?') ? '&' : '?'}company_id=${company}`).expect(404);
        await request(app).get(`/analyses/${analysisId}/${suffix}`).expect(302).expect('Location', '/login');
      }
      await other.get(`/recommendations/${recId}/status`).expect(404);
      await agent.post('/questionnaire').type('form').send({ ...form, _csrf: 'wrong' }).expect(403);
      const { agent: exiting } = await login(app, 'viewer', 'a'); const c = token(await exiting.get('/'));
      await exiting.post('/logout').type('form').send({ _csrf: c }).expect(302);
      await exiting.get(`/analyses/${analysisId}/results`).expect(302).expect('Location', '/login');
    });
    await t.test('running and failed states persist; corrupted completed claims never export or render', async () => {
      await role(); sourceResult = (await pool.query('SELECT result FROM analyses WHERE id=$1', [analysisId])).rows[0].result;
      await pool.query("UPDATE analyses SET status='running',progress=42,stage='embedding' WHERE id=$1", [analysisId]); await role('everwell_app');
      await agent.get(`/analyses/${analysisId}/status`).expect(200).expect(r => assert.equal(r.body.progress, 42));
      await agent.get(`/analyses/${analysisId}`).expect(200).expect(/running/);
      await role(); await pool.query("UPDATE analyses SET status='failed',stage='failed',last_error='upstream unavailable' WHERE id=$1", [analysisId]); await role('everwell_app');
      await agent.get('/analyses').expect(200).expect(/failed/);
      await agent.get(`/analyses/${analysisId}`).expect(200).expect(/Retry/);
      await agent.get(`/analyses/${analysisId}/export?format=json`).expect(409);
      await role(); await pool.query("UPDATE analyses SET status='completed',stage='completed',progress=100,result=$2 WHERE id=$1", [analysisId, { ...sourceResult, sampleSize: 999 }]); await role('everwell_app');
      for (const suffix of ['results','verbatims','export?format=json','export?format=csv']) {
        const denied = await agent.get(`/analyses/${analysisId}/${suffix}`).expect(409);
        assert.doesNotMatch(denied.text, /999/); assert.equal(denied.headers['content-disposition'], undefined);
      }
    });
  } finally { store.clear(); await pool.end(); await database.close(); await rm(directory, { recursive: true, force: true }); }
});
