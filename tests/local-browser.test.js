import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import { scopedLocalPool, createLocalBrowserApplication } from './e2e/lib/local-database.mjs';
import { migrate } from '../scripts/migrate.js';
import { provisionRoles } from '../scripts/roles.js';
import { databaseTestCredentials } from './fixtures/database-credentials.js';
import { withTenant } from '../src/db.js';

test('local browser SQL scope preserves real role boundaries and releases failed transactions', async () => {
  const database = new PGlite({ extensions: { vector } });
  const backing = new pg.Pool({ ...createPgConfig(database), max: 1 });
  const owner = scopedLocalPool(backing, 'postgres');
  const app = scopedLocalPool(backing, 'everwell_app');
  const worker = scopedLocalPool(backing, 'everwell_worker');
  try {
    await migrate(owner); await provisionRoles(owner, databaseTestCredentials({}));
    const company = (await owner.query("INSERT INTO companies(slug,name) VALUES('local-scope','Local scope') RETURNING id")).rows[0].id;
    await owner.query("INSERT INTO users(company_id,email,password_hash,role) VALUES($1,'local@example.invalid','not-a-login-hash','admin')", [company]);
    assert.equal((await app.query('SELECT * FROM users')).rowCount, 0);
    assert.equal((await withTenant(app, company, db => db.query('SELECT * FROM users'))).rowCount, 1);
    await assert.rejects(withTenant(app, company, db => db.query('SELECT * FROM missing_local_fixture_table')), /does not exist/);
    assert.equal((await app.query('SELECT * FROM users')).rowCount, 0);
    await assert.rejects(app.query('SELECT * FROM claim_job()'), /permission denied/);
    const identities = await Promise.all([app, worker, owner, app].map(pool => pool.query('SELECT current_user')));
    assert.deepEqual(identities.map(r => r.rows[0].current_user), ['everwell_app', 'everwell_worker', 'postgres', 'everwell_app']);
    const flags = (await worker.query('SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user')).rows[0];
    assert.deepEqual(flags, { rolsuper: false, rolbypassrls: false });
    assert.throws(() => scopedLocalPool(backing, 'unknown_role'), /Invalid local fixture role/);
  } finally { await backing.end(); await database.close(); }
});

test('local browser SQL bridge rejects missing authentication and arbitrary roles without hosted fallback', async () => {
  const keys = ['E2E_LOCAL_QA', 'E2E_LOCAL_TOKEN', 'E2E_LOCAL_PASSWORD', 'E2E_RUN_ID'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  let local, server;
  try {
    process.env.E2E_LOCAL_QA = '1'; delete process.env.E2E_LOCAL_TOKEN;
    await assert.rejects(createLocalBrowserApplication(), /Explicit isolated local/);
    process.env.E2E_LOCAL_TOKEN = randomBytes(32).toString('hex');
    process.env.E2E_LOCAL_PASSWORD = randomBytes(32).toString('base64url');
    process.env.E2E_RUN_ID = `bridge-${randomUUID()}`;
    local = await createLocalBrowserApplication();
    server = createServer((req, res) => local.handler(req, res));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}/__e2e/local-db`;
    const send = (body, authenticated = true) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(authenticated ? { Authorization: `Bearer ${process.env.E2E_LOCAL_TOKEN}` } : {}) }, body: JSON.stringify(body), redirect: 'error' });
    assert.equal((await send({ action: 'query', role: 'postgres', sql: 'SELECT current_user' }, false)).status, 403);
    assert.equal((await send({ action: 'query', role: 'unknown_role', sql: 'SELECT current_user' })).status, 409);
    const result = await send({ action: 'query', role: 'everwell_app', sql: 'SELECT current_user' });
    assert.equal(result.status, 200); assert.equal((await result.json()).rows[0].current_user, 'everwell_app');
    assert.equal(local.identity.mode, 'local-pglite');
    assert.deepEqual(local.identity.roles.map(r => [r.current_user, r.rolsuper, r.rolbypassrls]), [['everwell_app', false, false], ['everwell_worker', false, false]]);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (local) await local.close();
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});
