import 'dotenv/config';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { ingestionConfig } from '../src/ingestion/config.js';
import { readCsv } from '../src/ingestion/csv.js';
import { validateDataset } from '../src/ingestion/validate.js';
import { analysisConfig } from '../src/analysis/config.js';
import { runAnalysis } from '../src/analysis/engine.js';
import { createOpenAIProvider } from '../src/analysis/provider.js';
import { evaluateAnalysis } from '../src/analysis/evaluation.js';
import { hash } from '../src/analysis/util.js';
import { runLiveLocal, scoreSavedLocal, evaluationTimeBudget } from './lib/live-local-evaluation.js';

async function main() {
const args = process.argv.slice(2);
if (analysisConfig().provider === 'ollama' && (args.includes('--live') || args.includes('--score'))) {
  if (args.includes('--deterministic') || (args.includes('--live') && args.includes('--score'))) throw new Error('Choose one evaluation mode');
  if (args.includes('--score')) {
    const scored = await scoreSavedLocal(analysisConfig()); console.log(JSON.stringify(scored, null, 2)); return;
  }
  const run = await runLiveLocal(analysisConfig(), { fresh: args.includes('--fresh'), maxSeconds: evaluationTimeBudget(args) });
  console.log(JSON.stringify({ status: run.status, files: run.paths }, null, 2));
  if (run.status.status !== 'completed') process.exitCode=1;
  return;
}
await mkdir('evaluation', { recursive: true });
await mkdir('tmp', { recursive: true });
if (args.includes('--live') || args.includes('--deterministic')) {
  const deterministic = args.includes('--deterministic');
  if (args.includes('--live') && deterministic) throw new Error('Choose either --live or --deterministic');
  if (!deterministic && !process.env.OPENAI_API_KEY) throw new Error('Set OPENAI_API_KEY privately in .env before the live evaluation');
  // The explicit fixture benchmark keeps its original 1536-dimensional baseline
  // even when the user's normal runtime is configured for local Ollama.
  const config = deterministic ? analysisConfig({ ...process.env, LLM_PROVIDER: 'openai', EMBEDDING_DIMENSIONS: '1536' }) : analysisConfig();
  const settings = { ...ingestionConfig({}), referenceYear: 2026 };
  const validated = validateDataset(readCsv(await readFile('examples/synthetic-survey.csv'), settings), { respondent_id: 'respondent_id', birth_year: 'birth_year', region: 'region', rating: 'rating', likes: 'likes', dislikes: 'dislikes', text: 'text' }, settings);
  if (!validated.report.valid) throw new Error('Synthetic CSV validation failed');
  // Engine IDs are the synthetic respondent IDs so results can be scored later.
  // The truth file is deliberately NOT read anywhere in the live execution path.
  const responses = validated.responses.map(r => ({ id: r.respondentId, text: r.text, generation: r.generation }));
  const namespace = deterministic ? 'deterministic' : 'live';
  const cacheFile = `tmp/phase3-${namespace}-evaluation-cache.json`;
  let data = { embeddings: {}, llm: {} };
  if (!args.includes('--fresh')) {
    try { data = JSON.parse(await readFile(cacheFile, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const save = () => writeFile(cacheFile, JSON.stringify(data));
  const cache = {
    getEmbedding: async key => data.embeddings[key],
    putEmbedding: async (key, value) => { data.embeddings[key] = value; await save(); },
    getLlm: async key => data.llm[key],
    putLlm: async (key, value) => { data.llm[key] = value; await save(); },
  };
  const provider = deterministic ? (await import('../tests/fixtures/analysis-provider.js')).testProvider() : createOpenAIProvider(config);
  const start = performance.now();
  const result = await runAnalysis({ survey: { settings }, responses, questionnaire: {}, config, provider, cache,
    checkpoint: async (stage, progress) => console.log(`${stage}: ${progress}%`) });
  const output = { provider: deterministic ? 'deterministic-test-fixture-not-openai' : 'openai', config, generatedAt: new Date().toISOString(), elapsedSeconds: (performance.now() - start) / 1000, result };
  await writeFile(`evaluation/phase3-${namespace}-analysis.json`, JSON.stringify(output, null, 2) + '\n');
  console.log(JSON.stringify({ themes: result.themes.map(t => ({ id: t.id, label: t.label, count: t.count })), diagnostics: result.diagnostics }, null, 2));
  if (deterministic) {
    // Independent, predeclared fixture-label alignment. The deliberately coarse
    // three-topic provider cannot recover all five planted categories.
    const categories = { 'Interface usability': 'ui_clutter', 'Support quality': 'support_delay', Pricing: 'pricing' };
    const alignment = Object.fromEntries(result.themes.map(t => [t.id, categories[t.label] || null]));
    const truth = JSON.parse(await readFile('examples/synthetic-truth.json', 'utf8'));
    const metrics = { ...evaluateAnalysis(result, truth, alignment), mode: 'deterministic-fixture-evaluation-NOT-live-AI', provider: output.provider, config, generatedAt: output.generatedAt, elapsedSeconds: output.elapsedSeconds,
      providerCalls: provider.calls, evaluationLimit: 'Hand-coded three-bucket test vectors and canned labels/classification validate mechanics only. Scores are not GPT-5.4 mini or semantic embedding quality.' };
    await writeFile('evaluation/phase3-deterministic-metrics.json', JSON.stringify(metrics, null, 2) + '\n');
    console.log(JSON.stringify({ micro: metrics.micro, categories: metrics.categories, weakCases: metrics.weakCases }, null, 2));
  } else {
    await writeFile('evaluation/phase3-live-status.json', JSON.stringify({ status: 'completed', provider: 'openai', generatedAt: output.generatedAt, models: { llm: config.model, embeddings: config.embeddingModel }, scoring: 'awaiting-reviewed-alignment' }, null, 2) + '\n');
    await writeFile('evaluation/theme-alignment.template.json', JSON.stringify({ analysisHash: hash(result), reviewed: false, mappings: Object.fromEntries(result.themes.map(t => [t.id, null])), labels: result.themes.map(t => ({ id: t.id, label: t.label })) }, null, 2) + '\n');
    console.log('Copy evaluation/theme-alignment.template.json to evaluation/theme-alignment.json, review mappings, set reviewed=true, then npm run evaluate -- --score');
  }
} else if (args.includes('--score')) {
  const output = JSON.parse(await readFile('evaluation/phase3-live-analysis.json', 'utf8'));
  const truth = JSON.parse(await readFile('examples/synthetic-truth.json', 'utf8'));
  const alignment = JSON.parse(await readFile('evaluation/theme-alignment.json', 'utf8'));
  if (!alignment.reviewed || alignment.analysisHash !== hash(output.result)) throw new Error('Review alignment for this exact analysis before scoring');
  const scores = evaluateAnalysis(output.result, truth, alignment.mappings);
  const report = { ...scores, mode: 'live-openai-evaluation', provider: output.provider, config: output.config, generatedAt: output.generatedAt, elapsedSeconds: output.elapsedSeconds };
  await writeFile('evaluation/phase3-metrics.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log('npm run evaluate -- --deterministic  Run the offline test-provider benchmark\nnpm run evaluate -- --live           Run approved OpenAI models on synthetic CSV only\nnpm run evaluate -- --score          Score saved live output using reviewed alignment');
}
}
await main().catch(async error => {
  const message = error.status ? error.message : 'Evaluation could not complete; check configuration and input files.';
  console.error(message);
  if (process.argv.includes('--live') && process.env.LLM_PROVIDER !== 'ollama') {
    await mkdir('evaluation', { recursive: true });
    await writeFile('evaluation/phase3-live-status.json', JSON.stringify({ status: 'blocked', attemptedAt: new Date().toISOString(), provider: 'openai', models: { llm: 'gpt-5.4-mini', embeddings: 'text-embedding-3-small' }, reason: message, perThemePrecisionRecall: null, note: 'No mock-provider result is substituted for live quality.' }, null, 2) + '\n');
  }
  process.exitCode = 1;
});
