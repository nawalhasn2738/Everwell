import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { ingestionConfig } from '../../src/ingestion/config.js';
import { readCsv } from '../../src/ingestion/csv.js';
import { validateDataset } from '../../src/ingestion/validate.js';
import { createAnalysisProvider } from '../../src/analysis/provider.js';
import { runAnalysis } from '../../src/analysis/engine.js';
import { buildUnits } from '../../src/analysis/units.js';
import { discoverClusters } from '../../src/analysis/clustering.js';
import { evaluateAnalysis } from '../../src/analysis/evaluation.js';
import { validateLabels } from '../../src/analysis/schemas.js';
import { hash, analysisError, normalize } from '../../src/analysis/util.js';
import { verifyAnalysisResult } from '../../src/verification/analysis.js';
import { quoteExists } from '../../src/verification/quotes.js';
import { publicMessage } from '../../src/security/errors.js';
import {compatibleLegacyConfig,legacyClassificationReplay} from './classification-resume.js';
import {mergeIdenticalThemeLabels} from '../../src/analysis/theme-merging.js';

export const plantedCategories = ['ui_clutter', 'personalisation', 'pricing', 'trust', 'support_delay'];
export function evaluationTimeBudget(args) {
  const values=args.filter(a=>a.startsWith('--max-seconds'));
  if(!values.length)return 600;
  if(values.length!==1||!/^--max-seconds=\d+$/.test(values[0]))throw analysisError('Use one --max-seconds=<integer> value', {status:400});
  const value=Number(values[0].split('=')[1]);
  if(!Number.isSafeInteger(value)||value<1||value>43200)throw analysisError('Evaluation time budget must be between 1 and 43200 seconds',{status:400});
  return value;
}
export function artifactPrefix(config) {
  const slug = name => name.replace(/[^a-zA-Z0-9.-]/g, '_').slice(0, 100);
  return `live-local-${config.provider}-${slug(config.model)}-${slug(config.embeddingModel)}-${config.dimensions}d`;
}
export function hardware() {
  return { platform: os.platform(), release: os.release(), architecture: os.arch(), logicalCpus: os.cpus().length,
    cpu: os.cpus()[0]?.model || null, memoryBytes: os.totalmem(), nodeVersion: process.version,
    gpu: 'Not directly detected; Ollama loaded-model memory is recorded separately.' };
}
export function trackedFetch(fetchImpl = fetch) {
  const counts = { total: 0, succeeded: 0, failed: 0, byEndpoint: {} };
  const request = async (url, options) => {
    const endpoint = new URL(url).pathname;
    counts.total++; counts.byEndpoint[endpoint] = (counts.byEndpoint[endpoint] || 0) + 1;
    try { const response = await fetchImpl(url, options); if (response.ok) counts.succeeded++; else counts.failed++; return response; }
    catch (error) { counts.failed++; throw error; }
  };
  return { request, counts };
}
export async function localMetadata(config, request) {
  const get = async path => {
    const response = await request(`${config.ollamaBaseUrl}/api/${path}`, { signal: AbortSignal.timeout(10000), redirect: 'error' });
    if (!response.ok) throw analysisError('Local evaluation metadata HTTP request failed', { status: 503 });
    return response.json();
  };
  const version = await get('version'), tags = await get('tags');
  const models = [config.model, config.embeddingModel].map(name => {
    const model = tags.models?.find(m => m.name === name || m.model === name || m.name === `${name}:latest` || m.model === `${name}:latest`);
    if (!model) throw analysisError('A configured local evaluation model is missing; pull both configured models first', { status: 503 });
    return { configuredName: name, installedName: model.name, digest: model.digest, sizeBytes: model.size, details: model.details };
  });
  return { ollamaVersion: version.version, models };
}
export async function sourceDataset(file = 'examples/synthetic-survey.csv') {
  const bytes = await readFile(file), settings = { ...ingestionConfig({}), referenceYear: 2026 };
  const validated = validateDataset(readCsv(bytes, settings), { respondent_id: 'respondent_id', birth_year: 'birth_year', region: 'region', rating: 'rating', likes: 'likes', dislikes: 'dislikes', text: 'text' }, settings);
  if (!validated.report.valid || validated.responses.length !== 300) throw analysisError('Live benchmark requires all 300 validated synthetic respondents', { status: 400 });
  return { sourceFile: file, sourceHash: hash(bytes.toString('utf8')), settings,
    responses: validated.responses.map(r => ({ id: r.respondentId, text: r.text, generation: r.generation, raw_values: r.rawValues })) };
}
export async function discoveryReview(result, sources, config, cacheData) {
  const { units } = buildUnits(sources, config);
  const input = units.map(unit => {
    const key = hash({ provider: config.provider, model: config.embeddingModel, dimensions: config.dimensions, digest: hash(unit.text) });
    return { ...unit, vector: normalize(cacheData.embeddings[key], config.dimensions) };
  });
  const discovery = await discoverClusters(input, config);
  const labelled = Object.values(cacheData.llm).filter(v => Array.isArray(v?.themes)).find(value => {
    try { validateLabels(value, discovery.clusters, { promptVersion: config.promptVersion }); return true; } catch { return false; }
  });
  if (discovery.clusters.length && !labelled) throw analysisError('Verified cluster labels unavailable for alignment review', { status: 409 });
  const effective=mergeIdenticalThemeLabels(discovery.clusters,labelled?.themes||[],config);
  if(effective.merges.length)validateLabels({themes:effective.labels},effective.clusters,{promptVersion:config.labelPromptVersion||config.promptVersion});
  return effective.clusters.map(cluster => {
    const label = effective.labels.find(t => t.id === cluster.id), final = result.themes.find(t => t.id === cluster.id);
    const seen = new Set(), samples = [];
    for (const unit of cluster.units) {
      if (seen.has(unit.responseId)) continue;
      const source = sources.find(r => r.id === unit.responseId);
      if (!quoteExists(unit.text, source)) continue;
      seen.add(unit.responseId); samples.push({ responseId: unit.responseId, text: unit.text });
      if (samples.length === 5) break;
    }
    return { id: cluster.id, label: label.label, description: label.description, candidateSize: new Set(cluster.units.map(u => u.responseId)).size,
      size: final?.count || 0, disposition: !label.keep ? 'discarded_by_model' : !final ? 'suppressed_after_classification' : 'retained', samples };
  });
}
export function alignmentTemplate(output) {
  return { provider: output.provider, mode: output.mode, analysisHash: hash(output.result), sourceHash: output.sourceHash,
    config: output.config, reviewed: false, categories: plantedCategories,
    mappings: Object.fromEntries(output.result.themes.map(t => [t.id, null])), clusters: output.review,
    instructions: 'User must review each retained theme against the five categories (or null for unmatched). Do not score until the user confirms the mapping. Discarded/suppressed clusters are diagnostic only.' };
}
export function reviewMarkdown(output) {
  const text = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('|', '&#124;').replaceAll('\n', ' ');
  return `# Live local alignment review\n\nProvider: ${output.provider}; LLM: ${output.config.model}; embeddings: ${output.config.embeddingModel}; prompt: ${output.config.promptVersion}.\n\nParameters: \`${JSON.stringify(output.config)}\`\n\nCategories: ${plantedCategories.join(', ')}. Every mapping remains unset; no scores until user confirmation.\n\nCandidate size counts distinct cluster respondents; assigned size counts final verified theme memberships.\n\n`
    + output.review.map(cluster => `## ${cluster.id}: ${text(cluster.label)}\n\nCandidate size: ${cluster.candidateSize}; assigned size: ${cluster.size}; ${cluster.disposition}.\n\n${cluster.samples.map((sample, i) => `${i+1}. **${sample.responseId}**: ${text(sample.text)}`).join('\n')}\n\n${cluster.samples.length < 5 ? `Only ${cluster.samples.length} distinct exact-source samples available.\n\n` : ''}Confirmed category: **unset**.\n`).join('\n');
}
export function scoreOutput(output, alignment, truth, sources) {
  if (output.mode !== 'live-local-model-evaluation' || output.provider !== 'ollama') throw analysisError('Only live-local Ollama output can use this scorer', { status: 400 });
  if (alignment.reviewed !== true || alignment.analysisHash !== hash(output.result) || alignment.sourceHash !== output.sourceHash) throw analysisError('User-reviewed alignment for this exact analysis is required before scoring', { status: 409 });
  const ids = output.result.themes.map(t => t.id);
  if (Object.keys(alignment.mappings || {}).length !== ids.length || ids.some(id => !Object.hasOwn(alignment.mappings, id))) throw analysisError('Alignment must explicitly cover every retained theme', { status: 400 });
  const verification = verifyAnalysisResult(output.result, sources.responses, sources.settings, output.config);
  const metrics = evaluateAnalysis(output.result, truth, alignment.mappings);
  for (const category of metrics.categories) {
    const expected = new Set(truth.responses.filter(r => r.themes.includes(category.category)).map(r => r.respondentId));
    const predicted = new Set(output.result.themes.filter(t => alignment.mappings[t.id] === category.category).flatMap(t => t.members.map(m => m.responseId)));
    category.falsePositiveIds = [...predicted].filter(id => !expected.has(id));
    category.falseNegativeIds = [...expected].filter(id => !predicted.has(id));
  }
  return { ...metrics, mode: output.mode, provider: output.provider, config: output.config, sourceHash: output.sourceHash,
    analysisHash: hash(output.result), generatedAt: new Date().toISOString(), elapsedSeconds: output.elapsedSeconds,
    verification, quoteVerificationPassRate: verification.quotePassRate, numberMatchPassRate: verification.numericalPassRate,
    sentimentErrors: output.result.responses.flatMap(r => { const actual = truth.responses.find(t => t.respondentId === r.id); return actual.sentiment === r.sentiment ? [] : [{ respondentId: r.id, expected: actual.sentiment, predicted: r.sentiment }]; }),
    note: 'Verification pass rates describe accepted published output only; failed/rejected generation attempts are recorded separately in run status. Provenance does not prove semantic correctness.' };
}

export async function runLiveLocal(config, { fresh = false, evaluationDir = 'evaluation', cacheDir = 'tmp', fetchImpl = fetch, maxSeconds = 600, onProgress = console.log } = {}) {
  if (config.provider !== 'ollama') throw analysisError('Local evaluation requires LLM_PROVIDER=ollama', { status: 400 });
  await mkdir(evaluationDir, { recursive: true }); await mkdir(cacheDir, { recursive: true });
  const startedAt = new Date().toISOString(), start = performance.now();
  const prefix = artifactPrefix(config), stem = `${prefix}-${startedAt.replaceAll(/[^0-9TZ]/g, '')}`;
  const paths = Object.fromEntries(['analysis','status','alignment.template','alignment-review','metrics'].map(kind => [kind, `${stem}-${kind}.${kind === 'alignment-review' ? 'md' : 'json'}`]));
  const latest = join(evaluationDir, `${prefix}-latest.json`);
  let previous;
  if(!fresh){try{previous=JSON.parse(await readFile(latest,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}}
  const { request, counts } = trackedFetch(fetchImpl);
  const status = { status: 'running', mode: 'live-local-model-evaluation', provider: 'ollama', startedAt, config, hardware: hardware(), requestCounts: counts,
    maxSeconds, sampleSize: 300, actualProcessedResponses: null, stage: 'metadata', attempts: 0, scoring: 'not_available', files: paths,
    splitEvents:[],recoveredBySplitting:0,legacyCacheReplays:[] };
  const saveStatus = async () => { status.elapsedSeconds = (performance.now() - start)/1000; await writeFile(join(evaluationDir, paths.status), JSON.stringify(status, null, 2)+'\n'); };
  const legacyConfig=compatibleLegacyConfig(config,previous?.config)?previous.config:compatibleLegacyConfig(config,previous?.legacyConfig)?previous.legacyConfig:null;
  await writeFile(latest, JSON.stringify({ provider: 'ollama', config, files: paths,...(legacyConfig?{legacyConfig}:{}) }, null, 2)+'\n');
  await saveStatus();
  try {
    const metadata = await localMetadata(config, request); Object.assign(status, metadata);
    const dataset = await sourceDataset(); status.sourceHash = dataset.sourceHash;
    const cacheFile = join(cacheDir, `${prefix}-${hash({ config, sourceHash: dataset.sourceHash })}-cache.json`);
    let cacheData = { embeddings: {}, llm: {} };
    if (!fresh) { try { cacheData = JSON.parse(await readFile(cacheFile, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
    let legacyData={embeddings:{},llm:{}};
    if(legacyConfig){
      const legacyFile=join(cacheDir,`${prefix}-${hash({config:legacyConfig,sourceHash:dataset.sourceHash})}-cache.json`);
      try{legacyData=JSON.parse(await readFile(legacyFile,'utf8'));status.legacyCache={file:legacyFile,policy:legacyConfig.classificationPolicyVersion,readOnly:true,relabelled:false};}
      catch(error){if(error.code!=='ENOENT')throw error;}
    }
    const saveCache = async () => { await writeFile(`${cacheFile}.next`, JSON.stringify(cacheData)); await rename(`${cacheFile}.next`, cacheFile); };
    const cache = { getEmbedding: async key => cacheData.embeddings[key]||legacyData.embeddings[key], putEmbedding: async (key,value) => { cacheData.embeddings[key]=value; await saveCache(); },
      getLlm: async key => cacheData.llm[key]||legacyData.llm[key], putLlm: async (key,value) => { cacheData.llm[key]=value; await saveCache(); } };
    const replay=legacyConfig?legacyClassificationReplay(legacyConfig,{getLlm:async key=>legacyData.llm[key]},async event=>{status.legacyCacheReplays.push(event);await saveStatus();}):undefined;
    const trace=[];
    const privateDir=join(evaluationDir,'diagnostics');await mkdir(privateDir,{recursive:true});
    const provider = createAnalysisProvider(config, { fetchImpl:async(url,options)=>{
      const response=await request(url,options);
      if(new URL(url).pathname==='/api/chat'){
        const body=JSON.parse(options.body),entry={at:new Date().toISOString(),model:config.model,prompt:config.promptVersion,policy:config.classificationPolicyVersion,request:body,rawBody:await response.clone().text()};
        trace.push(entry);await writeFile(join(privateDir,`${stem}-PRIVATE-raw.json`),JSON.stringify({mode:'PRIVATE-DIAGNOSTIC-NOT-BENCHMARK',entries:trace},null,2));
      }
      return response;
    } });
    let result;
    for (let attempt = 1; attempt <= 3; attempt++) {
      status.attempts = attempt;
      try {
        result = await runAnalysis({ survey: { settings: dataset.settings }, responses: dataset.responses, questionnaire: {}, config, provider, cache,
          labelAttempt: async event => { (status.labelAttempts ||= []).push(event); await saveStatus(); },
          classificationAttempt: async event => { (status.classificationAttempts ||= []).push(event); await saveStatus(); },
          classificationReplay:replay,
          classificationSplit:async event=>{status.splitEvents.push({...event,at:new Date().toISOString()});status.recoveredBySplitting=status.splitEvents.filter(e=>e.type==='split'&&e.outcome==='recovered').length;await saveStatus();onProgress(`classification recovery: ${event.type} ${event.batchIds.join(',')} ${event.outcome}`);},
          checkpoint: async (stage, progress) => {
            status.stage=stage; status.progress=progress; await saveStatus(); onProgress(`${stage}: ${progress}% (${status.elapsedSeconds.toFixed(1)}s, ${counts.total} HTTP requests)`);
            if (status.elapsedSeconds >= maxSeconds) throw analysisError('Live evaluation time budget exceeded; no dataset truncation or partial analysis published', { status: 409 });
          } });
        break;
      } catch (error) {
        status.rejectedAttempts ||= []; status.rejectedAttempts.push({ attempt, stage: status.stage, reason: publicMessage(error, 'Evaluation failed due to a local internal error') });
        await saveStatus();
        if (error.labelRetriesExhausted || !error.retryable || attempt === 3 || status.elapsedSeconds >= maxSeconds) throw error;
        onProgress(`Attempt ${attempt} rejected; retrying identical parameters using only verified cache entries.`);
      }
    }
    const verification = verifyAnalysisResult(result, dataset.responses, dataset.settings, config);
    const review = await discoveryReview(result, dataset.responses, config, {embeddings:{...legacyData.embeddings,...cacheData.embeddings},llm:{...legacyData.llm,...cacheData.llm}});
    const output = { mode: status.mode, provider: 'ollama', config, generatedAt: new Date().toISOString(), elapsedSeconds: (performance.now()-start)/1000,
      sourceFile: dataset.sourceFile, sourceHash: dataset.sourceHash, sampleSize: dataset.responses.length, metadata, hardware: status.hardware, requestCounts: counts, verification, review, result,
      recoveredBySplitting:status.recoveredBySplitting,legacyCacheReplays:status.legacyCacheReplays,splitEvents:status.splitEvents };
    Object.assign(status, { status: 'completed', stage: 'verified', progress: 100, actualProcessedResponses: dataset.responses.length, scoring: 'awaiting-user-reviewed-alignment', verification,
      retainedThemes: result.themes.length, discoveredCandidateClusters: review.length, discoveryDiagnostics: result.diagnostics });
    try {
      const response = await request(`${config.ollamaBaseUrl}/api/ps`, { signal: AbortSignal.timeout(10000), redirect: 'error' });
      if (response.ok) status.loadedModels = (await response.json()).models?.map(m => ({ name: m.name, digest: m.digest, size: m.size, sizeVram: m.size_vram, contextLength: m.context_length }));
    } catch { status.loadedModels = 'unavailable'; }
    // Persist the completed request snapshot after the optional /api/ps call,
    // so analysis and status agree on all requests (including failed metadata).
    output.requestCounts=structuredClone(counts);
    output.elapsedSeconds=(performance.now()-start)/1000;
    await writeFile(join(evaluationDir, paths.analysis), JSON.stringify(output, null, 2)+'\n');
    await writeFile(join(evaluationDir, paths['alignment.template']), JSON.stringify(alignmentTemplate(output), null, 2)+'\n');
    await writeFile(join(evaluationDir, paths['alignment-review']), reviewMarkdown(output));
    await saveStatus();
    return { status, paths, output };
  } catch (error) {
    Object.assign(status, { status: 'failed', scoring: 'unavailable', reason: publicMessage(error, 'Evaluation failed; check local configuration and input files.'), quoteVerificationPassRate: null, numberMatchPassRate: null,
      note: 'No deterministic fallback, truncation or unverified partial analysis published. Completed validated calls may remain in the separate local cache.' });
    await saveStatus();
    return { status, paths };
  }
}

export async function scoreSavedLocal(config, { evaluationDir = 'evaluation' } = {}) {
  const latest = JSON.parse(await readFile(join(evaluationDir, `${artifactPrefix(config)}-latest.json`), 'utf8'));
  const status = JSON.parse(await readFile(join(evaluationDir, latest.files.status), 'utf8'));
  if (status.status !== 'completed') throw analysisError('No completed live-local analysis to score', { status: 409 });
  const output = JSON.parse(await readFile(join(evaluationDir, latest.files.analysis), 'utf8'));
  const reviewedFile = latest.files['alignment.template'].replace('-alignment.template.json', '-alignment.json');
  let alignment;
  try { alignment = JSON.parse(await readFile(join(evaluationDir, reviewedFile), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; throw analysisError('Create the reviewed alignment file only after user confirmation; scoring is blocked', { status: 409 }); }
  const dataset = await sourceDataset();
  if (dataset.sourceHash !== output.sourceHash) throw analysisError('Synthetic source changed since this run', { status: 409 });
  const truth = JSON.parse(await readFile('examples/synthetic-truth.json', 'utf8'));
  const metrics = scoreOutput(output, alignment, truth, dataset);
  await writeFile(join(evaluationDir, latest.files.metrics), JSON.stringify(metrics, null, 2)+'\n');
  await writeFile(join(evaluationDir,latest.files.status),JSON.stringify({...status,scoring:'scored',scoredAt:new Date().toISOString()},null,2)+'\n');
  return { metrics, file: latest.files.metrics };
}
