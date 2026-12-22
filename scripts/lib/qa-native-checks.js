import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import fs from 'node:fs/promises';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import pino from 'pino';
import request from 'supertest';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { QA, QA_ROLES, qaError, requireQaIdentity, newQaClient } from './qa-identity.js';
import { inspectQa, authenticateQa } from './qa-neon.js';
import { createApp } from '../../src/app.js';
import { withTenant, assertRuntimeRole } from '../../src/db.js';
import { analysisConfig } from '../../src/analysis/config.js';
import { ingestionConfig } from '../../src/ingestion/config.js';
import { createAnalysisRepository, createAnalysisJobRepository } from '../../src/repositories/analyses.js';
import { processNextJob } from '../../src/worker/queue.js';
import { analysisError } from '../../src/analysis/util.js';
import { testProvider } from '../../tests/fixtures/analysis-provider.js';

// Native PostgreSQL only. No PGlite, migrate(), provisionRoles(), seed(), role
// password SQL, truncation, schema creation or cleanup of historical QA data.
export async function runQaNative({ identity, approved, connection, state, revalidate, progress = () => {} }) {
  requireQaIdentity(identity);
  if (approved !== true) throw qaError('NATIVE_FIXTURE_WRITE_APPROVAL_REQUIRED');
  requireQaIdentity(state?.target);
  if (state.status !== 'verified') throw qaError('NATIVE_VERIFIED_CREDENTIALS_REQUIRED');
  await revalidate(); const before = await inspectQa(connection);
  for (const role of QA_ROLES) await authenticateQa(connection, role, state.roles[role]?.password);
  const id = randomUUID(), companyA = randomUUID(), companyB = randomUUID(), userA = randomUUID();
  const slugA = `qa-native-a-${id}`, slugB = `qa-native-b-${id}`;
  const password = randomBytes(32).toString('base64url'), hash = await bcrypt.hash(password, 4);
  const admin = newQaClient(connection, { readOnly: false });
  let poolFailed = false;
  const pool = role => {
    const value = new pg.Pool({ ...connection, user: role, password: state.roles[role].password, max: 3, application_name: 'everwell_qa_native_fixture', options: '-c statement_timeout=15000 -c lock_timeout=3000' });
    value.on('error', () => { poolFailed = true; }); return value;
  };
  const appPool = pool('everwell_app'), worker = pool('everwell_worker');
  const store = new (connectPgSimple(session))({ pool: appPool, tableName: 'sessions', createTableIfMissing: false, pruneSessionInterval: false });
  const checks = [], owned = new Set([companyA, companyB]);
  const check = async (name, fn) => { try { await fn(); if (poolFailed || admin.qaTransportFailed) throw qaError('NATIVE_TRANSPORT_FAILED'); checks.push({ name, status: 'passed' }); progress({ check: name, status: 'passed' }); } catch { throw qaError('NATIVE_CHECK_FAILED_' + name.toUpperCase().replace(/[^A-Z0-9]/g, '_')); } };
  const exclusive = async () => {
    const rows = (await admin.query("SELECT company_id FROM jobs WHERE status IN ('pending','running')")).rows;
    if (rows.some(row => !owned.has(row.company_id))) throw qaError('UNRELATED_QA_JOB_PRESENT');
  };
  const guardedWorker = {
    connect: worker.connect.bind(worker),
    async query(sql, values) {
      if (sql !== 'SELECT * FROM claim_job()') return worker.query(sql, values);
      // Fence global queue claims inside their own transaction. A concurrent
      // unrelated enqueue must not be committed or processed by this runner.
      const client = await worker.connect();
      try {
        await client.query('BEGIN'); const result = await client.query(sql);
        if (result.rows.some(row => !owned.has(row.company_id))) throw qaError('UNRELATED_QA_JOB_CLAIM_REFUSED');
        await client.query('COMMIT'); return result;
      } catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    },
  };
  const processOwned = async provider => { await exclusive(); return processNextJob(guardedWorker, { providerFactory: () => provider }); };
  let analysisId, surveyId, csrf, agent;
  const config = analysisConfig({ LLM_PROVIDER: 'ollama', CLASSIFICATION_BATCH_SIZE: '2' });
  const csrfToken = page => { const match = page.text.match(/name="_csrf" value="([a-f0-9]+)"/); if (!match) throw qaError('NATIVE_CSRF_MISSING'); return match[1]; };
  progress({ phase: 'native-fixture-scope', runId: id, companyIds: [companyA, companyB] });
  try {
    await admin.connect();
    await check('migration-and-pgvector-baseline', async () => {
      const names = (await fs.readdir(new URL('../../migrations/', import.meta.url))).filter(f => f.endsWith('.sql')).sort();
      assert.deepEqual(before.migrations, names); assert.equal(before.extensions.length, 1);
      assert.equal((await admin.query("SELECT vector_dims('[1,2,3]'::vector) AS n")).rows[0].n, 3);
      await assertRuntimeRole(appPool); await assertRuntimeRole(worker);
      assert.equal((await appPool.query("SELECT has_function_privilege(current_user,'claim_job()','EXECUTE') AS allowed")).rows[0].allowed, false);
      assert.equal((await worker.query("SELECT has_table_privilege(current_user,'questionnaires','INSERT') AS allowed")).rows[0].allowed, false);
    });
    await check('isolated-native-fixture-creation', async () => {
      await admin.query('BEGIN');
      for (const [company, slug] of [[companyA, slugA], [companyB, slugB]]) {
        await admin.query('INSERT INTO companies(id,slug,name) VALUES($1,$2,$3)', [company, slug, 'Explicit synthetic native QA']);
        await admin.query("SELECT set_config('app.company_id',$1,true)", [company]);
        for (const role of ['admin', 'analyst', 'viewer']) await admin.query('INSERT INTO users(id,company_id,email,password_hash,role) VALUES($1,$2,$3,$4,$5)', [company === companyA && role === 'admin' ? userA : randomUUID(), company, `${role}@native.example.invalid`, hash, role]);
      }
      await admin.query('COMMIT');
    });
    const app = createApp({ pool: appPool, sessionStore: store, httpLogger: pino({ enabled: false }), config: { sessionSecret: randomBytes(48).toString('hex'), cookieSecure: false, trustProxy: false, production: false, ingestion: ingestionConfig({}), analysis: config, uploadDir: resolve('tmp/qa-native-uploads', id) } });
    const signIn = async (role = 'admin', slug = slugA) => {
      const client = request.agent(app), page = await client.get('/login').expect(200);
      await client.post('/login').type('form').send({ _csrf: csrfToken(page), company: slug, email: `${role}@native.example.invalid`, password }).expect(302);
      return client;
    };
    await check('postgres-session-csrf-and-viewer-boundaries', async () => {
      agent = await signIn(); const page = await agent.get('/').expect(200); csrf = csrfToken(page);
      assert.ok((await admin.query('SELECT count(*)::int AS n FROM sessions')).rows[0].n > 0);
      await agent.post('/surveys').type('form').send({}).expect(403);
      const viewer = await signIn('viewer'); await viewer.get('/documents').expect(403);
      await viewer.post('/analyses').type('form').send({ _csrf: csrfToken(await viewer.get('/')), survey_id: randomUUID() }).expect(403);
      const anonymous = request(app); await anonymous.get('/analyses').expect(302);
    });
    await check('native-csv-persistence-and-tenant-rls', async () => {
      const csv = 'id,text\n1,The interface feels cluttered. Support staff are helpful.\n2,The interface feels cluttered. Support staff are helpful.\n3,The interface feels cluttered. Support staff are helpful.\n';
      const upload = await agent.post('/surveys').field('_csrf', csrf).field('reference_year', '2026').attach('file', Buffer.from(csv), `qa-native-${id}.csv`).expect(302);
      surveyId = upload.headers.location.split('/')[2];
      await agent.post(`/surveys/${surveyId}/mapping`).type('form').send({ _csrf: csrf, map_respondent_id: 'id', map_text: 'text' }).expect(302);
      assert.equal((await withTenant(appPool, companyA, db => db.query('SELECT count(*)::int AS n FROM responses WHERE survey_id=$1', [surveyId]))).rows[0].n, 3);
      assert.equal((await appPool.query('SELECT count(*)::int AS n FROM responses WHERE survey_id=$1', [surveyId])).rows[0].n, 0);
      assert.equal((await withTenant(appPool, companyB, db => db.query('SELECT count(*)::int AS n FROM responses WHERE survey_id=$1', [surveyId]))).rows[0].n, 0);
      const foreign = await signIn('admin', slugB); await foreign.get(`/surveys/${surveyId}/mapping`).expect(404);
      await assert.rejects(appPool.query('UPDATE users SET active=false WHERE id=$1', [userA]));
    });
    await check('native-transaction-rollback-and-cross-tenant-write-denial', async () => {
      const document = randomUUID();
      await assert.rejects(withTenant(appPool, companyA, async db => {
        await db.query("INSERT INTO documents(id,company_id,created_by,title) VALUES($1,$2,$3,'Rollback-only native fixture')", [document, companyA, userA]);
        throw qaError('CONTROLLED_ROLLBACK');
      }), /CONTROLLED_ROLLBACK/);
      assert.equal((await withTenant(appPool, companyA, db => db.query('SELECT count(*)::int AS n FROM documents WHERE id=$1', [document]))).rows[0].n, 0);
      await assert.rejects(withTenant(appPool, companyA, db => db.query("INSERT INTO documents(id,company_id,created_by,title) VALUES($1,$2,$3,'Forbidden native fixture')", [randomUUID(), companyB, userA])));
    });
    const analyses = createAnalysisRepository(appPool), user = { id: userA, company_id: companyA };
    await check('concurrent-enqueue-and-atomic-native-analysis', async () => {
      const ids = await Promise.all([analyses.enqueue(user, surveyId, config), analyses.enqueue(user, surveyId, config)]); assert.equal(ids[0], ids[1]); analysisId = ids[0];
      assert.equal(await processOwned(testProvider(768)), true);
      const analysis = await analyses.find(companyA, analysisId); assert.equal(analysis.status, 'completed'); assert.equal(analysis.result.sampleSize, 3);
      const exported = await agent.get(`/analyses/${analysisId}/export?format=json`).expect(200); assert.equal(exported.body.verification.status, 'verified_before_export'); assert.equal(exported.body.verbatims.length, 3);
      const foreign = await signIn('admin', slugB); await foreign.get(`/analyses/${analysisId}/results`).expect(404);
    });
    await check('native-retry-and-backoff', async () => {
      const next = await analyses.enqueue(user, surveyId, { ...config, model: 'qa-native-retry-fixture' });
      const failing = testProvider(768); failing.json = async () => { throw analysisError('Controlled native QA retry', { retryable: true }); };
      await processOwned(failing); const retry = await analyses.find(companyA, next); assert.equal(retry.stage, 'retry_wait'); assert.equal(retry.result, null);
      await admin.query('UPDATE jobs SET available_at=now() WHERE id=$1 AND company_id=$2', [retry.job_id, companyA]);
      await processOwned(testProvider(768)); assert.equal((await analyses.find(companyA, next)).status, 'completed');
    });
    await check('native-retry-exhaustion', async () => {
      const next = await analyses.enqueue(user, surveyId, { ...config, model: 'qa-native-exhaustion-fixture' });
      const failing = testProvider(768); failing.json = async () => { throw analysisError('Controlled native retry exhaustion', { retryable: true }); };
      for (let attempt = 1; attempt <= 3; attempt++) {
        await processOwned(failing); const value = await analyses.find(companyA, next);
        const job = (await admin.query('SELECT attempts,status FROM jobs WHERE id=$1 AND company_id=$2', [value.job_id, companyA])).rows[0];
        assert.equal(job.attempts, attempt); assert.equal(job.status, attempt < 3 ? 'pending' : 'failed');
        if (attempt < 3) await admin.query('UPDATE jobs SET available_at=now() WHERE id=$1 AND company_id=$2', [value.job_id, companyA]);
      }
      assert.equal((await analyses.find(companyA, next)).status, 'failed');
    });
    await check('native-expired-lease-and-stale-fencing', async () => {
      const next = await analyses.enqueue(user, surveyId, { ...config, model: 'qa-native-lease-fixture' });
      await exclusive(); const old = (await guardedWorker.query('SELECT * FROM claim_job()')).rows[0]; assert.equal(old.company_id, companyA);
      const stale = createAnalysisJobRepository(worker, old);
      await admin.query("UPDATE jobs SET locked_at=now()-interval '6 minutes' WHERE id=$1 AND company_id=$2", [old.id, companyA]);
      const renewed = (await guardedWorker.query('SELECT * FROM claim_job()')).rows[0]; assert.equal(renewed.id, old.id); assert.notEqual(renewed.lock_token, old.lock_token);
      await assert.rejects(stale.checkpoint('stale', 99), /lease lost/); await assert.rejects(stale.cache.putLlm('stale', {}), /lease lost/); await assert.rejects(stale.complete({}), /lease lost/);
      await admin.query("UPDATE jobs SET locked_at=now()-interval '6 minutes' WHERE id=$1 AND company_id=$2", [old.id, companyA]);
      await processOwned(testProvider(768)); assert.equal((await analyses.find(companyA, next)).status, 'completed');
    });
    await check('native-two-connection-skip-locked', async () => {
      const jobs = [randomUUID(), randomUUID()];
      for (const job of jobs) await admin.query("INSERT INTO jobs(id,company_id,requested_by,type) VALUES($1,$2,$3,'foundation_check')", [job, companyA, userA]);
      await exclusive(); const a = await worker.connect(), b = await worker.connect();
      try {
        await a.query('BEGIN'); await b.query('BEGIN');
        const first = (await a.query('SELECT * FROM claim_job()')).rows[0], second = (await b.query('SELECT * FROM claim_job()')).rows[0];
        assert.ok(jobs.includes(first.id) && jobs.includes(second.id)); assert.notEqual(first.id, second.id);
        assert.notEqual((await a.query('SELECT pg_backend_pid() AS n')).rows[0].n, (await b.query('SELECT pg_backend_pid() AS n')).rows[0].n);
        await a.query('COMMIT'); await b.query('COMMIT');
      } finally { await a.query('ROLLBACK'); await b.query('ROLLBACK'); a.release(); b.release(); }
      for (const job of jobs) await admin.query("UPDATE jobs SET status='completed',finished_at=now() WHERE id=$1 AND company_id=$2", [job, companyA]);
      await agent.post('/logout').type('form').send({ _csrf: csrf }).expect(302); await agent.get('/analyses').expect(302);
    });
  } finally {
    await admin.query('ROLLBACK').catch(() => {}); await admin.end().catch(() => {});
    await store.close(); await appPool.end(); await worker.end();
  }
  const after = await inspectQa(connection);
  if (after.securityHash !== before.securityHash) throw qaError('NATIVE_ROLE_GRANTS_CHANGED');
  return { status: 'passed', engine: 'native PostgreSQL only', target: { ...QA }, checks, fixture: { runId: id, companyIds: [companyA, companyB], recordsRetained: true }, securityHash: after.securityHash, migrationAction: 'verified existing names; no migration executed', inference: 'explicit software fixture provider; zero model/API calls', legacySetupSuites: 'not run; provisioning/migration/deletion paths excluded' };
}
