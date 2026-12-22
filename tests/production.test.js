import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createHash } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { rateLimit } from 'express-rate-limit';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import { readConfig } from '../src/config.js';
import { productionConfiguration, assertProductionDatabase, requireDeploymentTarget, productionPool } from '../src/production.js';
import { createVercelHandler } from '../src/vercel-runtime.js';
import { postgresRateLimitStore } from '../src/security/rate-limit-store.js';
import { streamDownload } from '../src/http/download.js';
import { migrate } from '../scripts/migrate.js';
import { provisionRoles } from '../scripts/roles.js';
import { databaseTestCredentials } from './fixtures/database-credentials.js';
import { scopedLocalPool } from './e2e/lib/local-database.mjs';

const target = { projectId: 'wandering-sky-60616421', branchId: 'br-wandering-art-bie630on', database: 'neondb', endpointHost: 'ep-release-fixture.ap-southeast-1.aws.neon.tech' };
function environment() {
  const url = new URL('postgresql://everwell_app@ep-release-fixture-pooler.ap-southeast-1.aws.neon.tech/neondb'); url.password = randomBytes(32).toString('hex');
  return { NODE_ENV: 'production', EVERWELL_ENVIRONMENT: 'production', VERCEL_ENV: 'production', APP_DATABASE_URL: url.href,
    NEON_PROJECT_ID: target.projectId, NEON_BRANCH_ID: target.branchId, NEON_DATABASE_NAME: target.database, NEON_TARGET_JSON: JSON.stringify(target),
    SESSION_SECRET: randomBytes(40).toString('hex'), COOKIE_SECURE: 'true', TRUST_PROXY: 'true', LLM_PROVIDER: 'ollama', CLASSIFICATION_BATCH_SIZE: '1', CLASSIFICATION_EXACT_REUSE: 'true', APP_ORIGIN: 'https://release.example.invalid',
    UPLOAD_STORAGE: 'neon', UPLOAD_BUCKET_PRIVATE: 'true', AWS_ENDPOINT_URL_S3: 'https://storage.example.invalid', AWS_REGION: 'test-region', NEON_UPLOAD_BUCKET: 'private-fixture',
    AWS_ACCESS_KEY_ID: randomBytes(24).toString('hex'), AWS_SECRET_ACCESS_KEY: randomBytes(32).toString('hex'), CSV_MAX_FILE_BYTES: '10485760' };
}

test('production configuration pins project/branch/database/role and rejects QA, ambiguous URLs, unsafe cookies and storage', () => {
  const env = environment(), config = readConfig(env);
  assert.equal(config.productionIdentity.role, 'app'); assert.equal(config.cookieSecure, true); assert.equal(config.ingestion.maxFileBytes, 10485760);
  assert.throws(() => productionPool(config.productionIdentity), /Source-pinned deployment target/);
  requireDeploymentTarget(config.productionIdentity, { production: target });
  assert.throws(() => requireDeploymentTarget(config.productionIdentity, { production: { ...target, branchId: 'br-quiet-lab-bifm2056' } }), /Source-pinned deployment target/);
  for (const overrides of [{ NEON_BRANCH_ID: 'br-quiet-lab-bifm2056' }, { NEON_PROJECT_ID: 'other' }, { COOKIE_SECURE: 'false' }, { TRUST_PROXY: 'false' }, { UPLOAD_STORAGE: 'local' }, { UPLOAD_BUCKET_PRIVATE: 'false' }, { CSV_MAX_FILE_BYTES: '10485761' }, { TEST_DATABASE_URL: 'private-config-present' }, { DATABASE_URL: 'owner-config-present' }, { WORKER_DATABASE_URL: 'other-role-config-present' }, { APP_ORIGIN: 'http://release.example.invalid' }, { LLM_PROVIDER: 'openai' }]) assert.throws(() => readConfig({ ...env, ...overrides }));
  for (const key of ['NEON_TARGET_JSON', 'NEON_PROJECT_ID', 'NEON_BRANCH_ID', 'NEON_DATABASE_NAME', 'SESSION_SECRET', 'AWS_SECRET_ACCESS_KEY', 'APP_ORIGIN']) assert.throws(() => readConfig({ ...env, [key]: '' }));
  const wrong = new URL(env.APP_DATABASE_URL); wrong.hostname = 'ep-old-fixture-pooler.ap-southeast-1.aws.neon.tech'; assert.throws(() => productionConfiguration({ ...env, APP_DATABASE_URL: wrong.href }));
  wrong.hostname = target.endpointHost; assert.throws(() => productionConfiguration({ ...env, APP_DATABASE_URL: wrong.href }));
  const worker = { ...env, EVERWELL_PROCESS_ROLE: 'worker' }; delete worker.APP_DATABASE_URL; wrong.username = 'everwell_worker'; worker.WORKER_DATABASE_URL = wrong.href;
  assert.equal(readConfig(worker).productionIdentity.role, 'worker');
  wrong.hostname = target.endpointHost.replace('.', '-pooler.'); assert.throws(() => readConfig({ ...worker, WORKER_DATABASE_URL: wrong.href }));
});

test('development pinning accepts pooled/direct aliases without accepting another endpoint', () => {
  const env = environment(); delete env.NODE_ENV; env.DATABASE_URL = env.APP_DATABASE_URL; env.DATABASE_URL_UNPOOLED = env.APP_DATABASE_URL.replace('-pooler.', '.');
  assert.equal(readConfig(env).databaseUrl, env.APP_DATABASE_URL);
});

test('serverless handler initializes once per instance and contains startup failure without private error output', async () => {
  let starts = 0;
  const handler = createVercelHandler({ bootstrap: async () => { starts++; return { app: (req, res) => res.end('ready'), pool: { end: async () => {} } }; } });
  await Promise.all(Array.from({ length: 3 }, () => request(handler).get('/health').expect(200).expect('ready')));
  assert.equal(starts, 1); await handler.close();
  const secret = randomBytes(32).toString('hex'); let attempts = 0;
  const failed = createVercelHandler({ bootstrap: async () => { attempts++; throw Error(secret); } });
  const first = await request(failed).get('/health').expect(503); await request(failed).get('/login').expect(503);
  assert.equal(attempts, 1); assert.equal(first.text.includes(secret), false); assert.equal(first.headers['cache-control'], 'no-store');
});

test('startup role policy rejects elevated, membership-bearing, wrong-role or wrong-database identities', async () => {
  const baseline = { current_user: 'everwell_app', database: 'neondb', rolcanlogin: true, rolsuper: false, rolbypassrls: false, rolcreatedb: false, rolcreaterole: false, memberships: 0 };
  const pool = row => ({ query: async sql => ({ rows: sql.includes('pg_roles') ? [row] : [{ ready: true }] }) });
  await assertProductionDatabase(pool(baseline), { role: 'app', target });
  for (const bad of [{ rolsuper: true }, { rolbypassrls: true }, { rolcreatedb: true }, { rolcreaterole: true }, { memberships: 1 }, { rolcanlogin: false }, { current_user: 'postgres' }, { database: 'other' }]) await assert.rejects(assertProductionDatabase(pool({ ...baseline, ...bad }), { role: 'app', target }));
});

test('shared rate limiter uses real SQL across instances, preserves role boundaries and fails closed', async () => {
  const db = new PGlite({ extensions: { vector } }), backing = new pg.Pool({ ...createPgConfig(db), max: 1 });
  const owner = scopedLocalPool(backing, 'postgres'), app = scopedLocalPool(backing, 'everwell_app'), worker = scopedLocalPool(backing, 'everwell_worker');
  const secret = randomBytes(40).toString('hex');
  try {
    // Exercise the upgrade grant path without the credential-changing
    // provisioner: an existing restricted role gets only function execution.
    await owner.query('CREATE ROLE everwell_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE');
    await migrate(owner);
    const upgraded = (await owner.query("SELECT has_function_privilege('everwell_app','consume_rate_limit(text,integer)','EXECUTE') AS granted,rolpassword IS NULL AS password_unchanged FROM pg_authid WHERE rolname='everwell_app'")).rows[0];
    assert.equal(upgraded.granted, true); assert.equal(upgraded.password_unchanged, true);
    await provisionRoles(owner, databaseTestCredentials({}));
    await assertProductionDatabase(app,{role:'app',target:{database:'postgres'}});
    await owner.query('REVOKE INSERT ON upload_intents FROM everwell_app');
    await assert.rejects(assertProductionDatabase(app,{role:'app',target:{database:'postgres'}}),/private upload migration/);
    await owner.query('GRANT INSERT ON upload_intents TO everwell_app');
    const one = postgresRateLimitStore(app, secret, 'login'), two = postgresRateLimitStore(app, secret, 'login'), upload = postgresRateLimitStore(app, secret, 'upload');
    one.init({ windowMs: 900000 }); assert.throws(() => two.init({ windowMs: 1 }));
    assert.equal((await one.increment('client-address')).totalHits, 1); assert.equal((await two.increment('client-address')).totalHits, 2); assert.equal((await upload.increment('client-address')).totalHits, 1);
    assert.equal((await postgresRateLimitStore(app, secret, 'upload-completion').increment('client-address')).totalHits, 1);
    await assert.rejects(app.query('SELECT * FROM rate_limit_buckets'), /permission denied/);
    await assert.rejects(worker.query('SELECT * FROM consume_rate_limit($1,900000)', ['a'.repeat(64)]), /permission denied/);
    await assert.rejects(app.query('SELECT * FROM consume_rate_limit($1,1)', ['a'.repeat(64)]), /Invalid rate limit/);
    await owner.query("UPDATE rate_limit_buckets SET reset_at=now()-interval '1 second'");
    assert.equal((await two.increment('client-address')).totalHits, 1);
    const create = () => { const web = express(); web.post('/check', rateLimit({ windowMs: 900000, limit: 2, store: postgresRateLimitStore(app, secret, 'login'), standardHeaders: 'draft-8', legacyHeaders: false }), (req, res) => res.sendStatus(204)); return web; };
    const left = create(), right = create();
    await request(left).post('/check').expect(204); await request(right).post('/check').expect(204); await request(left).post('/check').expect(429);
    const rows = (await owner.query('SELECT key FROM rate_limit_buckets')).rows;
    assert.ok(rows.every(r => /^[a-f0-9]{64}$/.test(r.key)));
    const unavailable = express(); unavailable.post('/check', rateLimit({ windowMs: 900000, limit: 2, store: postgresRateLimitStore({ query: async () => { throw Error('offline'); } }, secret, 'login') }), (req, res) => res.sendStatus(204));
    unavailable.use((err, req, res, next) => res.sendStatus(503));
    await request(unavailable).post('/check').expect(503);
  } finally { await backing.end(); await db.close(); }
});

test('download streaming preserves multi-megabyte UTF-8 bytes without a buffered Content-Length', async () => {
  const text = 'a'.repeat(65535) + '🌱é\r\n' + 'report,'.repeat(800000), app = express();
  app.get('/download', (req, res) => streamDownload(res, text, 'text/csv; charset=utf-8'));
  const response = await request(app).get('/download').expect(200);
  assert.equal(response.headers['content-length'], undefined); assert.equal(response.headers['transfer-encoding'], 'chunked');
  assert.equal(createHash('sha256').update(response.text).digest('hex'), createHash('sha256').update(text).digest('hex'));
});
