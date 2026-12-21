import 'dotenv/config';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import { createAnalysisProvider } from '../src/analysis/provider.js';
import { processNextJob } from '../src/worker/queue.js';
import { withTenant, assertRuntimeRole } from '../src/db.js';
import { analysisError } from '../src/analysis/util.js';
import { execFile } from 'node:child_process';
import { parse } from 'csv-parse/sync';
import { existingQaEnvironment } from './lib/existing-qa.js';

if (process.argv.includes('--reuse-existing-test-credentials')) throw new Error('Test-source credential reuse was removed; supply private QA credentials explicitly.');

// Opt-in integration runner. Never provisions roles, migrates, or cleans data.
if (!process.argv.includes('--allow-write')) throw Error('Requires --allow-write for synthetic QA records');
const env = await existingQaEnvironment(process.env);
if (process.argv.includes('--exact-reuse')) env.CLASSIFICATION_EXACT_REUSE = 'true';
assert.equal(env.LLM_PROVIDER, 'ollama');
assert.equal(env.OLLAMA_BASE_URL, 'http://localhost:11434');
assert.equal(env.OLLAMA_QA_BRANCH_ID, 'br-quiet-lab-bifm2056');
const qa = new URL(env.TEST_DATABASE_URL);
assert.notEqual(qa.hostname, new URL(env.DATABASE_URL_UNPOOLED).hostname);
// Explicit QA-only restricted credentials; never borrow production role secrets.
function roleUrl(role, password) {
  assert.ok(password);
  const url = new URL(qa); url.username = role; url.password = password;
  return url.href;
}
const appPool = new pg.Pool({ connectionString: roleUrl('everwell_app', env.OLLAMA_QA_APP_PASSWORD), max: 2 });
const workerPool = new pg.Pool({ connectionString: roleUrl('everwell_worker', env.OLLAMA_QA_WORKER_PASSWORD), max: 2 });
const report = { target: { project: 'wandering-sky-60616421', branch: env.OLLAMA_QA_BRANCH_ID, database: qa.pathname.slice(1) }, calls: [], status: 'running' };
const store = new (connectPgSimple(session))({ pool: appPool, tableName: 'sessions', createTableIfMissing: false, pruneSessionInterval: false });
const token = response => response.text.match(/name="_csrf" value="([a-f0-9]+)"/)[1];
const run = randomUUID();
const benchmark = process.argv.includes('--benchmark');
const mixed = process.argv.includes('--mixed');
const positive = process.argv.includes('--positive');
assert.ok([benchmark, mixed, positive].filter(Boolean).length <= 1);
const outputFile = process.argv.find(a => a.startsWith('--output='))?.slice(9) || `tmp/ollama-${benchmark ? '1000' : mixed ? 'mixed' : positive ? 'positive' : 'small'}-${Date.now()}-results.json`;
assert.match(outputFile, /^tmp\/[a-zA-Z0-9._-]+\.json$/);
const startedAt = Date.now();
const maxSeconds = Number(process.argv.find(a => a.startsWith('--max-seconds='))?.split('=')[1] || (benchmark || mixed || positive ? 300 : 1800));
assert.ok(Number.isSafeInteger(maxSeconds) && maxSeconds >= 1 && maxSeconds <= 14400);
report.workload = benchmark ? '1000-row-benchmark' : mixed ? 'mixed-sentiment' : positive ? 'positive-recommendation' : 'small';
report.maxSeconds = Number.isFinite(maxSeconds) ? maxSeconds : null;
report.metrics = { nodePeakRssBytes: process.memoryUsage().rss, sampledOllamaPeakWorkingSetBytes: null, memorySamplingFailures: 0 };
report.metrics.database = { queries: 0, milliseconds: 0, transactions: 0, byKind: {} };
report.stages = [];
let stage = null;
// Retain original transaction/fencing behavior; measure without logging SQL,
// parameters, source text or credentials.
const originalConnect = workerPool.connect.bind(workerPool);
const measuredWorkerPool = { query: (...args) => workerPool.query(...args), connect: async () => {
  const client = await originalConnect();
  const originalQuery = client.query.bind(client), originalRelease = client.release.bind(client);
  client.query = async (...args) => {
    const sql = String(args[0]?.text || args[0]);
    const kind = sql === 'BEGIN' ? 'transaction' : /embedding_cache/.test(sql) ? 'embedding-cache' : /llm_cache/.test(sql) ? 'llm-cache' : 'other';
    const begin = Date.now();
    try { return await originalQuery(...args); }
    finally {
      const ms = Date.now() - begin, stats = report.metrics.database;
      stats.queries++; stats.milliseconds += ms; if (kind === 'transaction') stats.transactions++;
      const item = stats.byKind[kind] ||= { queries: 0, milliseconds: 0 }; item.queries++; item.milliseconds += ms;
      if (sql.includes("status='running',stage=$3")) {
        const next = args[1][2];
        if (next !== stage) { if (report.stages.length) report.stages.at(-1).milliseconds = Date.now() - report.stages.at(-1).startedAt; stage = next; report.stages.push({ stage, startedAt: Date.now() }); console.log(JSON.stringify({ stage, elapsedSeconds: (Date.now() - startedAt) / 1000 })); }
      }
    }
  };
  client.release = (...args) => { client.query = originalQuery; client.release = originalRelease; return originalRelease(...args); };
  return client;
} };
let sampling = false;
const monitor = setInterval(() => {
  report.metrics.nodePeakRssBytes = Math.max(report.metrics.nodePeakRssBytes, process.memoryUsage().rss);
  if (!sampling) {
    sampling = true;
    execFile('powershell.exe', ['-NoProfile', '-Command', "$qaProcesses = Get-Process -Name 'ollama*','llama*' -ErrorAction SilentlyContinue; [pscustomobject]@{ WorkingSetBytes = ($qaProcesses | Measure-Object WorkingSet64 -Sum).Sum; CpuSeconds = ($qaProcesses | Measure-Object CPU -Sum).Sum } | ConvertTo-Json -Compress"], { windowsHide: true, timeout: 5000 }, (error, stdout) => {
      sampling = false;
      let sample; try { sample = JSON.parse(stdout); } catch {}
      const bytes = sample?.WorkingSetBytes;
      if (error || !Number.isFinite(bytes)) report.metrics.memorySamplingFailures++;
      else { report.metrics.sampledOllamaPeakWorkingSetBytes = Math.max(report.metrics.sampledOllamaPeakWorkingSetBytes || 0, bytes); report.metrics.ollamaCpuStartSeconds ??= sample.CpuSeconds; report.metrics.ollamaCpuEndSeconds = sample.CpuSeconds; }
    });
  }
}, 2000);
const budget = () => { if (Date.now() - startedAt >= maxSeconds * 1000) throw analysisError('Synthetic benchmark time budget exhausted; no partial results published', { status: 409 }); };
await mkdir('tmp/ollama-uploads', { recursive: true });
let outputOwned = false;
try {
  await writeFile(outputFile, JSON.stringify(report, null, 2), { flag: 'wx' });
  outputOwned = true;
  const identity = JSON.parse(await readFile('tmp/mvp-qa-preflight.json', 'utf8'));
  assert.equal(identity.target.branch, env.OLLAMA_QA_BRANCH_ID);
  assert.equal(identity.verifiedAgainstCurrentCompute, true);
  assert.equal(identity.endpointSha256, createHash('sha256').update(qa.hostname.replace('-pooler', '')).digest('hex'));
  report.targetVerification = identity;
  const inspector = new pg.Client({ connectionString: qa.href });
  try {
    await inspector.connect();
    const pending = await inspector.query("SELECT count(*)::int AS count FROM jobs WHERE status='pending' OR (status='running' AND locked_at < now()-interval '5 minutes')");
    assert.equal(pending.rows[0].count, 0, 'QA has unrelated claimable work; stop without claiming it');
  } finally { await inspector.end(); }
  await assertRuntimeRole(appPool); await assertRuntimeRole(workerPool);
  const config = readConfig({ ...env, DATABASE_URL: qa.href, DATABASE_URL_UNPOOLED: qa.href,
    APP_DATABASE_URL: roleUrl('everwell_app', env.OLLAMA_QA_APP_PASSWORD), WORKER_DATABASE_URL: roleUrl('everwell_worker', env.OLLAMA_QA_WORKER_PASSWORD),
    NEON_BRANCH_ID: env.OLLAMA_QA_BRANCH_ID, NODE_ENV: 'development', COOKIE_SECURE: 'false', UPLOAD_STORAGE: 'local',
    NEON_AUTH_BASE_URL: '', NEON_AI_GATEWAY_BASE_URL: '', NEON_AI_GATEWAY_TOKEN: '', UPLOAD_DIR: 'tmp/ollama-uploads' });
  assert.equal(config.analysis.provider, 'ollama'); assert.equal(config.analysis.dimensions, 768);
  report.configuration = config.analysis;
  const app = createApp({ config, pool: appPool, sessionStore: store });
  async function login(company) {
    const agent = request.agent(app); const page = await agent.get('/login');
    await agent.post('/login').type('form').send({ _csrf: token(page), company, email: 'admin@everwell.local', password: env.SEED_PASSWORD, provider: 'local' }).expect(302);
    return agent;
  }
  let agent = await login('everwell-demo'); let csrf = token(await agent.get('/'));
  // Unique synthetic wording makes accidental reuse visible; no real survey data.
  const rows = positive ? Array(12).fill('The interface is cluttered and hard to use.') : mixed ? Array(2).fill(`The navigation menu is confusing and cluttered, but customer support is helpful and friendly in synthetic trial ${run}.`) : [
    `The navigation menu is confusing and cluttered in synthetic trial ${run}.`,
    `The navigation menu is confusing and cluttered in synthetic trial ${run}.`,
    `Customer support is helpful and friendly in synthetic trial ${run}.`,
    `Customer support is helpful and friendly in synthetic trial ${run}.`,
  ];
  const csv = benchmark ? await readFile('examples/benchmarks/ollama-1000/survey.csv', 'utf8') : 'id,birth_year,text\n' + rows.map((text, i) => `${i + 1},${i % 2 ? 1985 : 1999},"${text.replaceAll('"', '""')}"`).join('\n');
  report.sourceSha256 = createHash('sha256').update(csv).digest('hex');
  const sourceRows = parse(csv, { columns: true });
  if (benchmark) {
    const manifest = JSON.parse(await readFile('examples/benchmarks/ollama-1000/manifest.json', 'utf8'));
    assert.equal(report.sourceSha256, manifest.files['survey.csv']); assert.equal(sourceRows.length, 1000);
    assert.equal(new Set(sourceRows.map(r => r.respondent_id)).size, 1000);
  }
  const uploaded = await agent.post('/surveys').field('_csrf', csrf).field('reference_year', '2026').attach('file', Buffer.from(csv), `ollama-${benchmark ? '1000' : 'small'}-${run}.csv`).expect(302);
  const surveyId = uploaded.headers.location.split('/')[2]; report.surveyId = surveyId;
  await agent.post(`/surveys/${surveyId}/mapping`).type('form').send({ _csrf: csrf, map_respondent_id: benchmark ? 'respondent_id' : 'id', map_birth_year: 'birth_year', map_text: 'text', ...(benchmark ? { map_region: 'region' } : {}) }).expect(302);
  await agent.get(`/surveys/${surveyId}/validation`).expect(200);
  const queued = await agent.post('/analyses').type('form').send({ _csrf: csrf, survey_id: surveyId }).expect(302);
  const analysisId = queued.headers.location.split('/')[2]; report.analysisId = analysisId;
  const companyId = (await appPool.query("SELECT id FROM companies WHERE slug='everwell-demo'")).rows[0].id;
  const analysis = await withTenant(appPool, companyId, async db => (await db.query('SELECT job_id,params FROM analyses WHERE company_id=$1 AND id=$2', [companyId, analysisId])).rows[0]);
  assert.equal(analysis.params.provider, 'ollama'); report.jobId = analysis.job_id;
  const foreign = await login('second-demo'); await foreign.get(`/analyses/${analysisId}`).expect(404);
  for (let attempt = 0; attempt < 3; attempt++) {
    await processNextJob(measuredWorkerPool, { providerFactory: params => {
      const provider = createAnalysisProvider(params, { fetchImpl: async (url, options) => {
      assert.ok(url.startsWith('http://localhost:11434/api/'), 'Paid/external AI request prohibited');
      if (!options.body) return fetch(url, options);
      const body = JSON.parse(options.body), started = Date.now();
      let response;
      try { response = await fetch(url, { ...options, signal: Number.isFinite(maxSeconds) ? AbortSignal.any([options.signal, AbortSignal.timeout(Math.max(1, maxSeconds * 1000 - (Date.now() - startedAt)))]) : options.signal }); }
      catch {
        const entry = { path: new URL(url).pathname, model: body.model, milliseconds: Date.now() - started, failed: true, timedOut: options.signal.aborted };
        report.calls.push(entry); console.log(JSON.stringify({ modelCall: entry }));
        throw new Error('Local model request failed');
      }
      const result = await response.clone().json();
      const entry = { path: new URL(url).pathname, model: body.model, http: response.status, milliseconds: Date.now() - started,
        responseModel: result.model, done: result.done, doneReason: result.done_reason,
        embeddingDimensions: result.embeddings?.map(v => v.length), evalCount: result.eval_count,
        totalDurationNs: result.total_duration, loadDurationNs: result.load_duration, promptEvalDurationNs: result.prompt_eval_duration, evalDurationNs: result.eval_duration,
        responseSha256: createHash('sha256').update(JSON.stringify(result)).digest('hex') };
      report.calls.push(entry); await writeFile(outputFile, JSON.stringify(report, null, 2)); console.log(JSON.stringify({ modelCall: entry })); return response;
      } });
      const bounded = async fn => { budget(); try { return await fn(); } catch (error) { budget(); throw error; } };
      return { provenance: () => provider.provenance(), embed: texts => bounded(() => provider.embed(texts)), json: (...args) => bounded(() => provider.json(...args)) };
    } });
    // A real CPU benchmark may exceed the normal thirty-minute idle session.
    // Reauthenticate through normal login; never extend/disable app expiry.
    agent = await login('everwell-demo'); csrf = token(await agent.get('/'));
    const status = await agent.get(`/analyses/${analysisId}/status`).expect(200);
    report.finalStatus = status.body;
    if (status.body.status === 'completed' || status.body.status === 'failed') break;
    budget();
    await new Promise(resolve => setTimeout(resolve, 45000));
  }
  assert.equal(report.finalStatus.status, 'completed', JSON.stringify(report.finalStatus));
  const exported = await agent.get(`/analyses/${analysisId}/export?format=json`).expect(200);
  report.export = exported.body;
  if (mixed) assert.ok(exported.body.verbatims.every(row => row.mixed === true), 'Mixed positive and negative source aspects must retain the mixed flag');
  assert.equal(exported.body.sampleSize, benchmark ? 1000 : rows.length);
  assert.ok(exported.body.themes.length > 0, 'Synthetic supported topics must have verified themes');
  assert.equal(exported.body.sentiment.positive + exported.body.sentiment.negative + exported.body.sentiment.neutral, benchmark ? 1000 : rows.length);
  assert.equal(exported.body.verification.status, 'verified_before_export');
  assert.equal(exported.body.verbatims.length, benchmark ? 1000 : rows.length);
  assert.equal(new Set(exported.body.verbatims.map(r => r.id)).size, benchmark ? 1000 : rows.length);
  const tally = texts => [...texts.reduce((map, text) => map.set(text, (map.get(text) || 0) + 1), new Map())].sort((a, b) => a[0].localeCompare(b[0]));
  assert.deepEqual(tally(exported.body.verbatims.map(r => r.originalFields.find(f => f.field === 'text').text)), tally(sourceRows.map(r => r.text)));
  report.respondentAccounting = { expected: sourceRows.length, exported: exported.body.verbatims.length, uniqueSourceIds: exported.body.verbatims.length, sourceTextMultisetMatched: true };
  const csvExport = await agent.get(`/analyses/${analysisId}/export?format=csv`).expect(200);
  assert.equal(parse(csvExport.text, { columns: true }).filter(r => r.record_type === 'verbatim').length, sourceRows.length);
  report.csvExport = { verified: true, bytes: Buffer.byteLength(csvExport.text), sha256: createHash('sha256').update(csvExport.text).digest('hex') };
  assert.equal(exported.body.provenance?.version, 'analysis-provenance-v1');
  if (positive) {
    const rec = await agent.post(`/analyses/${analysisId}/recommendations`).type('form').send({ _csrf: csrf }).expect(302);
    report.recommendationId = rec.headers.location.split('/')[2];
    await processNextJob(measuredWorkerPool);
    await agent.get(rec.headers.location).expect(200);
    const result = (await agent.get(`/analyses/${analysisId}/export?format=json`).expect(200)).body;
    assert.equal(result.recommendationRun.status, 'completed');
    const recommendations = result.recommendationRun.recommendations;
    assert.ok(recommendations.length > 0, 'No positive recommendation generated with unchanged thresholds');
    for (const recommendation of recommendations) {
      assert.ok(recommendation.responseIds.length >= 3);
      assert.ok(recommendation.quotes.length >= 2);
      assert.ok(recommendation.evidence.every(e => result.verbatims.some(v => v.id === e.responseId && v.originalFields.some(f => f.text.includes(e.quote)))));
    }
    await foreign.get(rec.headers.location).expect(404);
    report.positiveRecommendations = result.recommendationRun;
    const low = JSON.parse(await readFile('tmp/ollama-small-results.json', 'utf8'));
    const lowResult = (await agent.get(`/analyses/${low.analysisId}/export?format=json`).expect(200)).body;
    assert.equal(lowResult.sampleSize, 4); assert.equal(lowResult.lowSample, true);
    assert.equal(lowResult.recommendationRun.status, 'completed');
    assert.equal(lowResult.recommendationRun.recommendations.length, 0);
    report.lowSampleControl = { analysisId: low.analysisId, sampleSize: 4, recommendations: 0, status: 'passed' };
  }
  const vectors = await withTenant(workerPool, companyId, async db => (await db.query('SELECT DISTINCT dimensions,vector_dims(embedding) AS actual FROM embedding_cache WHERE company_id=$1 AND provider=$2 AND model=$3', [companyId, 'ollama', config.analysis.embeddingModel])).rows);
  assert.ok(vectors.length > 0); assert.ok(vectors.every(v => v.dimensions === 768 && v.actual === 768));
  report.persistedVectorDimensions = vectors;
  report.embeddingCacheState = report.calls.some(c => c.path === '/api/embed' && c.http === 200) ? 'model-called; see diagnostic cache hits' : 'all embeddings cached; dimensions verified';
  assert.ok(report.calls.some(c => c.path === '/api/chat' && c.doneReason === 'stop'));
  report.status = 'passed';
  console.log(JSON.stringify({ status: report.status, analysisId, modelCalls: report.calls.length }));
} catch (error) {
  report.status = 'failed'; report.failure = error.code || (error.name === 'AssertionError' ? error.message : 'Integration failure; private details omitted');
  console.log(JSON.stringify({ status: report.status, failure: report.failure })); process.exitCode = 1;
} finally {
  clearInterval(monitor);
  report.elapsedSeconds = (Date.now() - startedAt) / 1000;
  if (report.stages.length) report.stages.at(-1).milliseconds = Date.now() - report.stages.at(-1).startedAt;
  report.metrics.respondentsPerSecond = report.status === 'passed' ? (benchmark ? 1000 : report.export.sampleSize) / report.elapsedSeconds : null;
  report.metrics.sampledOllamaCpuSeconds = Number.isFinite(report.metrics.ollamaCpuEndSeconds) ? report.metrics.ollamaCpuEndSeconds - report.metrics.ollamaCpuStartSeconds : null;
  report.metrics.modelCalls = report.calls.length;
  report.metrics.failures = report.calls.filter(c => c.failed || c.http >= 400).length;
  const embeds = report.calls.filter(c => c.path === '/api/embed' && c.http === 200);
  report.metrics.embeddingVectors = embeds.reduce((n, c) => n + c.embeddingDimensions.length, 0);
  report.metrics.embeddingSeconds = embeds.reduce((n, c) => n + c.milliseconds / 1000, 0);
  report.metrics.embeddingVectorsPerSecond = report.metrics.embeddingSeconds ? report.metrics.embeddingVectors / report.metrics.embeddingSeconds : null;
  if (outputOwned) await writeFile(outputFile, JSON.stringify(report, null, 2));
  await store.close(); await appPool.end(); await workerPool.end();
}
