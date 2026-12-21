import 'dotenv/config';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createAuthClient } from '@neon/auth';
import { createRealtime, rawSql } from '@neon/realtime/server';
import { createAnalysisProvider } from '../src/analysis/provider.js';
import { analysisConfig } from '../src/analysis/config.js';
import { withTenant } from '../src/db.js';

if (!process.argv.includes('--allow-write')) throw new Error('Explicit --allow-write is required: creates a tagged demo survey and queue job.');
const link = JSON.parse(await readFile('.neon', 'utf8'));
if (link.projectId !== 'wandering-sky-60616421' || process.env.NEON_BRANCH_ID !== 'br-wandering-art-bie630on') throw new Error('Unexpected Neon target; no verification writes allowed.');
const base = process.env.APP_ORIGIN || 'http://localhost:3000';
const results = { project: link.projectId, branch: process.env.NEON_BRANCH_ID, generatedAt: new Date().toISOString(), checks: [] };
const record = (id, status, details) => { const item = { id, status, details }; results.checks.push(item); console.log(JSON.stringify(item)); };
function browser() {
  const cookies = new Map();
  return async (path, init = {}) => {
    const response = await fetch(new URL(path, base), { ...init, redirect: 'manual', signal: AbortSignal.timeout(30000),
      headers: { ...init.headers, Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; ') } });
    for (const cookie of response.headers.getSetCookie()) { const first = cookie.split(';')[0], split = first.indexOf('='); cookies.set(first.slice(0, split), first.slice(split + 1)); }
    return response;
  };
}
const token = html => { const found = html.match(/name="_csrf" value="([a-f0-9]+)"/); if (!found) throw new Error('Form token missing'); return found[1]; };
async function signIn(role, company = 'everwell-demo', provider = 'local', password = process.env.SEED_PASSWORD) {
  return signInCredentials(`${role}@everwell.local`, company, provider, password);
}
async function signInCredentials(email, company, provider, password) {
  const request = browser();
  const csrf = token(await (await request('/login')).text());
  const response = await request('/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ _csrf: csrf, company, email, password, provider }) });
  return { request, response };
}
const pool = new pg.Pool({ connectionString: process.env.APP_DATABASE_URL, max: 1, connectionTimeoutMillis: 15000 });
try {
  const health = await fetch(new URL('/health', base));
  record('express.health', health.status === 200 ? 'passed' : 'failed', { http: health.status });
  const { rows: [identity] } = await pool.query('SELECT current_user,session_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user');
  record('postgres.runtime', identity.current_user === 'everwell_app' && !identity.rolsuper && !identity.rolbypassrls ? 'passed' : 'failed', identity);
  const { request, response } = await signIn('admin');
  if (response.status !== 302) throw new Error('Seeded local sign-in failed');
  record('auth.local-session', 'passed', { loginHttp: response.status, restoredHttp: (await request('/analyses')).status });
  const workspace = await request('/'); const csrf = token(await workspace.text());
  const services = await request('/integrations/neon');
  record('neon.integration-routes', services.status === 200 ? 'passed' : 'failed', { http: services.status });
  const serviceMetadata = await services.json();
  if (serviceMetadata.branchId !== process.env.NEON_BRANCH_ID) throw new Error('Running app and verifier target different branches; no fixture writes allowed');
  const remoteFunction = await request('/integrations/neon/function');
  record('functions.through-app', remoteFunction.status === 200 ? 'passed' : 'failed', { http: remoteFunction.status });
  const catalogResponse = await request('/integrations/neon/models');
  const catalog = catalogResponse.ok ? await catalogResponse.json() : null;
  record('gateway.catalog', catalogResponse.ok ? 'passed' : 'failed', { http: catalogResponse.status, modelCount: catalog?.models?.length, enabled: catalog?.enabled });
  const { request: viewer, response: viewerLogin } = await signIn('viewer');
  const viewerWrite = await viewer('/analyses', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: token(await (await viewer('/')).text()), survey_id: randomUUID() }) });
  record('authorization.viewer', viewerLogin.status === 302 && viewerWrite.status === 403 && (await viewer('/integrations/neon')).status === 403 ? 'passed' : 'failed', { writeHttp: viewerWrite.status });
  const form = new FormData(); const run = randomUUID();
  form.set('_csrf', csrf); form.set('reference_year', '2026');
  form.set('file', new Blob(['id,birth_year,text\n1,1999,The interface has too many cluttered menus.\n2,1985,Customer support takes days to respond.\n3,,The interface needs clearer navigation labels.\n'], { type: 'text/csv' }), `neon-smoke-${run}.csv`);
  const uploaded = await request('/surveys', { method: 'POST', body: form });
  if (uploaded.status !== 302) throw new Error('Private storage upload failed');
  const location = uploaded.headers.get('location'); const surveyId = location.split('/')[2]; results.surveyId = surveyId;
  const mapped = await request(`/surveys/${surveyId}/mapping`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: csrf, map_respondent_id: 'id', map_birth_year: 'birth_year', map_text: 'text' }) });
  const validation = await request(`/surveys/${surveyId}/validation`); const validationHtml = await validation.text();
  record('storage.upload-map-source-reverification', mapped.status === 302 && validation.status === 200 && /<strong>ready<\/strong>/.test(validationHtml) ? 'passed' : 'failed', { uploadHttp: uploaded.status, mapHttp: mapped.status, validationHttp: validation.status, surveyId });
  const { request: foreign } = await signIn('admin', 'second-demo');
  record('authorization.foreign-survey', (await foreign(`/surveys/${surveyId}/mapping`)).status === 404 ? 'passed' : 'failed', { ownPositiveControl: uploaded.status === 302 });
  const queued = await request('/jobs', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: csrf }) });
  const companyId = (await pool.query("SELECT id FROM companies WHERE slug='everwell-demo'")).rows[0].id;
  const jobId = await withTenant(pool, companyId, async db => (await db.query("SELECT id FROM jobs WHERE company_id=$1 AND type='foundation_check' ORDER BY created_at DESC LIMIT 1", [companyId])).rows[0]?.id);
  let completed = false;
  for (let attempt = 0; attempt < 15; attempt++) {
    const job = await withTenant(pool, companyId, async db => (await db.query('SELECT status FROM jobs WHERE company_id=$1 AND id=$2', [companyId, jobId])).rows[0]);
    if (job?.status === 'completed') { completed = true; break; }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  record('worker.native-queue', queued.status === 302 && completed ? 'passed' : 'failed', { queuedHttp: queued.status, completed, jobId });
  const invalidNeon = await signIn('admin', 'everwell-demo', 'neon', 'intentionally-wrong-qa-password');
  record('auth.neon-invalid-credentials', invalidNeon.response.status === 401 ? 'passed' : 'failed', { http: invalidNeon.response.status });
  try {
    const client = createAuthClient(process.env.NEON_AUTH_BASE_URL);
    const session = await client.getSession();
    record('auth.neon-service', !session.error && !session.data?.user ? 'passed' : 'failed', { anonymousSession: !session.data?.user });
  } catch { record('auth.neon-service', 'failed', 'Auth service request failed; sensitive output omitted.'); }
  if (process.env.NEON_TEST_EMAIL && process.env.NEON_TEST_PASSWORD && process.env.NEON_TEST_COMPANY) {
    const positive = await signInCredentials(process.env.NEON_TEST_EMAIL, process.env.NEON_TEST_COMPANY, 'neon', process.env.NEON_TEST_PASSWORD);
    const restored = await positive.request('/analyses');
    const passed = positive.response.status === 302 && positive.response.headers.get('location') === '/' && restored.status === 200;
    record('auth.neon-positive-company-login', passed ? 'passed' : 'failed', { loginHttp: positive.response.status, restoredHttp: restored.status });
    if (passed) await positive.request('/logout', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: token(await (await positive.request('/')).text()) }) });
  } else record('auth.neon-positive-company-login', 'blocked', 'Requires private NEON_TEST_EMAIL/NEON_TEST_PASSWORD/NEON_TEST_COMPANY for a verified Neon account with an existing Everwell membership; seed users are not auto-migrated.');
  if (catalog?.enabled === 0) {
    let http = null;
    try {
      await createAnalysisProvider(analysisConfig(process.env), { fetchImpl: async (...args) => { const response = await fetch(...args); http = response.status; return response; } }).embed(['Neon integration verification.']);
      record('gateway.inference', 'passed', 'One embedding request succeeded.');
    } catch (error) { record('gateway.inference', 'blocked', { reason: 'No enabled models/credits', http, retryable: error.retryable }); }
  } else record('gateway.inference', 'not attempted', 'Review catalog/model selection before paid inference.');
  let realtime;
  try {
    realtime = createRealtime({ url: process.env.NEON_REALTIME_URL, secret: process.env.NEON_REALTIME_SECRET, db: new URL(process.env.DATABASE_URL_UNPOOLED).pathname.slice(1) });
    // Connectivity proof only. Never send private tenant-table queries merely
    // to probe a service whose documented RLS restriction already blocks use.
    const subscription = await realtime.subscribe(rawSql('SELECT 1 AS readiness'));
    const result = await new Promise(resolve => {
      const timer = setTimeout(() => resolve('timeout'), 12000);
      subscription.onStateChange(state => { if (state.status === 'error') { clearTimeout(timer); resolve('error'); } });
      subscription.onChange(() => { clearTimeout(timer); resolve('data'); });
    });
    record('realtime.constant-query', result === 'data' ? 'passed' : 'blocked', { result, privateTablesRead: false });
  } catch { record('realtime.constant-query', 'blocked', 'Constant-only SDK/provider connectivity check did not succeed; no private tables read.'); }
  finally { realtime?.close(); }
  record('realtime.tenant-tables', 'blocked', 'The provider documents that RLS-protected table subscriptions are unsupported. RLS preserved; authenticated polling retained. No private diagnostic subscription attempted.');
  const logout = await request('/logout', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: csrf }) });
  record('auth.logout', logout.status === 302 && (await request('/analyses')).status === 302 ? 'passed' : 'failed', { http: logout.status });
} catch (error) {
  record('verification.run', 'failed', 'A required live check failed; provider bodies and credentials omitted.');
  process.exitCode = 1;
} finally {
  await pool.end();
  await mkdir('tmp', { recursive: true });
  await writeFile('tmp/neon-integration-results.json', JSON.stringify(results, null, 2));
  if (results.checks.some(check => check.status === 'failed')) process.exitCode = 1;
  else if (results.checks.some(check => check.status === 'blocked')) process.exitCode = 2;
}
