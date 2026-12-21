import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import session from 'express-session';
import request from 'supertest';
import { migrate } from '../scripts/migrate.js';
import { provisionRoles } from '../scripts/roles.js';
import { databaseTestCredentials } from './fixtures/database-credentials.js';
import { createApp } from '../src/app.js';
import { createLogger } from '../src/logger.js';
import { createRepositories } from '../src/repositories/index.js';
import { createAnalysisRepository, createAnalysisJobRepository } from '../src/repositories/analyses.js';
import { createRecommendationRepository } from '../src/repositories/recommendations.js';
import { createSurveyRepository } from '../src/repositories/surveys.js';
import { analysisConfig } from '../src/analysis/config.js';
import { ingestionConfig } from '../src/ingestion/config.js';
import { runAnalysis } from '../src/analysis/engine.js';
import { processNextJob } from '../src/worker/queue.js';
import { withTenant } from '../src/db.js';
import { testProvider } from './fixtures/analysis-provider.js';
import { hash, password, login, token } from './helpers.js';

test('Phase 5 full-stack security and verification boundaries', async t => {
  const database = new PGlite({ extensions: { vector } }), pool = new pg.Pool({ ...createPgConfig(database), max: 1 });
  const directory = await mkdtemp(join(tmpdir(), 'everwell-security-'));
  const role = async name => { await pool.query('RESET ROLE'); if (name) await pool.query(`SET ROLE ${name}`); };
  const settings = { ...ingestionConfig({}), referenceYear: 2026 }, config = analysisConfig({});
  let companyA, companyB, adminA, surveyId, analysisId, recId, documentId, agent, csrf, originalAnalysis, originalRecommendation;
  const analyses = createAnalysisRepository(pool), recommendations = createRecommendationRepository(pool);
  const appConfig = { sessionSecret: 'private-session-secret-for-security-tests', cookieSecure: false, trustProxy: false, production: false, ingestion: settings, uploadDir: directory, analysis: config };
  const user = () => ({ company_id: companyA, id: adminA, role: 'admin' });
  try {
    await migrate(pool); await provisionRoles(pool, databaseTestCredentials({}));
    for (const slug of ['a', 'b']) {
      const company = (await pool.query('INSERT INTO companies(slug,name) VALUES($1,$1) RETURNING id', [slug])).rows[0].id;
      if (slug === 'a') companyA = company; else companyB = company;
      for (const r of ['admin', 'analyst', 'viewer']) {
        const id = (await pool.query('INSERT INTO users(company_id,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id', [company, `${r}@test.local`, hash, r])).rows[0].id;
        if (slug === 'a' && r === 'admin') adminA = id;
      }
    }
    await pool.query('INSERT INTO questionnaires(company_id,version,context) VALUES($1,1,$2)', [companyA, { areas: { ui_clutter: { expectation: 'strong', statement: 'UI is a declared strength.' } } }]);
    await role('everwell_app');
    const store = new session.MemoryStore(), app = createApp({ config: appConfig, pool, sessionStore: store });
    ({ agent } = await login(app, 'admin', 'a')); csrf = token(await agent.get('/'));

    await t.test('real CSV ingestion, analysis and recommendation results verify before display', async () => {
      const text = 'id,year,text\n' + Array.from({ length: 20 }, (_, i) => `${i},1999,The UI feels cluttered with too many steps.`).join('\n');
      const uploaded = await agent.post('/surveys').field('_csrf', csrf).field('reference_year', '2026').attach('file', Buffer.from(text), 'security.csv').expect(302);
      surveyId = uploaded.headers.location.split('/')[2];
      await agent.post(`/surveys/${surveyId}/mapping`).type('form').send({ _csrf: csrf, map_respondent_id: 'id', map_birth_year: 'year', map_text: 'text' }).expect(302);
      await agent.get(`/surveys/${surveyId}/validation`).expect(200);
      const started = await agent.post('/analyses').type('form').send({ _csrf: csrf, survey_id: surveyId }).expect(302);
      analysisId = started.headers.location.split('/')[2];
      await role('everwell_worker'); await processNextJob(pool, { providerFactory: () => testProvider() }); await role('everwell_app');
      await agent.get(`/analyses/${analysisId}`).expect(200);
      const rec = await agent.post(`/analyses/${analysisId}/recommendations`).type('form').send({ _csrf: csrf }).expect(302);
      recId = rec.headers.location.split('/')[2];
      await role('everwell_worker'); await processNextJob(pool); await role('everwell_app');
      await agent.get(`/recommendations/${recId}`).expect(200);
      originalAnalysis = (await analyses.find(companyA, analysisId)).result;
      originalRecommendation = (await recommendations.find(companyA, recId)).result;
      const document = await agent.post('/documents').type('form').send({ _csrf: csrf, title: 'Private document', content: 'Company A private text' }).expect(302);
      documentId = document.headers.location.split('/')[2];
    });

    await t.test('cross-tenant ID and parameter matrix never reveals uploads, documents, analyses or recommendations', async () => {
      const { agent: other } = await login(app, 'admin', 'b'), otherCsrf = token(await other.get('/'));
      for (const path of [`/documents/${documentId}`, `/surveys/${surveyId}/mapping`, `/surveys/${surveyId}/validation`, `/analyses/${analysisId}`, `/recommendations/${recId}`]) await other.get(`${path}?company_id=${companyA}`).expect(404);
      for (const [path, data] of [[`/surveys/${surveyId}/mapping`, { map_respondent_id: 'id', map_text: 'text' }], ['/analyses', { survey_id: surveyId }], [`/analyses/${analysisId}/recommendations`, {}], [`/analyses/${analysisId}/retry`, {}], [`/recommendations/${recId}/retry`, {}]]) {
        await other.post(path).type('form').send({ ...data, _csrf: otherCsrf, company_id: companyA, role: 'admin' }).expect(404);
      }
      for (const path of ['/documents', '/surveys', '/analyses', '/jobs']) {
        const page = await other.get(`${path}?company_id=${companyA}`).expect(200);
        assert.doesNotMatch(page.text, /Private document|security\.csv|Company A private text/);
        assert.ok(!page.text.includes(analysisId));
      }
      await withTenant(pool, companyB, async db => {
        for (const table of ['documents', 'surveys', 'responses', 'analyses', 'themes', 'theme_responses', 'analysis_responses', 'segment_stats', 'recommendation_runs', 'gaps', 'recommendations', 'recommendation_evidence']) assert.equal((await db.query(`SELECT * FROM ${table}`)).rowCount, 0);
      });
    });

    await t.test('Admin/Analyst/Viewer permissions and private/internal URL denial remain enforced', async () => {
      for (const r of ['analyst', 'viewer']) {
        const { agent: person } = await login(app, r, 'a'), personToken = token(await person.get('/'));
        await person.get('/admin/users').expect(403);
        await person.get(`/analyses/${analysisId}`).expect(200); await person.get(`/recommendations/${recId}`).expect(200);
        await person.get('/surveys').expect(r === 'viewer' ? 403 : 200);
        if (r === 'viewer') for (const path of ['/documents', '/jobs', '/analyses', `/analyses/${analysisId}/recommendations`, `/analyses/${analysisId}/retry`, `/recommendations/${recId}/retry`]) {
          await person.post(path).type('form').send({ _csrf: personToken, survey_id: surveyId, title: 'forbidden', content: 'forbidden' }).expect(403);
        }
      }
      for (const path of [`/uploads/${surveyId}.csv`, '/.env', '/config/playbook.v1.json', '/worker', '/internal/claim_job', `/responses/${randomUUID()}`, `/analyses/${analysisId}/quotes`, '/jobs/run']) {
        await agent.get(path).expect(404);
        await agent.post(path).type('form').send({ _csrf: csrf }).expect(404);
      }
      await assert.rejects(pool.query('SELECT * FROM claim_job()'), /permission denied/);
      await assert.rejects(pool.query('SELECT * FROM embedding_cache'), /permission denied/);
      await assert.rejects(pool.query("UPDATE llm_cache SET value='{}'"), /permission denied/);
    });

    await t.test('CSRF is session-bound and tampered/replayed session cookies do not authenticate', async () => {
      const { agent: second, response } = await login(app, 'admin', 'a');
      const secondToken = token(await second.get('/'));
      await agent.post('/jobs').type('form').send({ _csrf: secondToken }).expect(403);
      await agent.post('/analyses').type('form').send({ _csrf: [csrf, csrf], survey_id: surveyId }).expect(403);
      const cookie = response.headers['set-cookie'][0].split(';')[0];
      await request(app).get(`/analyses/${analysisId}`).set('Cookie', `${cookie}tampered`).expect(302).expect('Location', '/login');
      await second.post('/logout').type('form').send({ _csrf: secondToken }).expect(302);
      await request(app).get(`/analyses/${analysisId}`).set('Cookie', cookie).expect(302).expect('Location', '/login');
      await request(app).get(`/recommendations/${recId}`).expect(302).expect('Location', '/login');
    });

    await t.test('SQL-like values stay bound data; malformed UUIDs fail before PostgreSQL', async () => {
      const payload = "x'); DROP TABLE users; --";
      const stored = await agent.post('/documents').type('form').send({ _csrf: csrf, title: payload, content: '<script>inert</script>' }).expect(302);
      const page = await agent.get(stored.headers.location).expect(200);
      assert.match(page.text, /DROP TABLE users/); assert.match(page.text, /&lt;script&gt;/); assert.doesNotMatch(page.text, /<script>/);
      await agent.post('/analyses').type('form').send({ _csrf: csrf, survey_id: '-'.repeat(36) }).expect(400);
      await agent.get(`/analyses/${encodeURIComponent(payload)}`).expect(404);
      const stranger = request.agent(app), strangerToken = token(await stranger.get('/login'));
      await stranger.post('/login').type('form').send({ _csrf: strangerToken, company: "a' OR 1=1 --", email: 'admin@test.local', password }).expect(401);
      assert.equal((await withTenant(pool, companyA, db => db.query('SELECT * FROM users WHERE company_id=$1', [companyA]))).rowCount, 3);
    });

    await t.test('survey statistics and source integrity are rechecked before validation-report display', async () => {
      await role(); const original = (await pool.query('SELECT statistics,file_sha256 FROM surveys WHERE id=$1', [surveyId])).rows[0];
      await pool.query('UPDATE surveys SET statistics=$2 WHERE id=$1', [surveyId, { ...original.statistics, respondents: 999 }]); await role('everwell_app');
      await agent.get(`/surveys/${surveyId}/validation`).expect(409);
      await role(); await pool.query('UPDATE surveys SET statistics=$2,file_sha256=$3 WHERE id=$1', [surveyId, original.statistics, 'wrong-hash']); await role('everwell_app');
      await agent.get(`/surveys/${surveyId}/validation`).expect(409);
      await role(); await pool.query('UPDATE surveys SET file_sha256=$2 WHERE id=$1', [surveyId, original.file_sha256]); await role('everwell_app');
      await agent.get(`/surveys/${surveyId}/validation`).expect(200);
    });

    await t.test('altered analysis counts, quotes and segments never reach result or recommendation pages', async () => {
      for (const mutate of [r => { r.sampleSize = 999; }, r => { r.themes[0].quotes[0].text = 'FORGED_PRIVATE_CLAIM'; }, r => { r.themes[0].segments[0].count = 999; }, r => { r.sentiment.positive = 999; }]) {
        const changed = structuredClone(originalAnalysis); mutate(changed);
        await role(); await pool.query('UPDATE analyses SET result=$2 WHERE id=$1', [analysisId, changed]); await role('everwell_app');
        const page = await agent.get(`/analyses/${analysisId}`).expect(409); assert.doesNotMatch(page.text, /FORGED_PRIVATE_CLAIM|999/);
        await agent.get(`/recommendations/${recId}`).expect(409);
      }
      await role(); await pool.query('UPDATE analyses SET result=$2 WHERE id=$1', [analysisId, originalAnalysis]);
      await pool.query('UPDATE themes SET count=count+1 WHERE analysis_id=$1', [analysisId]); await role('everwell_app');
      await agent.get(`/analyses/${analysisId}`).expect(409);
      await role(); await pool.query('UPDATE themes SET count=count-1 WHERE analysis_id=$1', [analysisId]);
      await pool.query("UPDATE segment_stats SET count=count+1 WHERE analysis_id=$1 AND generation='Gen Z'", [analysisId]); await role('everwell_app');
      await agent.get(`/analyses/${analysisId}`).expect(409);
      await role(); await pool.query("UPDATE segment_stats SET count=count-1 WHERE analysis_id=$1 AND generation='Gen Z'", [analysisId]); await role('everwell_app');
      await agent.get(`/analyses/${analysisId}`).expect(200);
    });

    await t.test('altered recommendation narratives, hypothesis status, normalized references and evidence fail closed', async () => {
      for (const mutate of [r => { r.recommendations[0].text = 'FORGED_PROMISE'; }, r => { r.recommendations[0].status = 'fact'; }, r => { r.gaps[0].contextRefs = [{ pointer: '/madeup', value: 'fiction' }]; }]) {
        const changed = structuredClone(originalRecommendation); mutate(changed);
        await role(); await pool.query('UPDATE recommendation_runs SET result=$2 WHERE id=$1', [recId, changed]); await role('everwell_app');
        const page = await agent.get(`/recommendations/${recId}`).expect(409); assert.doesNotMatch(page.text, /FORGED_PROMISE|fiction/);
      }
      await role(); await pool.query('UPDATE recommendation_runs SET result=$2 WHERE id=$1', [recId, originalRecommendation]);
      const saved = (await pool.query('SELECT * FROM recommendation_evidence WHERE run_id=$1 LIMIT 1', [recId])).rows[0];
      await pool.query('DELETE FROM recommendation_evidence WHERE company_id=$1 AND run_id=$2 AND recommendation_id=$3 AND theme_id=$4 AND response_id=$5', [saved.company_id, saved.run_id, saved.recommendation_id, saved.theme_id, saved.response_id]); await role('everwell_app');
      await agent.get(`/recommendations/${recId}`).expect(409);
      await role(); await pool.query('INSERT INTO recommendation_evidence(company_id,run_id,recommendation_id,analysis_id,theme_id,response_id,quote) VALUES($1,$2,$3,$4,$5,$6,$7)', [saved.company_id, saved.run_id, saved.recommendation_id, saved.analysis_id, saved.theme_id, saved.response_id, saved.quote]); await role('everwell_app');
      await agent.get(`/recommendations/${recId}`).expect(200);
    });

    await t.test('forged analysis publication is atomic, retriable explicitly, and completed jobs cannot execute twice', async () => {
      const id = await analyses.enqueue(user(), surveyId, { ...config, requestTimeoutMs: 61000 });
      await role('everwell_worker'); const job = (await pool.query('SELECT * FROM claim_job()')).rows[0], repository = createAnalysisJobRepository(pool, job);
      const input = await repository.load();
      const result = await runAnalysis({ survey: input.survey, responses: input.responses, questionnaire: input.analysis.questionnaire, config: input.analysis.params, provider: testProvider(), cache: repository.cache, checkpoint: repository.checkpoint });
      const valid = structuredClone(result); result.themes[0].count = 999;
      await assert.rejects(repository.complete(result), /verification/); await repository.fail('Analysis verification failed', false);
      await role('everwell_app'); const failed = await analyses.find(companyA, id); assert.equal(failed.status, 'failed'); assert.equal(failed.result, null);
      assert.equal((await withTenant(pool, companyA, db => db.query('SELECT * FROM themes WHERE company_id=$1 AND analysis_id=$2', [companyA, id]))).rowCount, 0);
      await agent.post(`/analyses/${id}/retry`).type('form').send({ _csrf: csrf }).expect(302);
      await role('everwell_worker'); await processNextJob(pool, { providerFactory: () => testProvider() });
      await assert.rejects(repository.complete(valid), /lease lost/);
      await role('everwell_app'); assert.equal((await analyses.find(companyA, id)).status, 'completed');
    });

    await t.test('database source guards reject original-quote fabrication and same-tenant cross-survey response IDs', async () => {
      const analysis = await analyses.find(companyA, analysisId);
      const quote = analysis.result.themes[0].quotes[0], themeId = analysis.result.themes[0].id;
      await role('everwell_worker');
      await assert.rejects(withTenant(pool, companyA, db => db.query('INSERT INTO theme_responses(company_id,analysis_id,theme_id,response_id,sentiment,mixed,evidence) VALUES($1,$2,$3,$4,$5,false,$6)', [companyA, analysisId, themeId, quote.responseId, 'negative', 'FORGED ORIGINAL QUOTE'])), /original source substring/);
      await role('everwell_app');
      const secondSurvey = randomUUID();
      await createSurveyRepository(pool).create(companyA, adminA, { id: secondSurvey, filename: 'other.csv', fileKey: `${secondSurvey}.csv`, fileBytes: 20, fileSha256: 'test', headers: ['id', 'text'], settings });
      const foreignResponse = await withTenant(pool, companyA, async db => (await db.query("INSERT INTO responses(company_id,survey_id,respondent_id,source_row,generation,region,likes,dislikes,text,raw_values) VALUES($1,$2,'other',2,'Gen Z','Unknown','','','Other survey response','{}') RETURNING id", [companyA, secondSurvey])).rows[0].id);
      await role('everwell_worker');
      await assert.rejects(withTenant(pool, companyA, db => db.query("INSERT INTO analysis_responses(company_id,analysis_id,response_id,sentiment,mixed,relevant) VALUES($1,$2,$3,'negative',false,true)", [companyA, analysisId, foreignResponse])), /source survey/);
      await role('everwell_app');
    });

    await t.test('request logging and errors exclude secrets, SQL row details, bodies and query strings', async () => {
      let log = '';
      const destination = new Writable({ write(chunk, encoding, next) { log += chunk.toString(); next(); } });
      const logger = createLogger({ level: 'info' }, destination), repositories = createRepositories(pool);
      repositories.documents.create = async () => { throw Object.assign(new Error('SECRET_REQUEST_CANARY'), { status: 400, detail: 'RAW_PRIVATE_ROW_CANARY', query: 'SQL_PRIVATE_CANARY' }); };
      const unsafeApp = createApp({ config: { ...appConfig, production: true }, pool, repositories, sessionStore: new session.MemoryStore(), httpLogger: logger });
      const { agent: faultAgent } = await login(unsafeApp, 'admin', 'a'), faultToken = token(await faultAgent.get('/'));
      const response = await faultAgent.post('/documents?api_key=QUERY_SECRET_CANARY').type('form').send({ _csrf: faultToken, title: 'BODY_PRIVATE_CANARY', content: 'raw private text' }).expect(400);
      await new Promise(resolve => setImmediate(resolve));
      assert.match(response.text, /unexpected error/);
      assert.doesNotMatch(log + response.text, /SECRET_REQUEST_CANARY|RAW_PRIVATE_ROW_CANARY|SQL_PRIVATE_CANARY|QUERY_SECRET_CANARY|BODY_PRIVATE_CANARY|private-session-secret/);
      assert.doesNotMatch(log, /set-cookie|password_hash/);
    });

    await t.test('forged-status worker errors cannot expose credential-bearing messages in persisted failures', async () => {
      const id = await analyses.enqueue(user(), surveyId, { ...config, requestTimeoutMs: 62000 });
      const provider = testProvider(); provider.json = async () => { throw Object.assign(new Error('WORKER_SECRET_CANARY'), { status: 400 }); };
      // Fresh questionnaire snapshot changes LLM inputs so this exercises the error path, not a cached batch.
      await role(); const row = (await pool.query('SELECT questionnaire FROM analyses WHERE id=$1', [id])).rows[0];
      await pool.query('UPDATE analyses SET questionnaire=$2 WHERE id=$1', [id, { ...row.questionnaire, synthetic_test_nonce: 'worker-failure' }]);
      await role('everwell_worker'); await processNextJob(pool, { providerFactory: () => provider }); await role('everwell_app');
      const failed = await analyses.find(companyA, id); assert.equal(failed.status, 'failed'); assert.doesNotMatch(failed.last_error, /WORKER_SECRET_CANARY/);
      const page = await agent.get(`/analyses/${id}`).expect(200); assert.doesNotMatch(page.text, /WORKER_SECRET_CANARY/);
    });
  } finally { await pool.end(); await database.close(); await rm(directory, { recursive: true, force: true }); }
});
