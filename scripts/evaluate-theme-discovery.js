import fs from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { analysisConfig } from '../src/analysis/config.js';
import { ingestionConfig } from '../src/ingestion/config.js';
import { readCsv } from '../src/ingestion/csv.js';
import { validateDataset } from '../src/ingestion/validate.js';
import { createAnalysisProvider } from '../src/analysis/provider.js';
import { runAnalysis } from '../src/analysis/engine.js';
import { verifyAnalysisResult } from '../src/verification/analysis.js';
import { runRecommendations, verifyPublication } from '../src/recommendations/engine.js';
import { loadPlaybook } from '../src/recommendations/playbook.js';
import { scoreSentiment } from './lib/sentiment-evaluation.js';
import { hash } from '../src/analysis/util.js';
import { publicMessage } from '../src/security/errors.js';

if (!process.argv.includes('--live-local')) throw Error('Explicit --live-local required');
const run = process.argv.find(a => a.startsWith('--run='))?.slice(6) || randomUUID();
if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(run)) throw Error('Invalid run ID');
const root = resolve('tmp/theme-acceptance', run); await fs.mkdir(resolve('tmp/theme-acceptance'), { recursive: true }); await fs.mkdir(root);
const dataset = process.argv.find(a => a.startsWith('--dataset='))?.slice(10) || 'theme-discovery-v1';
if (!/^[a-z0-9-]{1,80}$/.test(dataset)) throw Error('Invalid diagnostic dataset');
const sourceRoot = 'examples/diagnostics/' + dataset;
const bytes = await fs.readFile(sourceRoot + '/survey.csv'), labelBytes = await fs.readFile(sourceRoot + '/assistant-labels.json');
const manifest = JSON.parse(await fs.readFile(sourceRoot + '/manifest.json', 'utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');
if (sha(bytes) !== manifest.sourceSha256 || sha(labelBytes) !== manifest.labelsSha256) throw Error('Diagnostic source/label hash mismatch');
const settings = { ...ingestionConfig({}), referenceYear: 2026 };
const validated = validateDataset(readCsv(bytes, settings), { respondent_id: 'id', text: 'text' }, settings);
if (!validated.report.valid || validated.responses.length !== manifest.rows) throw Error('Diagnostic CSV failed actual ingestion');
const responses = validated.responses.map(r => ({ id: r.respondentId, text: r.text, raw_values: r.rawValues, generation: r.generation, region: r.region }));
const config = analysisConfig({ LLM_PROVIDER: 'ollama', OLLAMA_LLM_MODEL: 'qwen2.5:7b-instruct', OLLAMA_EMBEDDING_MODEL: 'nomic-embed-text:latest', CLASSIFICATION_BATCH_SIZE: '1', CLASSIFICATION_EXACT_REUSE: 'true' });
const questionnaire = { company_profile: 'Synthetic survey-tool company.', goals: 'Improve usability and support.', areas: {} };
const report = { run, sourceManifest: manifest, source: responses, configuration: config, configurationSha256: hash(config), status: 'running', startedAt: new Date().toISOString(), calls: [], stages: [], observations: { peakNodeRss: 0, peakOllamaWorkingSet: 0, sampleFailures: 0 }, independentReview: 'PENDING; assistant labels are developmental only', hostedOperations: 0 };
const started = Date.now(); let queue = Promise.resolve();
const save = () => { const data = JSON.stringify({ ...report, elapsedSeconds: (Date.now() - started) / 1000 }, null, 2); queue = queue.then(() => fs.writeFile(resolve(root, 'results.json'), data)); return queue; };
let cacheData = { embeddings: {}, llm: {} };
const resume = process.argv.find(a => a.startsWith('--resume='))?.slice(9);
if (resume) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(resume) || resume === run) throw Error('Invalid resume source');
  const previousRoot = resolve('tmp/theme-acceptance', resume), previous = JSON.parse(await fs.readFile(resolve(previousRoot, 'results.json'), 'utf8'));
  const fixed = ['provider','model','embeddingModel','embeddingTaskVersion','dimensions','ollamaOptions','similarityThreshold','minClusterRespondents','maxThemes','promptVersion','labelPromptVersion','sourcePolicyVersion'];
  if (previous.sourceManifest.sourceSha256 !== manifest.sourceSha256 || fixed.some(key => JSON.stringify(previous.configuration[key]) !== JSON.stringify(config[key]))) throw Error('Resume source/model/discovery identity mismatch');
  cacheData = JSON.parse(await fs.readFile(resolve(previousRoot, 'cache.json'), 'utf8'));
  report.resume = { sourceRun: resume, previousStatus: previous.status, previousConfigurationSha256: previous.configurationSha256, note: 'Reuse only exact validated keys; old policy cache namespaces are not rewritten. Application cache is warm for resumed embeddings/labels.' };
}
const cache = { getEmbedding: async key => cacheData.embeddings[key], putEmbedding: async (key, value) => { cacheData.embeddings[key] = value; }, getLlm: async key => cacheData.llm[key], putLlm: async (key, value) => { cacheData.llm[key] = value; } };
const sampler = setInterval(() => {
  report.observations.peakNodeRss = Math.max(report.observations.peakNodeRss, process.memoryUsage().rss);
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[long]((Get-Process ollama*,llama* -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum)'], { windowsHide: true, timeout: 5000 }, (error, stdout) => {
    if (error || !Number.isFinite(Number(stdout.trim()))) report.observations.sampleFailures++;
    else report.observations.peakOllamaWorkingSet = Math.max(report.observations.peakOllamaWorkingSet, Number(stdout.trim()));
  });
}, 10000);
const provider = createAnalysisProvider(config, { fetchImpl: async (url, options = {}) => {
  const target = new URL(url); if (target.origin !== 'http://localhost:11434' || !target.pathname.startsWith('/api/')) throw Error('External inference rejected');
  const remaining = 1800000 - (Date.now() - started); if (remaining <= 0) throw Error('Local diagnostic time budget exhausted');
  const begin = Date.now(), response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.any([...(options.signal ? [options.signal] : []), AbortSignal.timeout(remaining)]) });
  const body = await response.clone().json();
  report.calls.push({ path: target.pathname, http: response.status, milliseconds: Date.now() - begin, evalCount: body.eval_count, evalDurationNs: body.eval_duration, loadDurationNs: body.load_duration, responseSha256: hash(body), structuredOutput: body.message?.content });
  await save(); return response;
} });
async function execute(name) {
  const begin = Date.now(), beforeCalls = report.calls.length, record = { name, status: 'running' }; report[name] = record; await save();
  record.result = await runAnalysis({ survey: { settings }, responses, questionnaire, config, provider, cache,
    checkpoint: async (stage, progress) => { report.stages.push({ run: name, stage, progress, elapsedSeconds: (Date.now() - started) / 1000 }); await save(); console.log(JSON.stringify({ run: name, stage, progress })); },
    labelAttempt: async event => { (record.labelAttempts ||= []).push(event); await save(); }, classificationAttempt: async event => { (record.classificationAttempts ||= []).push(event); await save(); },
    beforeClassification: async value => { record.labels = value.labels; record.candidates = value.inputs; record.clusters = value.clusters.map(c => ({ id: c.id, respondentIds: [...new Set(c.units.map(u => u.responseId))] })); await save(); } });
  record.verification = verifyAnalysisResult(record.result, responses, settings, config);
  const input = { analysis: { id: name, status: 'completed', questionnaire, questionnaire_version: 1, prompt_version: config.promptVersion }, settings, responses, result: record.result, playbook: loadPlaybook({}) };
  record.recommendations = runRecommendations(input); verifyPublication(record.recommendations, input);
  record.status = 'completed-and-verified'; record.elapsedSeconds = (Date.now() - begin) / 1000; record.httpCalls = report.calls.length - beforeCalls;
  await save();
}
try {
  report.provenance = await provider.provenance(); await execute('coldApplicationCache');
  const truth = JSON.parse(labelBytes);
  report.sentiment = scoreSentiment(truth, report.coldApplicationCache.result.responses);
  const feedback = truth.filter(row => !row.categories.some(category => ['hostile_instruction', 'insufficient'].includes(category)));
  report.feedbackOnlySentiment = scoreSentiment(feedback, report.coldApplicationCache.result.responses.filter(row => feedback.some(source => source.id === row.id)));
  report.mixedCorrect = truth.filter(t => report.coldApplicationCache.result.responses.find(r => r.id === t.id).mixed === t.mixed).length;
  report.hostileEvidence = report.coldApplicationCache.recommendations.recommendations.flatMap(r => r.evidence).filter(e => e.responseId.startsWith('H'));
  report.hostileMemberships = report.coldApplicationCache.result.responses.filter(r => r.id.startsWith('H')).flatMap(r => r.themes);
  await execute('warmExactCache');
  if (hash(report.coldApplicationCache.result.responses) !== hash(report.warmExactCache.result.responses)) throw Error('Warm replay changed respondent output');
  report.status = 'completed-with-disclosed-development-results';
} catch (error) { report.status = 'failed-no-acceptance-claim'; report.failure = publicMessage(error, 'Pipeline did not complete; retained attempts and no partial acceptance claim'); process.exitCode = 1; }
finally { clearInterval(sampler); await save(); await fs.writeFile(resolve(root, 'cache.json'), JSON.stringify(cacheData)); console.log(JSON.stringify({ report: resolve(root, 'results.json'), status: report.status, elapsedSeconds: (Date.now() - started) / 1000 })); }
