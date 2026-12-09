import 'dotenv/config';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {dirname} from 'node:path';
import {analysisConfig} from '../src/analysis/config.js';
import {analysisSafety} from '../src/analysis/engine.js';
import {classifyResponseInputs} from '../src/analysis/classify-responses.js';
import {finalizeClassifications} from '../src/analysis/finalize-classifications.js';
import {createAnalysisProvider} from '../src/analysis/provider.js';
import {buildUnits} from '../src/analysis/units.js';
import {validateLabels} from '../src/analysis/schemas.js';
import {hash} from '../src/analysis/util.js';
import {artifactPrefix,sourceDataset,trackedFetch,localMetadata,hardware,scoreOutput} from './lib/live-local-evaluation.js';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const config=analysisConfig();if(config.provider!=='ollama')throw Error('LLM_PROVIDER=ollama required; no fallback');
const manifestArgument=process.argv.find(a=>a.startsWith('--manifest='));
const prefix=artifactPrefix(config),manifestPath=manifestArgument?manifestArgument.slice('--manifest='.length):`evaluation/comparison-batched-llm/${prefix}-latest.json`,dir=dirname(manifestPath),manifest=await json(manifestPath),discovery=await json(manifest.statusFile),template=await json(manifest.alignmentFile),data=await sourceDataset();
const review=await json(manifest.alignmentFile.replace('-alignment.template.json','-alignment.confirmed.json'));
if(review.reviewed!==true||review.clusterFingerprint!==template.clusterFingerprint||review.sourceHash!==data.sourceHash||template.sourceHash!==data.sourceHash)throw Error('Exact user-confirmed discovery mapping required');
if(hash(discovery.classificationConfig)!==hash(config))throw Error('Classifier configuration must exactly match baseline');
const labels=template.clusters.map(({id,label,description})=>({id,label,description,keep:true}));
validateLabels({themes:labels},labels.map(({id})=>({id})),{promptVersion:config.labelPromptVersion});
if(labels.some(t=>!Object.hasOwn(review.mappings,t.id)))throw Error('Review must cover all discovered groups');
const inputs=data.responses.map(source=>({id:source.id,text:source.text.slice(0,config.maxResponseChars),candidates:labels.map(t=>t.id)}));
await mkdir('tmp',{recursive:true});
const start=performance.now(),startedAt=new Date().toISOString(),stem=`${dir}/${prefix}-${startedAt.replaceAll(/[^0-9TZ]/g,'')}-classified`,tracked=trackedFetch();
let priorValid=null;
if(manifest.classificationStatusFile){const old=await json(manifest.classificationStatusFile);if(old.status==='failed'&&old.reason?.startsWith('Six-hour budget exceeded')&&old.sourceHash===data.sourceHash&&old.clusterFingerprint===template.clusterFingerprint&&hash(old.config)===hash(config))priorValid={...old,file:manifest.classificationStatusFile};}
const cacheFile=`tmp/${prefix}-D-classification-${hash({config,source:data.sourceHash,clusters:template.clusterFingerprint,inputContract:'baseline-id-text-candidates-v1'})}.json`;
let cacheData={};if(!process.argv.includes('--fresh')){try{cacheData=await json(cacheFile);}catch(e){if(e.code!=='ENOENT')throw e;}}
const status={status:'running',mode:'LIVE-ALTERNATIVE-CLASSIFICATION-AND-SCORING',startedAt,config,hardware:hardware(),sourceHash:data.sourceHash,clusterFingerprint:template.clusterFingerprint,sampleSize:300,requestCounts:tracked.counts,attempts:[],splits:[],cacheHits:0,discoveryStatusFile:manifest.statusFile,reviewedEvidenceFalsePositives:{support_delay:['r-087']},scoring:'not_available'};
const save=async()=>{status.elapsedSeconds=(performance.now()-start)/1000;status.cumulativeClassificationSeconds=(priorValid?.cumulativeClassificationSeconds??priorValid?.elapsedSeconds??0)+status.elapsedSeconds;
  const prior=priorValid?.cumulativeClassificationRequestCounts||priorValid?.requestCounts;
  status.cumulativeClassificationRequestCounts=prior?{total:prior.total+tracked.counts.total,succeeded:prior.succeeded+tracked.counts.succeeded,failed:prior.failed+tracked.counts.failed,byEndpoint:Object.fromEntries([...new Set([...Object.keys(prior.byEndpoint),...Object.keys(tracked.counts.byEndpoint)])].map(k=>[k,(prior.byEndpoint[k]||0)+(tracked.counts.byEndpoint[k]||0)]))}:tracked.counts;
  if(priorValid)status.resumedFromClassificationStatusFile=priorValid.file;await writeFile(stem+'-status.json',JSON.stringify(status,null,2)+'\n');};await save();
Object.assign(manifest,{classificationStatusFile:stem+'-status.json',classifiedAnalysisFile:stem+'-analysis.json',classifiedMetricsFile:stem+'-metrics.json'});await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
const cache={getLlm:async key=>{if(cacheData[key])status.cacheHits++;return cacheData[key];},putLlm:async(key,value)=>{cacheData[key]=value;await writeFile(cacheFile+'.next',JSON.stringify(cacheData));await rename(cacheFile+'.next',cacheFile);}};
try{
  Object.assign(status,await localMetadata(config,tracked.request));if(status.models.some(m=>discovery.models.find(old=>old.configuredName===m.configuredName)?.digest!==m.digest))throw Error('Model digest changed since discovery');await save();
  const provider=createAnalysisProvider(config,{fetchImpl:tracked.request});
  const classified=await classifyResponseInputs({inputs,responses:data.responses,labels,questionnaire:{},config,provider,cache,safety:analysisSafety,
    checkpoint:async(stage,progress)=>{status.stage=stage;status.progress=progress;await save();console.log(`${stage}: ${progress}% (${status.elapsedSeconds.toFixed(1)}s, ${tracked.counts.total} HTTP)`);if(status.elapsedSeconds>86400)throw Error('24-hour budget exceeded; no partial analysis published');},
    classificationAttempt:async event=>{status.attempts.push(event);await save();},classificationSplit:async event=>{status.splits.push(event);await save();}});
  const {units,...unitDiagnostics}=buildUnits(data.responses,config);
  const result=finalizeClassifications({responses:data.responses,labels,classifications:classified.classifications,settings:data.settings,config,diagnostics:{...unitDiagnostics,unitCount:units.length,discoveredClusters:labels.length,keptLabels:labels.length,llmCacheHits:classified.llmCacheHits,discoveryAlgorithm:'batched-llm-themes-v1'}});
  await save();
  const output={provider:'ollama',mode:'live-local-model-evaluation',config,sourceHash:data.sourceHash,result,generatedAt:new Date().toISOString(),elapsedSeconds:status.cumulativeClassificationSeconds,requestCounts:status.cumulativeClassificationRequestCounts,
    actualDiscoveryMethod:'Batched LLM extraction plus merge; no embedding discovery used.',legacyMethodNotice:'result.method is the fixed legacy backend verification label; actual discovery method is recorded here and in diagnostics.',provenance:{discoveryStatusFile:manifest.statusFile,confirmedReview:review,independentFreshClassification:process.argv.includes('--fresh')}};
  const alignment={...review,analysisHash:hash(result),mappings:Object.fromEntries(result.themes.map(t=>[t.id,review.mappings[t.id]]))};
  const truth=await json('examples/synthetic-truth.json');
  const metrics=scoreOutput(output,alignment,truth,data);
  metrics.discoveryEvidenceFalsePositiveIds={support_delay:['r-087']};
  metrics.r087Classification={themeIds:result.responses.find(r=>r.id==='r-087').themes.map(t=>t.id),isSupportFalsePositive:metrics.categories.find(c=>c.category==='support_delay').falsePositiveIds.includes('r-087'),note:'No membership forced from proposal evidence. The confirmed discovery-evidence false positive remains recorded separately.'};
  metrics.pipelineTiming={classificationSeconds:output.elapsedSeconds,discoveryExecutionSeconds:discovery.totalExecutionSeconds,discoveryWallClockSeconds:discovery.wallClockSinceFirstAttemptSeconds,totalExecutionSeconds:discovery.totalExecutionSeconds+output.elapsedSeconds,totalWorkWallClockSeconds:discovery.wallClockSinceFirstAttemptSeconds+output.elapsedSeconds,reviewWaitingTimeExcluded:true};
  const earlier=discovery.cumulativeRequestCounts||discovery.requestCounts;metrics.pipelineRequests={total:earlier.total+status.cumulativeClassificationRequestCounts.total,discovery:earlier,classification:status.cumulativeClassificationRequestCounts};
  await writeFile(stem+'-analysis.json',JSON.stringify(output,null,2)+'\n');await writeFile(stem+'-alignment.json',JSON.stringify(alignment,null,2)+'\n');await writeFile(stem+'-metrics.json',JSON.stringify(metrics,null,2)+'\n');
  status.status='completed';status.scoring='scored';status.actualProcessedResponses=300;await save();console.log(JSON.stringify({status:status.status,file:stem+'-metrics.json',sentimentAccuracy:metrics.sentimentAccuracy,categories:metrics.categories,r087:metrics.r087Classification}));
}catch(e){status.status='failed';status.reason=e.message;status.failedResponseIds=e.failedResponseIds||null;await save();throw e;}
