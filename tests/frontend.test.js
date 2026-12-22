import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'csv-parse/sync';
import { filterVerbatims, csvCell, exportBundle, exportCsv } from '../src/services/results.js';
import { createQuestionnaireService, contextDraft } from '../src/services/questionnaire.js';
import { loadPlaybook } from '../src/recommendations/playbook.js';
import ejs from 'ejs';

const bundle = () => ({
  analysis: { id: 'analysis', survey_id: 'survey', status: 'completed', created_at: new Date('2026-01-01'), model: 'gpt-5.4-mini', embedding_model: 'text-embedding-3-small', prompt_version: 'v1', questionnaire_version: 1,
    params: { algorithm: 'test', dimensions: 1536, OPENAI_API_KEY: 'PRIVATE_CANARY', databaseUrl: 'PRIVATE_DATABASE' } },
  survey: { filename: 'survey.csv' }, settings: { generationBands: [{ name: 'Gen Z' }, { name: 'Boomers' }], lowSampleThreshold: 10 },
  result: { sampleSize: 3, lowSampleThreshold: 10, lowSample: true, sentiment: { positive: 1, negative: 1, neutral: 1, mixed: 1 }, relevantResponses: 2, unassignedResponses: 1,
    method: 'Verified method', limitations: ['Small sample'], themes: [{ id: 't1', label: 'Pricing', description: 'Price feedback', count: 2, share: 2/3, sentiment: {}, quotes: [], members: [{ responseId: 'r1' }, { responseId: 'r2' }], segments: [] }] },
  verbatims: [
    { id: 'r1', generation: 'Gen Z', region: 'North', sentiment: 'neutral', mixed: true, relevant: true, originalFields: [{ field: 'text', text: '=1+1', origin: 'original_csv_cell' }], themes: [{ id: 't1', sentiment: 'negative', mixed: false }] },
    { id: 'r2', generation: 'Boomers', region: 'South', sentiment: 'positive', mixed: false, relevant: true, originalFields: [{ field: 'text', text: 'Clear value', origin: 'original_csv_cell' }], themes: [{ id: 't1', sentiment: 'positive', mixed: false }] },
    { id: 'r3', generation: 'Unknown', region: 'Unknown', sentiment: 'neutral', mixed: false, relevant: false, originalFields: [{ field: 'text', text: 'ok', origin: 'original_csv_cell' }], themes: [] },
  ], recommendation: null,
});

test('gap presentation separates supported comparisons from coverage uncertainty and links original evidence', async () => {
  const base = { ruleId: 'ui_clutter', scope: 'overall', description: 'Comparison', sampleSize: 20, count: 4, share: 0.2, lowSample: false, targetComplaintShare: null, questionnaireVersion: 1,
    contextRefs: [{ pointer: '/goals', value: '<script>untrusted context</script>' }], evidence: [{ responseId: 'source', quote: 'Original source quote' }] };
  const html = await ejs.renderFile('src/views/partials/recommendation-results.ejs', { run: { status: 'completed', analysis_id: 'analysis', result: { sampleSize: 20, recommendations: [], evaluations: [], limitations: [], gaps: [
    { ...base, id: 'supported', kind: 'weak', certainty: 'supported_finding' },
    { ...base, id: 'coverage', kind: 'unassessed', certainty: 'hypothesis', count: 0, share: 0, evidence: [] },
  ] } } });
  const boundary = html.indexOf('<h3>Coverage and uncertainty</h3>');
  assert.ok(boundary > html.indexOf('id="supported"'));
  assert.ok(html.indexOf('id="coverage"') > boundary);
  assert.match(html, /verbatims\?response=source/); assert.match(html, /#company-context/);
  assert.doesNotMatch(html, /<script>untrusted/); assert.match(html, /&lt;script&gt;/);
});

test('verbatim filters combine theme, generation and theme-specific sentiment', () => {
  const data = bundle();
  assert.deepEqual(filterVerbatims(data, { theme: 't1', segment: 'Gen Z', sentiment: 'negative' }).rows.map(r => r.id), ['r1']);
  assert.equal(filterVerbatims(data, { sentiment: 'negative' }).matched, 0);
  assert.deepEqual(filterVerbatims(data, { sentiment: 'mixed' }).rows.map(r => r.id), ['r1']);
  assert.deepEqual(filterVerbatims(data, { theme: '__unassigned__' }).rows.map(r => r.id), ['r3']);
  assert.equal(filterVerbatims(data, { segment: 'Boomers' }).lowSample, true);
  assert.deepEqual(filterVerbatims(data, { response: 'r2' }).rows.map(r => r.id), ['r2']);
});

for (const [name, query] of [['foreign theme', { theme: 'foreign' }], ['unknown segment', { segment: 'Other' }], ['invalid sentiment', { sentiment: 'hacked' }], ['duplicate filter', { theme: ['t1','t1'] }], ['negative page', { page: '-1' }], ['noninteger page', { page: '1.5' }], ['foreign response', { response: 'foreign' }]]) {
  test(`verbatim filter rejects ${name}`, () => assert.throws(() => filterVerbatims(bundle(), query)));
}

test('pagination preserves the full filtered count and exposes no out-of-page rows', () => {
  const data = bundle(); data.verbatims = Array.from({ length: 120 }, (_, i) => ({ ...data.verbatims[0], id: `r${i}` }));
  const page = filterVerbatims(data, { page: '2' });
  assert.equal(page.rows.length, 50); assert.equal(page.rows[0].id, 'r50'); assert.equal(page.matched, 120); assert.equal(page.pages, 3);
  assert.equal(filterVerbatims(data, { page: '99' }).rows.length, 0);
});

test('export uses an allowlist and includes method, sample sizes, limitations and original fields', () => {
  const data = exportBundle(bundle()), text = JSON.stringify(data);
  assert.doesNotMatch(text, /PRIVATE_CANARY|PRIVATE_DATABASE|OPENAI_API_KEY|databaseUrl/);
  assert.equal(data.sampleSize, 3); assert.equal(data.lowSample, true); assert.equal(data.verbatims[0].originalFields[0].text, '=1+1');
  assert.equal(data.recommendationRun, null); assert.ok(data.limitations.length > 1); assert.equal(data.verification.status, 'verified_before_export');
});

test('provenance survives JSON and CSV exports while historical runs remain explicitly uncaptured', () => {
  const historical = exportBundle(bundle()); assert.equal(historical.provenance.status, 'not-captured');
  const source = bundle(); source.result.provenance = { version: 'analysis-provenance-v1', configurationSha256: 'a'.repeat(64), evaluation: { status: 'not-certified' } };
  source.analysis.params.classificationReuseVersion = 'exact-source-candidates-v1';
  source.analysis.params.embeddingTaskVersion = 'nomic-clustering-v1';
  source.analysis.params.sourcePolicyVersion = 'explicit-instruction-only-v1';
  const exported = exportBundle(source);
  assert.deepEqual(exported.provenance, source.result.provenance);
  assert.equal(exported.analysis.parameters.classificationReuseVersion, 'exact-source-candidates-v1');
  assert.equal(exported.analysis.parameters.embeddingTaskVersion, 'nomic-clustering-v1');
  assert.equal(exported.analysis.parameters.sourcePolicyVersion, 'explicit-instruction-only-v1');
  assert.equal(historical.analysis.parameters.embeddingTaskVersion, undefined);
  const rows = parse(exportCsv(exported), { columns: true });
  assert.deepEqual(JSON.parse(rows.find(r => r.record_type === 'method').references).provenance, source.result.provenance);
});

test('incomplete recommendation exports contain no partial claims', () => {
  const data = bundle(); data.recommendation = { id: 'run', status: 'failed', engine_version: 'v1', playbook: { version: 'p1' }, result: { recommendations: [{ text: 'PARTIAL_PRIVATE_CANARY' }] } };
  const exported = exportBundle(data);
  assert.equal(exported.recommendationRun.status, 'failed'); assert.deepEqual(exported.recommendationRun.recommendations, []);
  assert.doesNotMatch(JSON.stringify(exported), /PARTIAL_PRIVATE_CANARY/);
});

test('CSV is parseable and spreadsheet-safe while nested original values remain lossless', () => {
  for (const text of ['=1+1', '+SUM(A1)', '-unsafe', '@cmd', '  =HYPERLINK("x")', '\tvalue', '\nvalue']) assert.ok(parse(csvCell(text))[0][0].startsWith("'"));
  const csv = exportCsv(exportBundle(bundle()));
  const rows = parse(csv, { columns: true });
  assert.ok(rows.some(r => r.record_type === 'method' && r.sample_size === '3'));
  const row = rows.find(r => r.record_type === 'verbatim' && r.id === 'r1');
  assert.equal(row.text, "'=1+1"); assert.equal(JSON.parse(row.references).originalFields[0].text, '=1+1');
  assert.equal(parse(csvCell('Comma, quote " and\nnew line'))[0][0], 'Comma, quote " and\nnew line');
});

test('questionnaire service validates required fields, versions and typed area targets', async () => {
  const calls = [], repository = { save: async (user, version, transform) => { calls.push({ version, context: transform({ goal: 'Old goal', custom: 'Preserve me', areas: {} }) }); return 2; } };
  const service = createQuestionnaireService(repository, loadPlaybook({})), user = { role: 'admin' };
  const input = { base_version: '1', company_profile: 'Company', goals: 'Goals', competitors: '', pain_points: '', area_ui_clutter_expectation: 'strong', area_ui_clutter_target: '12.5' };
  assert.equal(await service.save(user, input), 2);
  assert.equal(calls[0].context.areas.ui_clutter.targetComplaintShare, 0.125);
  assert.equal(calls[0].context.custom, 'Preserve me'); assert.equal(calls[0].context.goal, undefined);
  for (const change of [{ goals: '' }, { base_version: 'nope' }, { company_profile: ['bad'] }, { area_ui_clutter_target: '101' }, { area_ui_clutter_expectation: 'invented' }, { area_trust_service_target: '2' }]) await assert.rejects(service.save(user, { ...input, ...change }));
  await assert.rejects(service.save({ role: 'analyst' }, input), /Only Admin/);
  assert.equal(contextDraft({ goal: 'Legacy' }).goals, 'Legacy'); assert.equal(contextDraft(null).goals, '');
});
