import { test } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import { migrate } from '../scripts/migrate.js';
import { provisionRoles } from '../scripts/roles.js';
import { databaseTestCredentials } from './fixtures/database-credentials.js';
import { seed } from '../scripts/seed.js';
import { createRepositories } from '../src/repositories/index.js';
import { withTenant, assertRuntimeRole } from '../src/db.js';
import { createApp } from '../src/app.js';
import { processNextJob } from '../src/worker/queue.js';
import { hash, token, login } from './helpers.js';

test('database integration: migrations, RLS, persistent sessions and queue', async t => {
  const rolePasswords = databaseTestCredentials();
  // Set TEST_DATABASE_URL to a disposable superuser-owned pgvector database to
  // repeat this same suite against native PostgreSQL. Tests never drop tables.
  const embedded = process.env.TEST_DATABASE_URL ? null : new PGlite({ extensions: { vector } });
  const backingPool = new pg.Pool(embedded ? { ...createPgConfig(embedded), max: 1 } : { connectionString: process.env.TEST_DATABASE_URL, max: 1 });
  // SET ROLE is session-scoped. Pool.query discards its connection after an
  // expected permission error, which otherwise reconnects as the setup owner.
  // Reserve a real native session so all unchanged role/RLS assertions exercise
  // the intended identity. The separate concurrency suite still uses two PIDs.
  const connection = embedded ? null : await backingPool.connect();
  const pool = connection ? {
    query: connection.query.bind(connection),
    connect: async () => ({ query: connection.query.bind(connection), release() {} }),
    on: backingPool.on.bind(backingPool),
    end: async () => { connection.release(); await backingPool.end(); },
  } : backingPool;
  const store = new (connectPgSimple(session))({ pool, tableName: 'sessions', pruneSessionInterval: false });
  try {
    await migrate(pool);
    await migrate(pool);
    await assert.rejects(assertRuntimeRole(pool), /must not be a superuser/);
    assert.equal((await pool.query('SELECT count(*)::int AS count FROM schema_migrations')).rows[0].count, 9);
    await provisionRoles(pool, rolePasswords);
    await t.test('repeatable seed creates all three roles in two isolated companies', async () => {
      await seed(pool, 'Seed-password-for-testing');
      const original = (await pool.query("SELECT password_hash FROM users JOIN companies ON companies.id=users.company_id WHERE companies.slug='everwell-demo' AND users.role='admin'")).rows[0].password_hash;
      await seed(pool, 'Different-seed-password-123');
      const accounts = (await pool.query("SELECT users.role,companies.slug,password_hash FROM users JOIN companies ON companies.id=users.company_id WHERE companies.slug IN ('everwell-demo','second-demo')")).rows;
      assert.equal(accounts.length, 6);
      assert.deepEqual([...new Set(accounts.map(a => a.role))].sort(), ['admin', 'analyst', 'viewer']);
      assert.equal(accounts.find(a => a.slug === 'everwell-demo' && a.role === 'admin').password_hash, original);
    });
    const suffix = Date.now();
    const companyA = (await pool.query("INSERT INTO companies(slug,name) VALUES($1,'Integration A') RETURNING id", [`test-a-${suffix}`])).rows[0].id;
    const companyB = (await pool.query("INSERT INTO companies(slug,name) VALUES($1,'Integration B') RETURNING id", [`test-b-${suffix}`])).rows[0].id;
    const userA = (await pool.query("INSERT INTO users(company_id,email,password_hash,role) VALUES($1,'admin@test.local',$2,'admin') RETURNING id", [companyA, hash])).rows[0].id;
    const userB = (await pool.query("INSERT INTO users(company_id,email,password_hash,role) VALUES($1,'admin@test.local',$2,'admin') RETURNING id", [companyB, hash])).rows[0].id;
    const documentB = (await pool.query("INSERT INTO documents(company_id,created_by,title) VALUES($1,$2,'Tenant B secret') RETURNING id", [companyB, userB])).rows[0].id;
    const repositories = createRepositories(pool);
    await pool.query('SET ROLE everwell_app');

    await t.test('runtime role has no superuser or RLS bypass; missing context reveals no rows', async () => {
      const role = (await pool.query('SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user')).rows[0];
      await assertRuntimeRole(pool);
      assert.equal(role.rolsuper, false); assert.equal(role.rolbypassrls, false);
      await pool.query('SELECT 1 FROM schema_migrations LIMIT 1'); // server startup query
      assert.equal((await pool.query('SELECT * FROM users')).rowCount, 0);
      assert.equal((await pool.query('SELECT * FROM documents')).rowCount, 0);
      await assert.rejects(pool.query('SELECT * FROM claim_job()'), /permission denied/);
    });

    await t.test('RLS blocks foreign reads and inserts even without repository predicates', async () => {
      await withTenant(pool, companyA, async db => {
        assert.equal((await db.query('SELECT * FROM documents WHERE id=$1', [documentB])).rowCount, 0);
        assert.equal((await db.query('SELECT * FROM users WHERE id=$1', [userB])).rowCount, 0);
      });
      await assert.rejects(withTenant(pool, companyA, db => db.query("INSERT INTO documents(company_id,created_by,title) VALUES($1,$2,'forbidden')", [companyB, userB])), /row-level security/);
      await assert.rejects(withTenant(pool, companyA, db => db.query("INSERT INTO documents(company_id,created_by,title) VALUES($1,$2,'foreign author')", [companyA, userB])), /foreign key/);
      // Context cannot leak to the next request after commit or rollback.
      assert.equal((await pool.query('SELECT * FROM users')).rowCount, 0);
      assert.equal(await repositories.documents.find(companyA, documentB), undefined);
    });

    await t.test('HTTP login persists sessions in PostgreSQL and isolates document access', async () => {
      const app = createApp({ config: { sessionSecret: 'integration-secret-at-least-32-characters', cookieSecure: false, trustProxy: false, production: false }, pool, sessionStore: store });
      const { agent } = await login(app, 'admin', `test-a-${suffix}`);
      assert.ok((await pool.query('SELECT count(*)::int AS count FROM sessions')).rows[0].count > 0);
      const home = await agent.get('/').expect(200);
      const result = await agent.post('/documents').type('form').send({ _csrf: token(home), title: 'Tenant A draft', content: 'Working document', company_id: companyB }).expect(302);
      await agent.get(result.headers.location).expect(200);
      await agent.get(`/documents/${documentB}`).expect(404);
      await agent.post('/logout').type('form').send({ _csrf: token(home) }).expect(302);
      await agent.get('/').expect(302).expect('Location', '/login');
    });

    await t.test('worker completes a tenant job and audit event exactly once', async () => {
      const job = await repositories.jobs.enqueue(companyA, userA);
      assert.equal((await repositories.jobs.list(companyB)).some(j => j.id === job.id), false);
      await pool.query('RESET ROLE');
      await pool.query('SET ROLE everwell_worker');
      assert.equal(await processNextJob(pool), true);
      assert.equal(await processNextJob(pool), false);
      await pool.query('RESET ROLE');
      assert.equal((await pool.query('SELECT status FROM jobs WHERE id=$1', [job.id])).rows[0].status, 'completed');
      assert.equal((await pool.query('SELECT count(*)::int AS count FROM audit_events WHERE entity_id=$1', [job.id])).rows[0].count, 1);
      await pool.query('SET ROLE everwell_app');
    });

    await t.test('pgvector accepts embeddings and cross-company chunk references fail', async () => {
      await pool.query('RESET ROLE');
      await withTenant(pool, companyB, db => db.query("INSERT INTO document_chunks(company_id,document_id,ordinal,content,embedding) VALUES($1,$2,0,'chunk','[1,2,3]')", [companyB, documentB]));
      assert.equal((await pool.query('SELECT vector_dims(embedding) AS dims FROM document_chunks WHERE document_id=$1', [documentB])).rows[0].dims, 3);
      await assert.rejects(withTenant(pool, companyA, db => db.query("INSERT INTO document_chunks(company_id,document_id,ordinal,content) VALUES($1,$2,1,'foreign')", [companyA, documentB])), /foreign key/);
    });
  } finally {
    await store.close();
    await pool.end();
    if (embedded) await embedded.close();
  }
});
