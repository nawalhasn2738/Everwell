import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import request from 'supertest';
import pino from 'pino';
import { migrate } from '../../../scripts/migrate.js';
import { provisionRoles } from '../../../scripts/roles.js';
import { seed } from '../../../scripts/seed.js';
import { createApp } from '../../../src/app.js';
import { analysisConfig } from '../../../src/analysis/config.js';
import { ingestionConfig } from '../../../src/ingestion/config.js';
import { loadPlaybook } from '../../../src/recommendations/playbook.js';
import { hash } from '../../../src/analysis/util.js';
import { processNextJob } from '../../../src/worker/queue.js';
import { testProvider } from '../../fixtures/analysis-provider.js';
import { databaseTestCredentials } from '../../fixtures/database-credentials.js';

const baseURL = 'http://127.0.0.1:3107';
const sqlRoles = ['postgres', 'everwell_app', 'everwell_worker'];
function localSecrets() {
  if (process.env.E2E_LOCAL_QA !== '1' || !/^[a-f0-9]{64}$/.test(process.env.E2E_LOCAL_TOKEN || '') || !process.env.E2E_LOCAL_PASSWORD) throw Error('Explicit isolated local browser configuration required');
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(process.env.E2E_RUN_ID || '')) throw Error('Unique filename-safe local run identity required');
}
// PGlite has one backend. Checkouts serialize real SQL transactions and SET
// ROLE; this is embedded browser evidence, never native concurrency evidence.
export function scopedLocalPool(backing, role) {
  if (!sqlRoles.includes(role)) throw Error('Invalid local fixture role');
  const connect = async () => {
    const raw = await backing.connect(); let released = false;
    try { await raw.query('RESET ROLE'); if (role !== 'postgres') await raw.query(`SET ROLE ${pg.escapeIdentifier(role)}`); }
    catch (error) { raw.release(true); throw error; }
    return { query: raw.query.bind(raw), async release() { if (released) return; released = true; try { await raw.query('ROLLBACK'); await raw.query('RESET ROLE'); } finally { raw.release(); } } };
  };
  return { connect, async query(sql, values) { const client = await connect(); try { return await client.query(sql, values); } finally { await client.release(); } }, on() {}, async end() {} };
}

export async function createLocalBrowserApplication() {
  localSecrets();
  const root = resolve('tmp/e2e-local', process.env.E2E_RUN_ID);
  await mkdir(root, { recursive: true });
  const database = new PGlite({ extensions: { vector } }), backing = new pg.Pool({ ...createPgConfig(database), max: 1 });
  const owner = scopedLocalPool(backing, 'postgres'), appPool = scopedLocalPool(backing, 'everwell_app'), workerPool = scopedLocalPool(backing, 'everwell_worker');
  await migrate(owner); await provisionRoles(owner, databaseTestCredentials({})); await seed(owner, process.env.E2E_LOCAL_PASSWORD);
  const settings = { baseURL, target: { project: 'local-pglite', branch: 'disposable-browser', database: 'postgres' },
    accounts: { company: 'everwell-demo', foreignCompany: 'second-demo', admin: 'admin@everwell.local', viewer: 'viewer@everwell.local' }, fixtures: {} };
  const config = { sessionSecret: randomBytes(48).toString('hex'), cookieSecure: false, trustProxy: false, production: false, uploadDir: resolve(root, 'uploads'),
    ingestion: ingestionConfig({}), playbook: loadPlaybook({}), analysis: analysisConfig({ LLM_PROVIDER: 'ollama', CLASSIFICATION_EXACT_REUSE: 'true' }) };
  const store = new (connectPgSimple(session))({ pool: appPool, tableName: 'sessions', createTableIfMissing: false, pruneSessionInterval: false });
  const app = createApp({ pool: appPool, config, sessionStore: store, httpLogger: pino({ enabled: false }) });
  const token = page => page.text.match(/name="_csrf" value="([a-f0-9]+)"/)[1];
  const agent = request.agent(app), login = await agent.get('/login');
  await agent.post('/login').type('form').send({ _csrf: token(login), company: settings.accounts.company, email: settings.accounts.admin, password: process.env.E2E_LOCAL_PASSWORD }).expect(302);
  let csrf = token(await agent.get('/'));
  await agent.post('/questionnaire').type('form').send({ _csrf: csrf, base_version: '0', company_profile: 'Synthetic local browser fixture company.', goals: 'Verify browser workflows with explicit software fixtures.', competitors: '', pain_points: '', area_ui_clutter_expectation: 'strong', area_ui_clutter_statement: 'The interface is declared simple.' }).expect(302);
  const provider = testProvider(768);
  const seedFixture = async (name, csv, idColumn = 'id') => {
    csrf = token(await agent.get('/'));
    const upload = await agent.post('/surveys').field('_csrf', csrf).field('reference_year', '2026').attach('file', Buffer.from(csv), `local-${name}.csv`).expect(302);
    const surveyId = upload.headers.location.split('/')[2];
    await agent.post(`/surveys/${surveyId}/mapping`).type('form').send({ _csrf: csrf, map_respondent_id: idColumn, map_text: 'text' }).expect(302);
    const started = await agent.post('/analyses').type('form').send({ _csrf: csrf, survey_id: surveyId }).expect(302);
    const analysisId = started.headers.location.split('/')[2];
    await processNextJob(workerPool, { providerFactory: () => provider });
    const status = await agent.get(`/analyses/${analysisId}/status`).expect(200); if (status.body.status !== 'completed') throw Error('Local software fixture analysis failed');
    await agent.post(`/analyses/${analysisId}/recommendations`).type('form').send({ _csrf: csrf }).expect(302);
    await processNextJob(workerPool);
    await agent.get(`/analyses/${analysisId}/results`).expect(200);
    settings.fixtures[name] = analysisId;
  };
  const complaint = 'The interface is cluttered and difficult to navigate.';
  await seedFixture('positive', 'id,text\n' + Array.from({ length: 12 }, (_, i) => `${i + 1},${complaint}`).join('\n'));
  await seedFixture('lowSample', 'id,text\n' + Array.from({ length: 4 }, (_, i) => `${i + 1},${complaint}`).join('\n'));
  await seedFixture('pagination', await readFile('examples/benchmarks/ollama-1000/survey.csv', 'utf8'), 'respondent_id');
  const roles = [];
  for (const pool of [appPool, workerPool]) roles.push((await pool.query('SELECT current_user,current_database() AS database,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user')).rows[0]);
  const identity = { target: settings.target, mode: 'local-pglite', settings, localRoot: root, endpointHash: hash('local-pglite:' + process.env.E2E_RUN_ID), roles, pendingOrRunningJobs: 0, baseURL,
    evidenceBoundary: 'Real browser and embedded SQL with serialized SET ROLE; fixtures use a software provider. Not native PostgreSQL or live AI evidence.' };
  const pools = { postgres: owner, everwell_app: appPool, everwell_worker: workerPool }, leases = new Map();
  const rpc = async (req, res) => {
    if (req.method !== 'POST' || req.headers.authorization !== `Bearer ${process.env.E2E_LOCAL_TOKEN}`) { res.writeHead(403); res.end(); return; }
    try {
      const chunks = []; let size = 0;
      for await (const chunk of req) { size += chunk.length; if (size > 1024 * 1024) throw Error(); chunks.push(chunk); }
      const body = JSON.parse(Buffer.concat(chunks)); if (!sqlRoles.includes(body.role)) throw Error();
      let value;
      if (body.action === 'connect') { const lease = randomUUID(), client = await pools[body.role].connect(); leases.set(lease, { role: body.role, client }); value = { lease }; }
      else if (body.lease) {
        const record = leases.get(body.lease); if (!record || record.role !== body.role) throw Error();
        if (body.action === 'release') { leases.delete(body.lease); await record.client.release(); value = {}; }
        else if (body.action === 'query') value = await record.client.query(body.sql, body.values);
        else throw Error();
      } else if (body.action === 'query') value = await pools[body.role].query(body.sql, body.values);
      else throw Error();
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ rows: value.rows, rowCount: value.rowCount, lease: value.lease }));
    } catch { res.writeHead(409, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Local embedded fixture operation failed' })); }
  };
  return { identity, async handler(req, res) {
    if (req.url === '/__e2e/identity' && req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(identity)); }
    else if (req.url === '/__e2e/local-db') await rpc(req, res);
    else app(req, res);
  }, async close() { for (const { client } of leases.values()) await client.release(); leases.clear(); await store.close(); await backing.end(); await database.close(); } };
}

export async function localBrowserEnvironment() {
  localSecrets();
  const response = await fetch(baseURL + '/__e2e/identity', { redirect: 'error' }); if (!response.ok) throw Error('Local QA server unavailable');
  const identity = await response.json(); if (identity.mode !== 'local-pglite' || identity.target.project !== 'local-pglite') throw Error('Local browser endpoint identity mismatch');
  const pending = new Set();
  const remotePool = role => {
    const rpc = async body => {
      const result = await fetch(baseURL + '/__e2e/local-db', { method: 'POST', redirect: 'error', headers: { Authorization: `Bearer ${process.env.E2E_LOCAL_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, role }) });
      if (!result.ok) throw Error('Local embedded SQL operation failed'); return result.json();
    };
    return { query: (sql, values) => rpc({ action: 'query', sql, values }), async connect() {
      const { lease } = await rpc({ action: 'connect' });
      return { query: (sql, values) => rpc({ action: 'query', sql, values, lease }), release() { const value = rpc({ action: 'release', lease }); pending.add(value); value.finally(() => pending.delete(value)).catch(() => {}); return value; } };
    }, async end() { await Promise.all([...pending]); }, on() {} };
  };
  return { mode: 'local-pglite', identity, localRoot: identity.localRoot, settings: identity.settings, endpointHash: identity.endpointHash,
    env: { SEED_PASSWORD: process.env.E2E_LOCAL_PASSWORD, LLM_PROVIDER: 'ollama', OLLAMA_BASE_URL: 'http://localhost:11434' },
    appPool: remotePool('everwell_app'), workerPool: remotePool('everwell_worker'), inspectionPool: remotePool('postgres') };
}
