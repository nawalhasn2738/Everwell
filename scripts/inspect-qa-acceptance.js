import 'dotenv/config';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import pg from 'pg';
import { withTenant, assertRuntimeRole } from '../src/db.js';
import { createAnalysisRepository } from '../src/repositories/analyses.js';
import { existingQaEnvironment } from './lib/existing-qa.js';

if (process.argv.includes('--reuse-existing-test-credentials')) throw new Error('Test-source credential reuse was removed; supply private QA credentials explicitly.');
import { hash } from '../src/analysis/util.js';
import { parse } from 'csv-parse/sync';

const file = process.argv.find(a => a.startsWith('--report='))?.slice(9);
assert.match(file || '', /^tmp\/[a-zA-Z0-9._-]+\.json$/);
const report = JSON.parse(await readFile(file, 'utf8'));
assert.equal(report.target.branch, 'br-quiet-lab-bifm2056');
const env = await existingQaEnvironment(process.env);
const qa = new URL(env.TEST_DATABASE_URL), identity = JSON.parse(await readFile('tmp/mvp-qa-preflight.json', 'utf8'));
assert.equal(identity.endpointSha256, createHash('sha256').update(qa.hostname.replace('-pooler', '')).digest('hex'));
assert.notEqual(qa.hostname.replace('-pooler', ''), new URL(env.DATABASE_URL_UNPOOLED).hostname.replace('-pooler', ''));
qa.username = 'everwell_app'; qa.password = env.OLLAMA_QA_APP_PASSWORD;
const pool = new pg.Pool({ connectionString: qa.href, max: 1, connectionTimeoutMillis: 10000 });
try {
  await assertRuntimeRole(pool);
  const company = (await pool.query("SELECT id FROM companies WHERE slug='everwell-demo'")).rows[0].id;
  // Repository loading independently verifies completed normalized evidence.
  const analysis = await createAnalysisRepository(pool).find(company, report.analysisId);
  assert.ok(analysis);
  const low = JSON.parse(await readFile('tmp/ollama-small-results.json', 'utf8'));
  const historical = await createAnalysisRepository(pool).find(company, low.analysisId);
  assert.equal(hash(historical.params), hash(low.configuration));
  const counts = await withTenant(pool, company, async db => (await db.query(`SELECT
    (SELECT count(*)::int FROM responses WHERE company_id=$1 AND survey_id=$2) AS source_respondents,
    (SELECT count(*)::int FROM analysis_responses WHERE company_id=$1 AND analysis_id=$3) AS classified_respondents,
    (SELECT count(*)::int FROM theme_responses WHERE company_id=$1 AND analysis_id=$3) AS theme_memberships,
    (SELECT count(*)::int FROM themes WHERE company_id=$1 AND analysis_id=$3) AS themes`, [company, analysis.survey_id, analysis.id])).rows[0]);
  let sourceIdentity = null;
  if (report.workload === '1000-row-benchmark' && analysis.status === 'completed') {
    const bytes = await readFile('examples/benchmarks/ollama-1000/survey.csv');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), report.sourceSha256);
    const expected = parse(bytes, { columns: true });
    const actual = await withTenant(pool, company, async db => (await db.query('SELECT respondent_id,raw_values FROM responses WHERE company_id=$1 AND survey_id=$2', [company, analysis.survey_id])).rows);
    const sort = rows => rows.sort((a, b) => a[0].localeCompare(b[0]));
    assert.deepEqual(sort(actual.map(r => [r.respondent_id, r.raw_values.text])), sort(expected.map(r => [r.respondent_id, r.text])));
    sourceIdentity = { originalRespondentIdsAndRawTextMatched: true, respondents: expected.length, sourceSha256: report.sourceSha256 };
  }
  const evidence = { target: report.target, analysisId: analysis.id, status: analysis.status, stage: analysis.stage, progress: analysis.progress,
    counts, sourceIdentity, diagnostics: analysis.result?.diagnostics || null, provenance: analysis.result?.provenance || null,
    configurationSha256: hash(analysis.params), historicalSmallSnapshotUnchanged: true };
  await writeFile(file.replace(/\.json$/, '-postcheck.json'), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence));
} catch (error) { console.error(JSON.stringify({ status: 'blocked', code: error.code, reason: 'Restricted QA postcheck failed; inspect source/identity before retrying' })); process.exitCode = 1; }
finally { await pool.end(); }
