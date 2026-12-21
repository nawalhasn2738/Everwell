import 'dotenv/config';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { analysisConfig } from '../src/analysis/config.js';
import { createAnalysisProvider } from '../src/analysis/provider.js';
import { captureProvenance } from '../src/analysis/provenance.js';
import { classifyResponseInputs } from '../src/analysis/classify-responses.js';
import { analysisSafety } from '../src/analysis/engine.js';
import { scoreSentiment } from './lib/sentiment-evaluation.js';
import { hash } from '../src/analysis/util.js';

if (!process.argv.includes('--live-local')) throw Error('Requires --live-local; no paid providers allowed');
const dataset = process.argv.find(a => a.startsWith('--dataset='))?.slice(10) || 'heldout-sentiment-v2';
if (!['heldout-sentiment-v1', 'heldout-sentiment-v2'].includes(dataset)) throw Error('Unknown frozen evaluation dataset');
const path = `examples/evaluation/${dataset}`;
const manifest = JSON.parse(await readFile(`${path}/manifest.json`, 'utf8'));
const raw = await readFile(`${path}/responses.json`), truthRaw = await readFile(`${path}/truth.json`);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
if (sha(raw) !== manifest.responsesSha256 || sha(truthRaw) !== manifest.truthSha256) throw Error('Frozen dataset hash mismatch');
const responses = JSON.parse(raw), truth = JSON.parse(truthRaw);
if (new Set(responses.map(r => r.text)).size !== responses.length || hash(responses.map(r => r.id).sort()) !== hash(truth.map(r => r.id).sort())) throw Error('Invalid held-out source coverage');
const config = dataset === 'heldout-sentiment-v2' ? JSON.parse(await readFile(`${path}/protocol.json`, 'utf8')) : analysisConfig({ ...process.env, LLM_PROVIDER: 'ollama', CLASSIFICATION_BATCH_SIZE: '1' });
if (manifest.configurationSha256 && hash(config) !== manifest.configurationSha256) throw Error('Frozen evaluation configuration hash mismatch');
if (config.provider !== 'ollama') throw Error('Only local inference permitted');
if (config.ollamaBaseUrl !== 'http://localhost:11434') throw Error('Only existing local Ollama permitted');
const maxSeconds = Number(process.argv.find(a => a.startsWith('--max-seconds='))?.split('=')[1] || 3600);
if (!Number.isFinite(maxSeconds) || maxSeconds < 1 || maxSeconds > 14400) throw Error('Invalid time budget');
await mkdir('tmp', { recursive: true });
const file = `tmp/heldout-sentiment-${Date.now()}.json`, started = Date.now();
const report = { status: 'running', scope: `${manifest.role || 'held-out-validation'} synthetic classification-stage evaluation; no discovery/DB persistence`,
  dataset: manifest, configuration: config, configurationSha256: hash(config), predictions: [], calls: [], maxSeconds,
  limitations: ['New synthetic sentences frozen before first model inference; labels authored by the coding assistant, not independent human adjudicators.', 'Only classification is tested with no candidate themes; this does not certify theme discovery or end-to-end quality.', 'No tuning on these labels is permitted while calling this independent validation.'] };
const save = () => writeFile(file, JSON.stringify({ ...report, elapsedSeconds: (Date.now() - started) / 1000 }, null, 2));
try {
  report.provenance = await captureProvenance(config);
  if (manifest.expectedModelDigests && (report.provenance.models?.chat.digest !== manifest.expectedModelDigests.chat || report.provenance.models?.embedding.digest !== manifest.expectedModelDigests.embedding)) throw Error('Frozen evaluation model identity mismatch');
  await save();
  const provider = createAnalysisProvider(config, { fetchImpl: async (url, options) => {
    if (!url.startsWith('http://localhost:11434/api/')) throw Error('External inference denied');
    const remaining = maxSeconds * 1000 - (Date.now() - started);
    if (remaining <= 0) throw Error('Evaluation budget exhausted');
    const begin = Date.now();
    const result = await fetch(url, { ...options, signal: AbortSignal.any([options.signal, AbortSignal.timeout(remaining)]) });
    const data = await result.clone().json();
    report.calls.push({ milliseconds: Date.now() - begin, http: result.status, evalCount: data.eval_count, evalDurationNs: data.eval_duration, promptEvalDurationNs: data.prompt_eval_duration, loadDurationNs: data.load_duration, responseSha256: hash(data), structuredOutput: data.message?.content });
    return result;
  } });
  // Truth, categories, filenames and expected labels are never model inputs.
  for (const row of responses) {
    if (Date.now() - started >= maxSeconds * 1000) throw Error('Evaluation budget exhausted');
    const input = { ...row, candidates: [] };
    const classified = await classifyResponseInputs({ inputs: [input], responses: [row], labels: [], questionnaire: {}, config, provider,
      cache: { getLlm: async () => null, putLlm: async () => {} }, safety: analysisSafety, model: null,
      classificationAttempt: async event => { (report.validationAttempts ||= []).push(event); await save(); } });
    report.predictions.push(classified.classifications[0]); await save();
    console.log(JSON.stringify({ completed: report.predictions.length, total: responses.length, elapsedSeconds: (Date.now() - started) / 1000 }));
  }
  report.metrics = scoreSentiment(truth, report.predictions, { minimumCategorySample: manifest.minimumCategorySample });
  report.status = 'completed';
} catch (error) {
  report.status = 'incomplete'; report.failure = error.code || 'Local evaluation did not complete; no full-dataset score'; process.exitCode = 1;
} finally {
  await save(); console.log(JSON.stringify({ report: file, status: report.status, metrics: report.metrics || null }));
}
