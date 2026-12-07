import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { ingestionConfig } from '../src/ingestion/config.js';
import { analysisConfig } from '../src/analysis/config.js';
import { readCsv } from '../src/ingestion/csv.js';
import { validateDataset } from '../src/ingestion/validate.js';
import { runAnalysis } from '../src/analysis/engine.js';
import { evaluateAnalysis } from '../src/analysis/evaluation.js';
import { loadPlaybook } from '../src/recommendations/playbook.js';
import { runRecommendations, verifyPublication } from '../src/recommendations/engine.js';
import { evaluateRecommendations } from '../src/recommendations/evaluation.js';
import { verifyAnalysisResult } from '../src/verification/analysis.js';
import { countNumericClaims } from '../src/verification/numbers.js';
import { testProvider, memoryCache } from '../tests/fixtures/analysis-provider.js';
import { runAdversarialChecks } from '../tests/fixtures/adversarial-harness.js';

const settings = { ...ingestionConfig({}), referenceYear: 2026 }, config = analysisConfig({}), playbook = loadPlaybook({});
const context = JSON.parse(await readFile('examples/company-context.synthetic.json', 'utf8'));
const validated = validateDataset(readCsv(await readFile('examples/synthetic-survey.csv'), settings), { respondent_id: 'respondent_id', birth_year: 'birth_year', region: 'region', rating: 'rating', likes: 'likes', dislikes: 'dislikes', text: 'text' }, settings);
if (!validated.report.valid) throw new Error('Synthetic source validation failed');
const sources = validated.responses.map(r => ({ id: r.respondentId, text: r.text, generation: r.generation, raw_values: r.rawValues }));
const provider = testProvider();
const analysis = await runAnalysis({ survey: { settings }, responses: sources, questionnaire: context.context, config, provider, cache: memoryCache() });
const verification = verifyAnalysisResult(analysis, sources, settings, config);
const input = { analysis: { id: 'phase5-synthetic', status: 'completed', questionnaire_version: context.version, questionnaire: context.context, prompt_version: config.promptVersion }, result: analysis, responses: sources, settings, playbook };
const recommendations = runRecommendations(input); verifyPublication(recommendations, input);
const adversarial = await runAdversarialChecks();
// No planted labels are passed to either engine. Scoring starts only here.
const truth = JSON.parse(await readFile('examples/synthetic-truth.json', 'utf8'));
const names = { 'Interface usability': 'ui_clutter', Pricing: 'pricing', 'Support quality': 'support_delay' };
const alignment = Object.fromEntries(analysis.themes.map(t => [t.id, names[t.label] || null]));
const themeMetrics = evaluateAnalysis(analysis, truth, alignment), recommendationMetrics = evaluateRecommendations(input, recommendations, truth);
// Keep complete error IDs in this report; earlier phase reports cap examples.
themeMetrics.fullErrorRespondentIds = Object.fromEntries(themeMetrics.categories.map(metric => {
  const expected = new Set(truth.responses.filter(r => r.themes.includes(metric.category)).map(r => r.respondentId));
  const predicted = new Set(analysis.themes.filter(t => alignment[t.id] === metric.category).flatMap(t => t.members.map(m => m.responseId)));
  return [metric.category, { falsePositives: [...predicted].filter(id => !expected.has(id)), falseNegatives: [...expected].filter(id => !predicted.has(id)) }];
}));
recommendationMetrics.plantedMembersNotRepresentedInRecommendationEvidence = Object.fromEntries(recommendationMetrics.ruleResults.map(rule => {
  const represented = new Set(recommendations.evaluations.filter(e => e.ruleId === rule.ruleId && e.triggered).flatMap(e => e.evidence.map(x => x.responseId)));
  return [rule.ruleId, truth.responses.filter(r => rule.category && r.themes.includes(rule.category) && !represented.has(r.respondentId)).map(r => r.respondentId)];
}));
const mutations = [];
for (const [id, mutate] of [
  ['fabricated_quote', r => { r.themes[0].quotes[0].text = 'Fabricated survey quote'; }],
  ['modified_quote', r => { r.themes[0].quotes[0].text += '!'; }],
  ['incorrect_theme_count', r => { r.themes[0].count++; }],
  ['incorrect_theme_share', r => { r.themes[0].share = 1; }],
  ['incorrect_sentiment', r => { r.sentiment.positive++; }],
  ['mismatched_segment', r => { r.themes[0].segments[0].sampleSize++; }],
  ['unsupported_conclusion', r => { r.themes[0].description = 'All users will increase revenue'; }],
  ['foreign_response_reference', r => { r.themes[0].members[0].responseId = 'foreign'; }],
]) {
  const copy = structuredClone(analysis); mutate(copy);
  let rejected = false;
  try { verifyAnalysisResult(copy, sources, settings, config); } catch { rejected = true; }
  mutations.push({ id, rejected });
}
for (const [id, mutate] of [
  ['recommendation_fake_statistic', r => { r.recommendations[0].statistics[0].count = 999; }],
  ['recommendation_fake_quote', r => { r.recommendations[0].quotes[0].text = 'Fabricated positive quote'; }],
  ['unsupported_business_promise', r => { r.recommendations[0].text = 'This will double revenue'; }],
  ['invented_company_fact', r => { r.gaps[0].contextRefs[0].value = 'Invented company fact'; }],
]) {
  const copy = structuredClone(recommendations); mutate(copy); let rejected = false;
  try { verifyPublication(copy, input); } catch { rejected = true; }
  mutations.push({ id, rejected });
}
const report = {
  mode: 'deterministic-fixture-security-verification-evaluation-NOT-live-AI', generatedAt: new Date().toISOString(), sampleSize: sources.length,
  targetModels: { llm: config.model, embeddings: config.embeddingModel }, provider: 'deterministic-test-fixture-not-openai',
  config, playbookVersion: playbook.version, themeMetrics, recommendationMetrics,
  verification: { analysis: verification, recommendationNumericFieldsCheckedByCanonicalComparison: countNumericClaims(recommendations), recommendationNumericalPassRate: 1,
    displayedAnalysisQuotesVerified: analysis.themes.reduce((sum, t) => sum + t.quotes.length, 0), displayedRecommendationQuotesVerified: recommendationMetrics.evidence.verifiedDisplayedQuotes },
  promptInjectionChecks: adversarial, tampering: { cases: mutations, rejected: mutations.filter(m => m.rejected).length, total: mutations.length },
  liveAi: { status: 'unverified', themePrecisionRecall: null, sentimentAccuracy: null, injectionResistance: null, reason: 'No API credits; no live requests were made in Phase 5.' },
  limits: ['Schema/protocol and source/number verification are not proof of live-model semantic injection resistance.', 'Source quotations prove provenance, not that a model assigned the right theme or sentiment.', 'The same labels and thresholds are retained; no synthetic truth or playbook thresholds were changed to improve scores.'],
};
if (adversarial.passed !== adversarial.total || adversarial.rejectedOutputs !== adversarial.totalMaliciousOutputs || mutations.some(m => !m.rejected)) throw new Error('A verification or protocol check failed');
await mkdir('evaluation', { recursive: true });
await writeFile('evaluation/phase5-deterministic-metrics.json', JSON.stringify(report, null, 2) + '\n');
await writeFile('evaluation/phase5-live-status.json', JSON.stringify(report.liveAi, null, 2) + '\n');
console.log(JSON.stringify({ sampleSize: report.sampleSize, themes: themeMetrics.micro, sentimentAccuracy: themeMetrics.sentimentAccuracy, recommendations: recommendationMetrics.recommendationCount,
  triggeredScopes: recommendationMetrics.triggeredScopes, missedExpectedTriggers: recommendationMetrics.missedExpectedTriggerCount, verification: report.verification,
  adversarial: { passed: adversarial.passed, total: adversarial.total, rejectedOutputs: adversarial.rejectedOutputs }, tampering: { rejected: report.tampering.rejected, total: report.tampering.total }, liveAi: report.liveAi }, null, 2));
