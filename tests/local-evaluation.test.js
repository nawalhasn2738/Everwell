import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { mkdir, copyFile } from 'node:fs/promises';
import { artifactPrefix, trackedFetch, localMetadata, sourceDataset, discoveryReview, alignmentTemplate, reviewMarkdown, scoreOutput, runLiveLocal, scoreSavedLocal, evaluationTimeBudget } from '../scripts/lib/live-local-evaluation.js';
import { analysisConfig } from '../src/analysis/config.js';
import { ingestionConfig } from '../src/ingestion/config.js';
import { runAnalysis } from '../src/analysis/engine.js';
import { hash } from '../src/analysis/util.js';
import { testProvider, memoryCache } from './fixtures/analysis-provider.js';
import { compatibleLegacyConfig } from '../scripts/lib/classification-resume.js';

const config = analysisConfig({ LLM_PROVIDER: 'ollama' });

test('changed mixed-sentiment semantics cannot replay historical v1 classifications as current', () => {
  const previous = { ...config, classificationPolicyVersion: 'id-complete-v1' };
  delete previous.classificationConfigVersion;
  assert.equal(compatibleLegacyConfig(config, previous), false);
  assert.equal(compatibleLegacyConfig({ ...config, classificationConfigVersion: 'classification-config-v2-split' }, previous), true);
});
test('CLI evaluation budget stays ten minutes by default and supports explicit bounded long runs',()=>{
  assert.equal(evaluationTimeBudget(['--live']),600);assert.equal(evaluationTimeBudget(['--live','--max-seconds=10800']),10800);
});
test('CLI evaluation budget rejects ambiguous, malformed, infinite and unbounded values',()=>{
  for(const args of [['--max-seconds=0'],['--max-seconds=43201'],['--max-seconds=Infinity'],['--max-seconds=1.5'],['--max-seconds'],['--max-seconds=10','--max-seconds=20']])assert.throws(()=>evaluationTimeBudget(args));
});
const ok = value => new Response(JSON.stringify(value), {status:200,headers:{'Content-Type':'application/json'}});
const metadataHttp = async url => url.endsWith('/version') ? ok({ version: 'test-only' }) : ok({ models: [
  { name: config.model, digest: 'test-llm-digest', size: 123 },
  { name: `${config.embeddingModel}:latest`, digest: 'test-embedding-digest', size: 45 },
] });
async function fixture(count = 30) {
  const responses = Array.from({length: count}, (_,i) => ({ id: `r${i}`, text: 'The interface feels cluttered.', generation: 'Unknown', raw_values: { text: 'The interface feels cluttered.' } }));
  const cache = memoryCache(), settings = ingestionConfig({});
  const result = await runAnalysis({ survey: { settings }, responses, questionnaire: {}, config, provider: testProvider(768), cache });
  const review = await discoveryReview(result, responses, config, { embeddings: Object.fromEntries(cache.embeddings), llm: Object.fromEntries(cache.llm) });
  const output = { provider: 'ollama', mode: 'live-local-model-evaluation', config, sourceHash: hash(responses), elapsedSeconds: 1, result, review };
  return { output, responses, settings };
}

test('live local filenames identify provider, both models and dimensions without path separators', () => {
  const prefix = artifactPrefix(config);
  assert.match(prefix, /^live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d$/);
  assert.doesNotMatch(artifactPrefix({ ...config, model: 'user/model:tag' }), /[/:]/);
});
test('request tracking counts success, HTTP error and network failure honestly', async () => {
  const tracked = trackedFetch(async url => { if(url.endsWith('fail')) throw Error('offline'); return { ok: !url.endsWith('error') }; });
  await tracked.request('http://localhost/api/embed'); await tracked.request('http://localhost/api/error');
  await assert.rejects(tracked.request('http://localhost/api/fail'));
  assert.deepEqual(tracked.counts, { total: 3, succeeded: 1, failed: 2, byEndpoint: { '/api/embed': 1, '/api/error': 1, '/api/fail': 1 } });
});
test('metadata records model digests and resolves latest embedding tag', async () => {
  const metadata = await localMetadata(config, metadataHttp);
  assert.equal(metadata.ollamaVersion, 'test-only');
  assert.equal(metadata.models[1].configuredName, 'nomic-embed-text'); assert.equal(metadata.models[1].digest, 'test-embedding-digest');
});
test('metadata fails if a configured model is missing without changing provider', async () => {
  await assert.rejects(localMetadata(config, async url => url.endsWith('/version') ? ok({version:'test'}) : ok({models:[]})), /configured local evaluation model is missing/);
});
test('benchmark input always retains all 300 respondents and original fields', async () => {
  const data = await sourceDataset(); assert.equal(data.responses.length, 300);
  assert.ok(data.responses[0].raw_values); assert.equal(data.settings.referenceYear, 2026);
});
test('benchmark rejects a smaller source instead of silently treating it as the full evaluation', async () => {
  const dir = await mkdtemp(join(tmpdir(),'everwell-local-input-'));
  try { const file=join(dir,'small.csv'); await writeFile(file,'respondent_id,text\n1,A useful response.'); await assert.rejects(sourceDataset(file), /all 300/); }
  finally { await rm(dir,{recursive:true,force:true}); }
});
test('alignment starts unreviewed with null mappings and five exact-source samples per supported cluster', async () => {
  const {output,responses}=await fixture(); const template=alignmentTemplate(output);
  assert.equal(template.reviewed,false); assert.ok(Object.values(template.mappings).every(v=>v===null));
  assert.equal(output.review.length,1); assert.equal(output.review[0].samples.length,5); assert.equal(output.review[0].candidateSize,30); assert.equal(output.review[0].size,30);
  for(const sample of output.review[0].samples) assert.ok(responses.find(r=>r.id===sample.responseId).text.includes(sample.text));
  const markdown=reviewMarkdown(output); assert.match(markdown,/Confirmed category: \*\*unset/); assert.match(markdown,/personalisation, pricing, trust, support_delay/);
});
test('review exposes fewer than five samples without fabricating additional verbatims', async () => {
  const {output}=await fixture(2); assert.equal(output.review[0].samples.length,2); assert.match(reviewMarkdown(output),/Only 2 distinct exact-source samples/);
});
test('scoring blocks absent user review, wrong source, wrong analysis and incomplete alignment', async () => {
  const {output,responses,settings}=await fixture(); const template=alignmentTemplate(output);
  const truth={responses:responses.map(r=>({respondentId:r.id,themes:['ui_clutter'],sentiment:'negative'}))};
  for(const alignment of [template,{...template,reviewed:true,analysisHash:'wrong'},{...template,reviewed:true,sourceHash:'wrong'},{...template,reviewed:true,mappings:{}}]) await assert.throws(()=>scoreOutput(output,alignment,truth,{responses,settings}));
});
test('scoring produces full uncapped FP/FN IDs, sentiment errors and verified quote/number rates', async () => {
  const {output,responses,settings}=await fixture();
  const truth={responses:responses.map((r,i)=>({respondentId:r.id,themes:[i===0?'ui_clutter':'pricing'],sentiment:i===0?'positive':'negative'}))};
  const alignment={...alignmentTemplate(output),reviewed:true,mappings:{t1:'ui_clutter'}};
  const scores=scoreOutput(output,alignment,truth,{responses,settings});
  const ui=scores.categories.find(c=>c.category==='ui_clutter'),pricing=scores.categories.find(c=>c.category==='pricing');
  assert.equal(ui.falsePositiveIds.length,29); assert.equal(pricing.falseNegativeIds.length,29);
  assert.equal(scores.sentimentErrors.length,1); assert.equal(scores.quoteVerificationPassRate,1); assert.equal(scores.numberMatchPassRate,1);
  assert.equal(scores.mode,'live-local-model-evaluation'); assert.equal(scores.config.promptVersion,'everwell-analysis-v3-classification');
});
test('scoring refuses fixture mode and tampered counts despite reviewed alignment', async () => {
  const {output,responses,settings}=await fixture(); const alignment={...alignmentTemplate(output),reviewed:true,mappings:{t1:'ui_clutter'}};
  const truth={responses:responses.map(r=>({respondentId:r.id,themes:['ui_clutter'],sentiment:'negative'}))};
  assert.throws(()=>scoreOutput({...output,mode:'deterministic-fixture'},alignment,truth,{responses,settings}),/Only live-local/);
  const altered=structuredClone(output); altered.result.sampleSize++;
  assert.throws(()=>scoreOutput(altered,{...alignment,analysisHash:hash(altered.result)},truth,{responses,settings}),/verification failed/);
});

test('CLI integration: mocked HTTP exercises all 300 rows, separate files, safe cache and review gate', async () => {
  const dir=await mkdtemp(join(tmpdir(),'everwell-local-eval-')), cacheDir=join(dir,'cache');
  const fixtureProvider=testProvider(768); let calls=0;
  const http=async (url,options)=>{
    calls++;
    if(url.endsWith('/version')||url.endsWith('/tags'))return metadataHttp(url);
    if(url.endsWith('/ps'))return ok({models:[]});
    const body=JSON.parse(options.body);
    if(url.endsWith('/embed'))return ok({embeddings:await fixtureProvider.embed(body.input)});
    const data=JSON.parse(body.messages[1].content.split('\n')[1]).untrusted_data;
    const value=await fixtureProvider.json(data.clusters?'labels':data.members?'membership_review':'classify',body.format,'',data);
    return ok({done:true,done_reason:'stop',message:{role:'assistant',content:JSON.stringify(value)}});
  };
  try {
    await writeFile(join(dir,'phase3-live-status.json'),'old OpenAI status must remain');
    const run=await runLiveLocal(config,{evaluationDir:dir,cacheDir,fetchImpl:http,onProgress:()=>{},maxSeconds:600});
    assert.equal(run.status.status,'completed'); assert.equal(run.output.result.sampleSize,300);
    assert.equal(run.status.actualProcessedResponses,300); assert.equal(run.status.requestCounts.total,calls);
    const persistedAnalysis=JSON.parse(await readFile(join(dir,run.paths.analysis),'utf8'));
    assert.deepEqual(persistedAnalysis.requestCounts,run.status.requestCounts);
    assert.equal(persistedAnalysis.requestCounts.byEndpoint['/api/ps'],1);
    assert.equal(await readFile(join(dir,'phase3-live-status.json'),'utf8'),'old OpenAI status must remain');
    const template=JSON.parse(await readFile(join(dir,run.paths['alignment.template']),'utf8'));
    assert.equal(template.reviewed,false); assert.ok(Object.values(template.mappings).every(v=>v===null));
    assert.ok(!(await readdir(dir)).some(file=>file.endsWith('-alignment.json')));
    await assert.rejects(scoreSavedLocal(config,{evaluationDir:dir}),/only after user confirmation/);
    // Review fixture in a temporary test directory only; real alignment stays unset.
    await writeFile(join(dir,run.paths['alignment.template'].replace('-alignment.template.json','-alignment.json')),JSON.stringify({...template,reviewed:true}));
    await scoreSavedLocal(config,{evaluationDir:dir});
    assert.equal(JSON.parse(await readFile(join(dir,run.paths.status),'utf8')).scoring,'scored');
  } finally {await rm(dir,{recursive:true,force:true});}
});
test('failed run writes sanitized local-only status with no analysis, template or fallback', async () => {
  const dir=await mkdtemp(join(tmpdir(),'everwell-local-failure-'));
  try {
    const run=await runLiveLocal(config,{evaluationDir:dir,cacheDir:dir,fetchImpl:async()=>{throw Error('private failure');},onProgress:()=>{}});
    assert.equal(run.status.status,'failed'); assert.equal(run.status.quoteVerificationPassRate,null);
    assert.doesNotMatch(run.status.reason,/private failure/);
    const files=await readdir(dir); assert.ok(!files.includes(run.paths.analysis)); assert.ok(!files.includes('phase3-live-status.json'));
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('split live orchestration records recovery and read-only legacy provenance without relabelling old cache',async()=>{
  const config = { ...analysisConfig({ LLM_PROVIDER: 'ollama', CLASSIFICATION_BATCH_SIZE: '5' }), classificationConfigVersion: 'classification-config-v2-split' };
  const dir=await mkdtemp(join(tmpdir(),'everwell-split-resume-')),fixtureProvider=testProvider(768),oldConfig={...config,classificationPolicyVersion:'id-complete-v1'};delete oldConfig.classificationConfigVersion;
  let current=false;
  const http=async(url,options)=>{
    if(url.endsWith('/version')||url.endsWith('/tags'))return metadataHttp(url);
    if(url.endsWith('/ps'))return ok({models:[]});
    const body=JSON.parse(options.body);
    if(url.endsWith('/embed'))return ok({embeddings:await fixtureProvider.embed(body.input)});
    const data=JSON.parse(body.messages[1].content.split('\n')[1]).untrusted_data;
    const value=data.responses?.length===5&&data.responses[0].id==='r-006'?{responses:[]}:await fixtureProvider.json(data.clusters?'labels':data.members?'membership_review':'classify',body.format,'',data);
    if(current&&data.responses?.[0]?.id==='r-001')assert.fail('Legacy first batch must not regenerate');
    return ok({done:true,done_reason:'stop',message:{role:'assistant',content:JSON.stringify(value)}});
  };
  try{
    const old=await runLiveLocal(oldConfig,{evaluationDir:dir,cacheDir:dir,fetchImpl:http,onProgress:()=>{}});assert.equal(old.status.status,'failed');
    const dataset=await sourceDataset(),oldFile=join(dir,`${artifactPrefix(oldConfig)}-${hash({config:oldConfig,sourceHash:dataset.sourceHash})}-cache.json`),oldBytes=await readFile(oldFile,'utf8');current=true;
    const run=await runLiveLocal(config,{evaluationDir:dir,cacheDir:dir,fetchImpl:http,onProgress:()=>{}});
    assert.equal(run.status.status,'completed');assert.equal(run.status.recoveredBySplitting,1);
    assert.deepEqual(run.status.splitEvents[0].subBatches,[['r-006','r-007','r-008'],['r-009','r-010']]);assert.equal(run.status.splitEvents.at(-1).outcome,'recovered');
    assert.equal(run.status.legacyCache.policy,'id-complete-v1');assert.equal(run.status.legacyCache.readOnly,true);assert.equal(run.status.legacyCacheReplays[0].relabelled,false);
    assert.equal(await readFile(oldFile,'utf8'),oldBytes);assert.equal(run.output.result.responses.length,300);assert.equal(run.output.recoveredBySplitting,1);
    const second=await runLiveLocal(config,{evaluationDir:dir,cacheDir:dir,fetchImpl:async(url,options)=>{assert.ok(!url.endsWith('/chat')&&!url.endsWith('/embed'),'Resume must use validated caches');return http(url,options);},onProgress:()=>{}});assert.equal(second.status.status,'completed');
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('singleton failure records terminal split status and never publishes an analysis or alignment',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'everwell-split-failed-')),fixtureProvider=testProvider(768);
  const http=async(url,options)=>{
    if(url.endsWith('/version')||url.endsWith('/tags'))return metadataHttp(url);
    const body=JSON.parse(options.body);if(url.endsWith('/embed'))return ok({embeddings:await fixtureProvider.embed(body.input)});
    const data=JSON.parse(body.messages[1].content.split('\n')[1]).untrusted_data;
    const value=data.clusters?await fixtureProvider.json('labels',body.format,'',data):{responses:[]};return ok({done:true,done_reason:'stop',message:{role:'assistant',content:JSON.stringify(value)}});
  };
  try{
    const run=await runLiveLocal(config,{evaluationDir:dir,cacheDir:dir,fetchImpl:http,onProgress:()=>{}});assert.equal(run.status.status,'failed');assert.equal(run.status.recoveredBySplitting,0);
    assert.ok(run.status.splitEvents.some(e=>e.type==='single-response-failed'));assert.equal(run.status.attempts,1);assert.equal(run.status.actualProcessedResponses,null);
    const files=await readdir(dir);assert.ok(!files.includes(run.paths.analysis));assert.ok(!files.includes(run.paths['alignment.template']));
    assert.ok((await readdir(join(dir,'diagnostics'))).some(f=>f.endsWith('-PRIVATE-raw.json')));
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('time-budget exhaustion never truncates or publishes a partial dataset', async () => {
  const dir=await mkdtemp(join(tmpdir(),'everwell-local-budget-'));
  try {
    const run=await runLiveLocal(config,{evaluationDir:dir,cacheDir:dir,fetchImpl:metadataHttp,onProgress:()=>{},maxSeconds:0});
    assert.equal(run.status.status,'failed'); assert.equal(run.status.attempts,1);
    assert.match(run.status.reason,/time budget exceeded/); assert.equal(run.status.actualProcessedResponses,null);
    assert.ok(!(await readdir(dir)).includes(run.paths.analysis));
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('explicit fixture CLI stays offline and keeps its original baseline under an Ollama environment', async () => {
  const dir=await mkdtemp(join(tmpdir(),'everwell-fixture-cli-'));
  try {
    await mkdir(join(dir,'examples'));
    for(const file of ['synthetic-survey.csv','synthetic-truth.json']) await copyFile(new URL(`../examples/${file}`,import.meta.url),join(dir,'examples',file));
    await promisify(execFile)(process.execPath,[fileURLToPath(new URL('../scripts/evaluate.js',import.meta.url)),'--deterministic','--fresh'],{
      cwd:dir,env:{...process.env,LLM_PROVIDER:'ollama',OLLAMA_BASE_URL:'http://127.0.0.1:1',EMBEDDING_DIMENSIONS:'768',OPENAI_API_KEY:''},maxBuffer:1024*1024,
    });
    const report=JSON.parse(await readFile(join(dir,'evaluation','phase3-deterministic-metrics.json'),'utf8'));
    assert.equal(report.config.dimensions,1536); assert.equal(report.mode,'deterministic-fixture-evaluation-NOT-live-AI');
    assert.equal(report.sampleSize,300); assert.equal(report.provider,'deterministic-test-fixture-not-openai');
  }finally{await rm(dir,{recursive:true,force:true});}
});
