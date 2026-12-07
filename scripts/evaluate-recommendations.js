import 'dotenv/config';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { ingestionConfig } from '../src/ingestion/config.js';
import { readCsv } from '../src/ingestion/csv.js';
import { validateDataset } from '../src/ingestion/validate.js';
import { analysisConfig } from '../src/analysis/config.js';
import { runAnalysis } from '../src/analysis/engine.js';
import { loadPlaybook } from '../src/recommendations/playbook.js';
import { runRecommendations, verifyPublication } from '../src/recommendations/engine.js';
import { evaluateRecommendations } from '../src/recommendations/evaluation.js';
import { testProvider, memoryCache } from '../tests/fixtures/analysis-provider.js';

const start = performance.now();
const settings = { ...ingestionConfig({}), referenceYear: 2026 }, config = analysisConfig({});
const csv = readCsv(await readFile('examples/synthetic-survey.csv'), settings);
const validated = validateDataset(csv, { respondent_id: 'respondent_id', birth_year: 'birth_year', region: 'region', rating: 'rating', likes: 'likes', dislikes: 'dislikes', text: 'text' }, settings);
if (!validated.report.valid) throw new Error('Synthetic source dataset is invalid');
const contextFixture = JSON.parse(await readFile('examples/company-context.synthetic.json', 'utf8'));
const responses = validated.responses.map(r => ({ id: r.respondentId, text: r.text, generation: r.generation, raw_values: r.rawValues }));
const provider = testProvider();
// Ground truth is not read until BOTH production stages have completed.
const sourceResult = await runAnalysis({ survey: { settings }, responses, questionnaire: contextFixture.context, config, provider, cache: memoryCache() });
const input = { analysis: { id: 'synthetic-phase4-analysis', status: 'completed', questionnaire: contextFixture.context, questionnaire_version: contextFixture.version, prompt_version: config.promptVersion }, result: sourceResult, responses, settings, playbook: loadPlaybook() };
const result = runRecommendations(input);
verifyPublication(result, input);
const truth = JSON.parse(await readFile('examples/synthetic-truth.json', 'utf8'));
const metrics = { ...evaluateRecommendations(input, result, truth), engineVersion: result.engineVersion, playbookVersion: result.playbookVersion,
  generatedAt: new Date().toISOString(), elapsedSeconds: (performance.now() - start) / 1000, providerCalls: provider.calls,
  sourceAnalysis: { provider: 'deterministic-test-fixture-not-openai', themes: sourceResult.themes.map(t => ({ id: t.id, label: t.label, count: t.count })), diagnostics: sourceResult.diagnostics },
};
await mkdir('evaluation', { recursive: true });
await writeFile('evaluation/phase4-deterministic-result.json', JSON.stringify({ synthetic: true, questionnaire: contextFixture, sourceAnalysis: sourceResult, result }, null, 2) + '\n');
await writeFile('evaluation/phase4-deterministic-metrics.json', JSON.stringify(metrics, null, 2) + '\n');
console.log(JSON.stringify(metrics, null, 2));
