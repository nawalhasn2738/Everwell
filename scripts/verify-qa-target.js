import 'dotenv/config';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import pg from 'pg';
import assert from 'node:assert/strict';
import { existingQaEnvironment } from './lib/existing-qa.js';

if (process.argv.includes('--reuse-existing-test-credentials')) throw new Error('Test-source credential reuse was removed; supply private QA credentials explicitly.');

// Read-only preflight. Current CLI branch/compute metadata must be fetched
// separately; .neon's production selection and database credentials stay intact.
try {
  const env = await existingQaEnvironment(process.env);
  const qa = new URL(env.TEST_DATABASE_URL), production = new URL(env.DATABASE_URL_UNPOOLED);
  const normalize = host => host.replace('-pooler', '');
  assert.notEqual(normalize(qa.hostname), normalize(production.hostname));
  const json = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
  const branch = await json('tmp/qa-branch-current.private.json'), computes = await json('tmp/qa-compute-current.private.json');
  assert.equal(branch.id, 'br-quiet-lab-bifm2056'); assert.equal(branch.project_id, 'wandering-sky-60616421');
  assert.equal(branch.name, 'everwell-qa-integration-20261218'); assert.equal(branch.default, false); assert.equal(branch.primary, false);
  assert.ok(computes.some(c => c.branch_id === branch.id && normalize(c.host) === normalize(qa.hostname)));
  const roles = [];
  for (const [name, secret] of [['everwell_app', env.OLLAMA_QA_APP_PASSWORD], ['everwell_worker', env.OLLAMA_QA_WORKER_PASSWORD]]) {
    assert.ok(secret);
    const url = new URL(qa); url.username = name; url.password = secret;
    const client = new pg.Client({ connectionString: url.href, connectionTimeoutMillis: 10000 });
    try {
      await client.connect();
      const role = (await client.query('SELECT current_user,current_database() AS database,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user')).rows[0];
      assert.equal(role.current_user, name); assert.equal(role.database, 'neondb'); assert.equal(role.rolsuper, false); assert.equal(role.rolbypassrls, false); roles.push(role);
    } finally { await client.end(); }
  }
  const inspector = new pg.Client({ connectionString: qa.href, connectionTimeoutMillis: 10000 });
  let count;
  try { await inspector.connect(); count = (await inspector.query("SELECT count(*)::int AS n FROM jobs WHERE status IN ('pending','running')")).rows[0].n; }
  finally { await inspector.end(); }
  assert.equal(count, 0);
  const evidence = { target: { project: branch.project_id, branch: branch.id, name: branch.name, database: 'neondb' }, verifiedAgainstCurrentCompute: true,
    endpointSha256: createHash('sha256').update(normalize(qa.hostname)).digest('hex'), roles, pendingOrRunningJobs: count, observedAt: new Date().toISOString() };
  await writeFile('tmp/mvp-qa-preflight.json', JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence));
} catch (error) { console.error(JSON.stringify({ status: 'blocked', reason: 'QA identity, restricted credentials or empty-queue preflight failed', code: error.code })); process.exitCode = 1; }
