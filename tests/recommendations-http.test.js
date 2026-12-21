import { test } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import session from 'express-session';
import { randomUUID } from 'node:crypto';
import { migrate } from '../scripts/migrate.js';
import { provisionRoles } from '../scripts/roles.js';
import { databaseTestCredentials } from './fixtures/database-credentials.js';
import { createApp } from '../src/app.js';
import { withTenant } from '../src/db.js';
import { createSurveyRepository } from '../src/repositories/surveys.js';
import { createAnalysisRepository } from '../src/repositories/analyses.js';
import { createRecommendationRepository, createRecommendationJobRepository } from '../src/repositories/recommendations.js';
import { analysisConfig } from '../src/analysis/config.js';
import { analysisError } from '../src/analysis/util.js';
import { ingestionConfig } from '../src/ingestion/config.js';
import { readCsv } from '../src/ingestion/csv.js';
import { validateDataset } from '../src/ingestion/validate.js';
import { loadPlaybook } from '../src/recommendations/playbook.js';
import { runRecommendations } from '../src/recommendations/engine.js';
import { processNextJob } from '../src/worker/queue.js';
import { testProvider } from './fixtures/analysis-provider.js';
import { hash, login, token } from './helpers.js';

test('Phase 4 PostgreSQL, worker, authorization and atomic publication', async t => {
  const database = new PGlite({ extensions: { vector } });
  const pool = new pg.Pool({ ...createPgConfig(database), max: 1 });
  const role = async name => { await pool.query('RESET ROLE'); if (name) await pool.query(`SET ROLE ${name}`); };
  const playbook = loadPlaybook({}), settings = { ...ingestionConfig({}), referenceYear: 2026 }, config = analysisConfig({});
  const repository = createRecommendationRepository(pool);
  let companyA, companyB, adminA, analystA, analysisId, agent, csrf, runId;
  const user = () => ({ company_id: companyA, id: adminA, role: 'admin' });
  const variant = name => ({ ...structuredClone(playbook), version: `test-${name}` });
  const readyAgain = async id => {
    await role();
    await pool.query('UPDATE jobs SET available_at=now() WHERE id=(SELECT job_id FROM recommendation_runs WHERE id=$1)', [id]);
    await role('everwell_worker');
  };
  try {
    await migrate(pool);
    await provisionRoles(pool, databaseTestCredentials({}));
    for (const slug of ['a', 'b']) {
      const companyId = (await pool.query('INSERT INTO companies(slug,name) VALUES($1,$1) RETURNING id', [slug])).rows[0].id;
      if (slug === 'a') companyA = companyId; else companyB = companyId;
      for (const userRole of ['admin', 'analyst', 'viewer']) {
        const id = (await pool.query('INSERT INTO users(company_id,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id', [companyId, `${userRole}@test.local`, hash, userRole])).rows[0].id;
        if (slug === 'a' && userRole === 'admin') adminA = id;
        if (slug === 'a' && userRole === 'analyst') analystA = id;
      }
    }
    await pool.query('INSERT INTO questionnaires(company_id,version,context) VALUES($1,1,$2)', [companyA, { areas: { ui_clutter: { expectation: 'strong', statement: 'UI is a declared strength <script>untrusted</script>' } } }]);
    await role('everwell_app');
    const surveyId = randomUUID(), surveys = createSurveyRepository(pool), analyses = createAnalysisRepository(pool);
    const csv = readCsv(Buffer.from('id,year,text\n' + Array.from({ length: 20 }, (_, i) => `${i},1999,The UI feels cluttered with too many steps.`).join('\n')), settings);
    const validated = validateDataset(csv, { respondent_id: 'id', birth_year: 'year', text: 'text' }, settings);
    await surveys.create(companyA, adminA, { id: surveyId, filename: 'phase4.csv', fileKey: `${surveyId}.csv`, fileBytes: 100, fileSha256: 'test', headers: csv.headers, settings });
    await surveys.saveValidation(companyA, adminA, surveyId, validated);
    analysisId = await analyses.enqueue(user(), surveyId, config);
    await role('everwell_worker'); await processNextJob(pool, { providerFactory: () => testProvider() });
    await role();
    await pool.query('INSERT INTO questionnaires(company_id,version,context) VALUES($1,2,$2)', [companyA, { areas: { ui_clutter: { expectation: 'not_offered', statement: 'New questionnaire must not replace the analysis snapshot' } } }]);
    await role('everwell_app');
    const app = createApp({ config: { sessionSecret: 'phase4-integration-secret-with-32-characters', cookieSecure: false, trustProxy: false, production: false, analysis: config, playbook }, pool, sessionStore: new session.MemoryStore() });
    ({ agent } = await login(app, 'admin', 'a')); csrf = token(await agent.get('/'));

    await t.test('only Admin/Analyst can enqueue; CSRF and tenant scope apply; identical starts reuse a run', async () => {
      const { agent: viewer } = await login(app, 'viewer', 'a');
      await viewer.post(`/analyses/${analysisId}/recommendations`).type('form').send({ _csrf: token(await viewer.get('/')) }).expect(403);
      await agent.post(`/analyses/${analysisId}/recommendations`).expect(403);
      const response = await agent.post(`/analyses/${analysisId}/recommendations`).type('form').send({ _csrf: csrf, minSample: 1, company_id: companyB }).expect(302);
      runId = response.headers.location.split('/')[2];
      await agent.post(`/analyses/${analysisId}/recommendations`).type('form').send({ _csrf: csrf }).expect(302).expect('Location', response.headers.location);
      const run = await repository.find(companyA, runId);
      assert.equal(run.questionnaire_version, 1); assert.equal(run.playbook.rules[0].minSample, 10);
      assert.equal(run.source_metadata.questionnaire.areas.ui_clutter.expectation, 'strong');
      const { agent: analyst } = await login(app, 'analyst', 'a');
      await analyst.post(`/analyses/${analysisId}/recommendations`).type('form').send({ _csrf: token(await analyst.get('/')) }).expect(302).expect('Location', response.headers.location);
      assert.ok(analystA);
    });

    await t.test('completed job persists gaps, rules, recommendations and linked original evidence atomically', async () => {
      await role('everwell_worker');
      await processNextJob(pool, { providerFactory: () => { throw new Error('Phase 3 must not rerun'); } });
      await role('everwell_app');
      const run = await repository.find(companyA, runId);
      assert.equal(run.status, 'completed'); assert.equal(run.progress, 100);
      assert.equal(run.result.recommendations.length, 1); assert.equal(run.result.recommendations[0].status, 'hypothesis');
      assert.ok(run.result.gaps.every(g => g.kind === 'conflicting'));
      assert.ok(run.result.gaps.every(g => g.questionnaireVersion === 1));
      const rows = await withTenant(pool, companyA, db => db.query('SELECT e.quote,r.text,r.raw_values FROM recommendation_evidence e JOIN responses r ON r.company_id=e.company_id AND r.id=e.response_id WHERE e.company_id=$1 AND e.run_id=$2', [companyA, runId]));
      assert.equal(rows.rowCount, 20);
      assert.ok(rows.rows.every(r => r.text.includes(r.quote) && Object.values(r.raw_values).some(c => c.includes(r.quote))));
      const page = await agent.get(`/recommendations/${runId}`).expect(200);
      assert.match(page.text, /Hypothesis for leadership/); assert.match(page.text, /&lt;script&gt;/); assert.doesNotMatch(page.text, /<script>/);
      assert.match(page.text, /#theme-t1/); assert.match(page.text, /href="#gap%3Aui_clutter/);
      const { agent: viewer } = await login(app, 'viewer', 'a');
      await viewer.get(`/recommendations/${runId}`).expect(200);
      await viewer.post(`/recommendations/${runId}/retry`).type('form').send({ _csrf: token(await viewer.get('/')) }).expect(403);
      await agent.post(`/recommendations/${runId}/retry`).type('form').send({ _csrf: csrf }).expect(409);
    });

    await t.test('RLS, HTTP tampering and composite foreign keys block cross-company access', async () => {
      const { agent: other } = await login(app, 'admin', 'b');
      const otherToken = token(await other.get('/'));
      await other.get(`/recommendations/${runId}`).expect(404);
      await other.post(`/analyses/${analysisId}/recommendations`).type('form').send({ _csrf: otherToken }).expect(404);
      await other.post(`/recommendations/${runId}/retry`).type('form').send({ _csrf: otherToken }).expect(404);
      assert.equal(await repository.find(companyB, runId), undefined);
      await withTenant(pool, companyB, async db => {
        for (const table of ['recommendation_runs', 'rule_evaluations', 'gaps', 'recommendations', 'recommendation_triggers', 'recommendation_gaps', 'recommendation_evidence']) assert.equal((await db.query(`SELECT * FROM ${table}`)).rowCount, 0);
      });
      await assert.rejects(withTenant(pool, companyB, db => db.query("INSERT INTO recommendation_runs(id,company_id,analysis_id,job_id,run_key,engine_version,playbook,source_hash,source_metadata) VALUES($1,$2,$3,$4,'foreign','v1','{}','x','{}')", [randomUUID(), companyB, analysisId, randomUUID()])), /foreign key/);
    });

    await t.test('failed and incomplete source analyses are blocked by service and database gates', async () => {
      for (const status of ['running', 'failed']) {
        await role(); await pool.query('UPDATE analyses SET status=$2 WHERE id=$1', [analysisId, status]);
        await role('everwell_app');
        await agent.post(`/analyses/${analysisId}/recommendations`).type('form').send({ _csrf: csrf }).expect(409);
        await assert.rejects(withTenant(pool, companyA, db => db.query("INSERT INTO jobs(company_id,requested_by,type,analysis_id) VALUES($1,$2,'recommendation_analysis',$3)", [companyA, adminA, analysisId])), /completed analysis/);
      }
      await role(); await pool.query("UPDATE analyses SET status='completed' WHERE id=$1", [analysisId]); await role('everwell_app');
    });

    await t.test('publication verification rejects forged statistics with no partial recommendations; explicit retry succeeds', async () => {
      const id = await repository.enqueue(user(), analysisId, variant('forged'));
      await role('everwell_worker');
      await processNextJob(pool, { recommendationEngine: input => { const result = runRecommendations(input); result.recommendations[0].statistics[0].count = 999; return result; } });
      await role('everwell_app');
      const failed = await repository.find(companyA, id); assert.equal(failed.status, 'failed'); assert.equal(failed.result, null);
      assert.equal((await withTenant(pool, companyA, db => db.query('SELECT * FROM recommendations WHERE company_id=$1 AND run_id=$2', [companyA, id]))).rowCount, 0);
      await agent.post(`/recommendations/${id}/retry`).type('form').send({ _csrf: csrf }).expect(302);
      await role('everwell_worker'); await processNextJob(pool); await role('everwell_app');
      assert.equal((await repository.find(companyA, id)).status, 'completed');
    });

    await t.test('SQL failure after gap insertion rolls back every output table; automatic retry has no duplicates', async () => {
      const id = await repository.enqueue(user(), analysisId, variant('sql-fault'));
      await role();
      await pool.query("CREATE FUNCTION fail_phase4_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Synthetic persistence fault'; END $$");
      await pool.query('CREATE TRIGGER fail_phase4_insert BEFORE INSERT ON recommendations FOR EACH ROW EXECUTE FUNCTION fail_phase4_insert()');
      await role('everwell_worker'); await processNextJob(pool); await role('everwell_app');
      assert.equal((await repository.find(companyA, id)).stage, 'retry_wait');
      await withTenant(pool, companyA, async db => {
        for (const table of ['rule_evaluations', 'gaps', 'recommendations', 'recommendation_evidence']) assert.equal((await db.query(`SELECT * FROM ${table} WHERE company_id=$1 AND run_id=$2`, [companyA, id])).rowCount, 0);
      });
      await role(); await pool.query('DROP TRIGGER fail_phase4_insert ON recommendations'); await pool.query('DROP FUNCTION fail_phase4_insert()');
      await readyAgain(id); await processNextJob(pool); await role('everwell_app');
      const run = await repository.find(companyA, id); assert.equal(run.status, 'completed'); assert.equal(run.result.recommendations.length, 1);
    });

    await t.test('transient failures exhaust after three attempts and incomplete pages show no results', async () => {
      const id = await repository.enqueue(user(), analysisId, variant('retries'));
      for (let attempt = 1; attempt <= 3; attempt++) {
        await readyAgain(id);
        await processNextJob(pool, { recommendationEngine: () => { throw analysisError('Synthetic temporary failure', { retryable: true }); } });
        await role('everwell_app');
        const run = await repository.find(companyA, id);
        assert.equal(run.status, attempt < 3 ? 'queued' : 'failed'); assert.equal(run.result, null);
      }
      const page = await agent.get(`/recommendations/${id}`).expect(200);
      assert.doesNotMatch(page.text, /Test a simpler interface/);
    });

    await t.test('changed source snapshots fail closed and stale worker claims cannot publish', async () => {
      const id = await repository.enqueue(user(), analysisId, variant('changed-source'));
      await role();
      const original = (await pool.query('SELECT result FROM analyses WHERE id=$1', [analysisId])).rows[0].result;
      await pool.query('UPDATE analyses SET result=$2 WHERE id=$1', [analysisId, { ...original, sampleSize: 999 }]);
      await role('everwell_worker'); await processNextJob(pool); await role('everwell_app');
      assert.equal((await repository.find(companyA, id)).status, 'failed');
      await role(); await pool.query('UPDATE analyses SET result=$2 WHERE id=$1', [analysisId, original]); await role('everwell_app');
      const staleId = await repository.enqueue(user(), analysisId, variant('stale'));
      await role('everwell_worker'); const job = (await pool.query('SELECT * FROM claim_job()')).rows[0];
      const stale = createRecommendationJobRepository(pool, job), input = await stale.load();
      await role(); await pool.query('UPDATE jobs SET lock_token=gen_random_uuid() WHERE id=$1', [job.id]); await role('everwell_worker');
      await assert.rejects(stale.complete(runRecommendations(input)), /lease lost/);
      await assert.rejects(stale.checkpoint('stale', 99), /lease lost/);
      await role(); await pool.query("UPDATE jobs SET locked_at=now()-interval '6 minutes' WHERE id=$1", [job.id]); await role('everwell_worker');
      await processNextJob(pool); await role('everwell_app');
      assert.equal((await repository.find(companyA, staleId)).status, 'completed');
    });

    await t.test('database quote trigger rejects fabricated original-source linkage', async () => {
      const run = await repository.find(companyA, runId), rec = run.result.recommendations[0], evidence = rec.evidence[0];
      await role('everwell_worker');
      await assert.rejects(withTenant(pool, companyA, db => db.query('INSERT INTO recommendation_evidence(company_id,run_id,recommendation_id,analysis_id,theme_id,response_id,quote) VALUES($1,$2,$3,$4,$5,$6,$7)', [companyA, runId, rec.id, analysisId, evidence.themeId, evidence.responseId, 'This quote was fabricated'])), /original source substring/);
      await role('everwell_app');
    });
  } finally { await pool.end(); await database.close(); }
});
