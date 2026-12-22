import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import { migrate } from '../scripts/migrate.js';
import { provisionRoles } from '../scripts/roles.js';
import { databaseTestCredentials } from './fixtures/database-credentials.js';
import { withTenant } from '../src/db.js';
import { createAnalysisRepository } from '../src/repositories/analyses.js';
import { createSurveyRepository } from '../src/repositories/surveys.js';
import { analysisConfig } from '../src/analysis/config.js';
import { createAnalysisProvider } from '../src/analysis/provider.js';
import { ingestionConfig } from '../src/ingestion/config.js';
import { validateDataset } from '../src/ingestion/validate.js';
import { readCsv } from '../src/ingestion/csv.js';
import { processNextJob } from '../src/worker/queue.js';
import { testProvider } from './fixtures/analysis-provider.js';
import { hash } from './helpers.js';

test('additive embedding migration preserves old vectors and enforces vector length without changing RLS', async () => {
  const db = new PGlite({ extensions: { vector } });
  const pool = new pg.Pool({ ...createPgConfig(db), max: 1 });
  try {
    await db.exec('CREATE TABLE schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const file of (await readdir(new URL('../migrations/', import.meta.url))).filter(f => f.endsWith('.sql') && !f.startsWith('007_')).sort()) {
      await db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
      await db.query('INSERT INTO schema_migrations(name) VALUES($1)', [file]);
    }
    const company = (await db.query("INSERT INTO companies(slug,name) VALUES('old','Old data') RETURNING id")).rows[0].id;
    const old = JSON.stringify([1,...Array(1535).fill(0)]);
    await db.query('INSERT INTO embedding_cache(company_id,cache_key,model,dimensions,embedding) VALUES($1,$2,$3,1536,$4::vector)', [company, 'old-key', 'text-embedding-3-small', old]);
    await migrate(pool); await migrate(pool);
    const row = (await db.query('SELECT provider,dimensions,embedding::text AS embedding FROM embedding_cache WHERE cache_key=$1', ['old-key'])).rows[0];
    assert.equal(row.provider, 'openai'); assert.equal(row.dimensions, 1536); assert.deepEqual(JSON.parse(row.embedding), JSON.parse(old));
    await db.query('INSERT INTO embedding_cache(company_id,cache_key,model,dimensions,embedding,provider) VALUES($1,$2,$3,768,$4::vector,$5)', [company, 'local', 'nomic-embed-text', JSON.stringify(Array(768).fill(1)), 'ollama']);
    await assert.rejects(db.query('INSERT INTO embedding_cache(company_id,cache_key,model,dimensions,embedding) VALUES($1,$2,$3,768,$4::vector)', [company, 'wrong', 'wrong', '[1,0]']), /embedding_cache_dimensions_match/);
    const policy = (await db.query("SELECT relrowsecurity,relforcerowsecurity FROM pg_class WHERE relname='embedding_cache'")).rows[0];
    assert.deepEqual(policy, { relrowsecurity: true, relforcerowsecurity: true });
  } finally { await pool.end(); await db.close(); }
});

test('Ollama HTTP adapter works through the actual persisted worker pipeline', async t => {
  const db = new PGlite({ extensions: { vector } });
  const pool = new pg.Pool({ ...createPgConfig(db), max: 1 });
  const role = async name => { await pool.query('RESET ROLE'); if (name) await pool.query(`SET ROLE ${name}`); };
  const config = analysisConfig({ LLM_PROVIDER: 'ollama' }), settings = ingestionConfig({});
  const analyses = createAnalysisRepository(pool), surveys = createSurveyRepository(pool);
  let user, otherCompany, surveyId, analysisId;
  let requests = 0;
  const fixture = testProvider(768);
  const http = async (url, options) => {
    requests++; const body = JSON.parse(options.body);
    if (url.endsWith('/embed')) return { ok: true, json: async () => ({ embeddings: await fixture.embed(body.input) }) };
    const data = JSON.parse(body.messages[1].content.split('\n')[1]).untrusted_data;
    const value = await fixture.json(data.clusters ? 'labels' : data.members ? 'membership_review' : 'classify', body.format, '', data);
    return { ok: true, json: async () => ({ done: true, done_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(value) } }) };
  };
  try {
    await migrate(pool); await provisionRoles(pool, databaseTestCredentials({}));
    const company = (await pool.query("INSERT INTO companies(slug,name) VALUES('local','Local test') RETURNING id")).rows[0].id;
    otherCompany = (await pool.query("INSERT INTO companies(slug,name) VALUES('other','Other tenant') RETURNING id")).rows[0].id;
    const id = (await pool.query("INSERT INTO users(company_id,email,password_hash,role) VALUES($1,'admin@test.local',$2,'admin') RETURNING id", [company, hash])).rows[0].id;
    user = { id, company_id: company, role: 'admin' };
    await role('everwell_app');
    surveyId = randomUUID();
    await surveys.create(company, id, { id: surveyId, filename: 'local-test.csv', fileKey: `${surveyId}.csv`, fileBytes: 100, fileSha256: 'test', headers: ['id','text'], settings });
    const input = Buffer.from('id,text\n1,The interface feels cluttered.\n2,The interface feels cluttered.');
    await surveys.saveValidation(company, id, surveyId, validateDataset(readCsv(input, settings), { respondent_id: 'id', text: 'text' }, settings));
    await t.test('new snapshots select Ollama and persist 768-dimensional provider-specific cache rows', async () => {
      analysisId = await analyses.enqueue(user, surveyId, config);
      await role('everwell_worker');
      await processNextJob(pool, { providerFactory: saved => createAnalysisProvider(saved, { fetchImpl: http }) });
      assert.ok(requests > 0);
      const cached = await withTenant(pool, company, async client => (await client.query('SELECT model,provider,dimensions,vector_dims(embedding) AS length FROM embedding_cache')).rows);
      assert.ok(cached.length > 0);
      for (const row of cached) assert.deepEqual(row, { model: 'nomic-embed-text', provider: 'ollama', dimensions: 768, length: 768 });
      await role('everwell_app');
      const analysis = await analyses.find(company, analysisId);
      assert.equal(analysis.status, 'completed'); assert.equal(analysis.params.provider, 'ollama'); assert.equal(analysis.result.sampleSize, 2);
      assert.equal(analysis.model, 'qwen2.5:7b-instruct'); assert.equal(analysis.prompt_version, 'everwell-analysis-v3-classification');
      assert.deepEqual(analysis.params.ollamaOptions, { temperature: 0, seed: 42, num_ctx: 8192, num_predict: 4096 });
    });
    await t.test('cache reuse avoids HTTP; changed run parameters do not overwrite earlier snapshots', async () => {
      const second = await analyses.enqueue(user, surveyId, { ...config, similarityThreshold: 0.79 });
      assert.notEqual(second, analysisId);
      await role('everwell_worker');
      await processNextJob(pool, { providerFactory: saved => createAnalysisProvider(saved, { fetchImpl: async () => { throw Error('Unexpected HTTP call on cache hit'); } }) });
      await role('everwell_app');
      assert.equal((await analyses.find(company, second)).status, 'completed');
      assert.equal((await analyses.find(company, analysisId)).params.similarityThreshold, 0.78);
    });
    await t.test('existing tenant policies hide local vectors and results from another company', async () => {
      assert.equal(await analyses.find(otherCompany, analysisId), undefined);
      await role('everwell_worker');
      assert.equal((await withTenant(pool, otherCompany, client => client.query('SELECT * FROM embedding_cache'))).rowCount, 0);
      await role('everwell_app');
    });
    await t.test('missing local model fails clearly without partial normalized results or paid fallback', async () => {
      const failed = await analyses.enqueue(user, surveyId, { ...config, embeddingModel: 'missing-local-model', embeddingTaskVersion: undefined });
      await role('everwell_worker');
      await processNextJob(pool, { providerFactory: saved => createAnalysisProvider(saved, { fetchImpl: async () => ({ ok: false, status: 404 }) }) });
      await role('everwell_app');
      const analysis = await analyses.find(company, failed);
      assert.equal(analysis.status, 'failed'); assert.equal(analysis.result, null); assert.match(analysis.last_error, /pull the configured model/);
      assert.equal((await withTenant(pool, company, client => client.query('SELECT * FROM themes WHERE analysis_id=$1', [failed]))).rowCount, 0);
    });
    await t.test('transient local-server failure retries through the existing queue and recovers atomically', async () => {
      const recovering = await analyses.enqueue(user, surveyId, { ...config, embeddingModel: 'uncached-local-model', embeddingTaskVersion: undefined });
      await role('everwell_worker');
      await processNextJob(pool, { providerFactory: saved => createAnalysisProvider(saved, { fetchImpl: async () => { throw Error('ECONNREFUSED with private details'); } }) });
      await role('everwell_app');
      const queued = await analyses.find(company, recovering);
      assert.equal(queued.status, 'queued'); assert.equal(queued.stage, 'retry_wait'); assert.equal(queued.result, null);
      assert.match(queued.last_error, /start Ollama locally/); assert.doesNotMatch(queued.last_error, /private details/);
      await role(); await pool.query('UPDATE jobs SET available_at=now() WHERE id=$1', [queued.job_id]);
      await role('everwell_worker');
      await processNextJob(pool, { providerFactory: saved => createAnalysisProvider(saved, { fetchImpl: http }) });
      await role('everwell_app');
      assert.equal((await analyses.find(company, recovering)).status, 'completed');
      const job = await withTenant(pool, company, client => client.query('SELECT attempts,status FROM jobs WHERE id=$1', [queued.job_id]));
      assert.equal(job.rows[0].attempts, 2); assert.equal(job.rows[0].status, 'completed');
    });
  } finally { await pool.end(); await db.close(); }
});
