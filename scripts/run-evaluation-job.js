import 'dotenv/config';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import ejs from 'ejs';
import {analysisConfig} from '../src/analysis/config.js';
import {runAnalysis} from '../src/analysis/engine.js';
import {createAnalysisProvider} from '../src/analysis/provider.js';
import {verifyAnalysisResult} from '../src/verification/analysis.js';
import {readCsv} from '../src/ingestion/csv.js';
import {validateDataset} from '../src/ingestion/validate.js';
import {ingestionConfig} from '../src/ingestion/config.js';
import {artifactPrefix,sourceDataset,trackedFetch,localMetadata,hardware,scoreOutput} from './lib/live-local-evaluation.js';
import {loadExperimentContext} from './lib/targeted-experiments.js';
import {convertUciAmazon} from './lib/uci-amazon-import.js';
import {hash} from '../src/analysis/util.js';
import {alignmentIdentity,selectAmazonSubset,themeDrift} from './lib/evaluation-control.js';
const option=name=>process.argv.find(a=>a.startsWith(`--${name}=`))?.slice(name.length+3);
const id=option('id'),kind=option('kind')||'repro-A';
if(!id||!/^[a-z0-9-]+$/i.test(id)||!['repro-A','amazon','timing-300','timing-1000'].includes(kind))throw Error('Use --id=<unique-id> --kind=repro-A|amazon|timing-300|timing-1000');
const config=analysisConfig();if(config.provider!=='ollama')throw Error('LLM_PROVIDER=ollama required; no fallback');
const json=async p=>JSON.parse(await readFile(p,'utf8')),dir='evaluation/jobs';await mkdir(dir,{recursive:true});await mkdir('tmp',{recursive:true});
const stem=`${dir}/${artifactPrefix(config)}-${id}`,tracked=trackedFetch(),start=performance.now();
const status={id,kind,status:'running',mode:'LIVE-EVALUATION-JOB',startedAt:new Date().toISOString(),config,hardware:hardware(),requestCounts:tracked.counts,stages:[],classificationAttempts:[],splitEvents:[],initialCacheEntries:null,independentRunCache:true,files:{status:stem+'-status.json',analysis:stem+'-analysis.json',metrics:stem+'-metrics.json'}};
const save=async()=>{status.elapsedSeconds=(performance.now()-start)/1000;await writeFile(stem+'-status.json',JSON.stringify(status,null,2)+'\n');};
let data,questionnaire={},publicLabels=null;
if(kind==='amazon'){
  let bytes;try{bytes=await readFile('examples/public/amazon_cells_labelled.txt');}catch(e){if(e.code!=='ENOENT')throw e;status.status='waiting for dataset';status.sourceFile='examples/public/amazon_cells_labelled.txt';await save();console.log(JSON.stringify(status));process.exit(0);}
  const converted=convertUciAmazon(bytes),settings={...ingestionConfig({}),referenceYear:2026},mapping={respondent_id:'respondent_id',text:'text'},validated=validateDataset(readCsv(Buffer.from(converted.csv),settings),mapping,settings);
  if(!validated.report.valid||validated.responses.length!==1000)throw Error('All 1000 public rows must validate');
  const selected=selectAmazonSubset(converted,validated.responses);
  data={sourceHash:selected.sourceHash,sourceFile:'examples/public/amazon_cells_labelled.txt',settings,responses:selected.responses.map(r=>({id:r.respondentId,text:r.text,generation:r.generation,raw_values:r.rawValues})),mapping};questionnaire=converted.report.questionnaire;publicLabels=selected.truth;
  status.importReport=converted.report;status.subset=selected.subset;status.mapping=mapping;status.questionnaire=questionnaire;
}else{
  data=await sourceDataset();
  if(kind==='timing-1000'){
    const parent=data.sourceHash;
    data={...data,responses:Array.from({length:1000},(_,i)=>{const old=data.responses[i%300],id=`timing-${String(i+1).padStart(4,'0')}`;return{...old,id,raw_values:{...old.raw_values,respondent_id:id}};})};
    data.sourceHash=hash(data.responses);data.sourceFile='explicit-synthetic-template-expansion';status.expansion={parentSourceHash:parent,policy:'Repeat the original 300-row synthetic corpus in source order with new IDs to reach exactly 1000; timing only, no quality truth.'};
    await writeFile(stem+'-input.json',JSON.stringify({sourceHash:data.sourceHash,expansion:status.expansion,responses:data.responses},null,2)+'\n');
  }
}
status.sourceHash=data.sourceHash;status.sampleSize=data.responses.length;await save();
let baselineContext=null,expectedSignature;
if(kind==='repro-A'){
  baselineContext=await loadExperimentContext();
  const labels=baselineContext.labels.filter(t=>t.keep),kept=new Set(labels.map(t=>t.id));
  const inputs=data.responses.map(r=>({id:r.id,candidates:baselineContext.clusters.filter(c=>kept.has(c.id)&&c.units.some(u=>u.responseId===r.id)).map(c=>c.id)}));
  expectedSignature=alignmentIdentity(labels,inputs);
}
const cacheFile=`tmp/${artifactPrefix(config)}-${id}-${hash({config,sourceHash:data.sourceHash})}-job-cache.json`;
let cacheData={embeddings:{},llm:{}};
try{cacheData=await json(cacheFile);}catch(e){if(e.code!=='ENOENT')throw e;}
status.initialCacheEntries={embeddings:Object.keys(cacheData.embeddings).length,llm:Object.keys(cacheData.llm).length};status.cacheScope='This unique job only; no earlier run outputs read. Resuming the same failed job may reuse its validated checkpoints.';
const persistCache=async()=>{await writeFile(cacheFile+'.next',JSON.stringify(cacheData));await rename(cacheFile+'.next',cacheFile);};
const cache={getEmbedding:async k=>cacheData.embeddings[k],putEmbedding:async(k,v)=>{cacheData.embeddings[k]=v;await persistCache();},getLlm:async k=>cacheData.llm[k],putLlm:async(k,v)=>{cacheData.llm[k]=v;await persistCache();}};
try{
  Object.assign(status,await localMetadata(config,tracked.request));
  const referenceManifest=await json(`evaluation/${artifactPrefix(config)}-latest.json`),referenceStatus=await json('evaluation/'+referenceManifest.files.status);
  if(hash(config)!==hash(referenceStatus.config)||status.models.some(m=>referenceStatus.models.find(old=>old.configuredName===m.configuredName)?.digest!==m.digest))throw Error('Model weights or configuration changed from baseline; live job refused');await save();
  const provider=createAnalysisProvider(config,{fetchImpl:tracked.request});
  let result;
  for(let attempt=1;attempt<=3;attempt++){
    status.executionAttempt=attempt;
    try{
      result=await runAnalysis({survey:{settings:data.settings},responses:data.responses,questionnaire,config,provider,cache,
        beforeClassification:async({inputs,labels,clusters})=>{
          const signature=alignmentIdentity(labels,inputs);status.discoverySignature=signature;
          if(baselineContext){
            const candidates=(themes,rows)=>themes.filter(t=>t.keep).map(t=>({...t,count:rows.filter(r=>r.candidates.includes(t.id)).length}));
            const referenceInputs=data.responses.map(r=>({candidates:baselineContext.clusters.filter(c=>baselineContext.labels.some(t=>t.id===c.id&&t.keep)&&c.units.some(u=>u.responseId===r.id)).map(c=>c.id)}));
            status.discoveryDrift=themeDrift(candidates(baselineContext.labels,referenceInputs),candidates(labels,inputs));
          }
          if(expectedSignature&&signature!==expectedSignature){
            const review={mode:'FRESH-REPRO-DISCOVERY-REQUIRES-NEW-ALIGNMENT',reviewed:false,sourceHash:data.sourceHash,config,expectedSignature,actualSignature:signature,mappings:Object.fromEntries(labels.map(t=>[t.id,null])),clusters:clusters.map(c=>({id:c.id,label:labels.find(t=>t.id===c.id)?.label||'Excluded content',candidateSize:new Set(c.units.map(u=>u.responseId)).size,samples:[...new Map(c.units.map(u=>[u.responseId,{responseId:u.responseId,text:u.text}])).values()].slice(0,5)}))};
            status.reviewFile=stem+'-alignment.template.json';await writeFile(status.reviewFile,JSON.stringify(review,null,2)+'\n');const e=new Error('New discovery signature requires user alignment; no classification performed');e.needsAlignment=true;throw e;
          }
        },
        checkpoint:async(stage,progress)=>{status.stage=stage;status.progress=progress;status.stages.push({stage,progress,at:new Date().toISOString()});await save();console.log(`${id}: ${stage} ${progress}% (${status.elapsedSeconds.toFixed(1)}s, ${tracked.counts.total} HTTP)`);if(status.elapsedSeconds>86400)throw Error('24-hour job budget exceeded; no source truncation or partial result publication');},
        labelAttempt:async event=>{(status.labelAttempts||=[]).push(event);await save();},classificationAttempt:async event=>{status.classificationAttempts.push(event);await save();},classificationSplit:async event=>{status.splitEvents.push(event);await save();}});
      break;
    }catch(e){(status.rejectedExecutions||=[]).push({attempt,reason:e.message});await save();if(e.needsAlignment||!e.retryable||attempt===3)throw e;}
  }
  const verification=verifyAnalysisResult(result,data.responses,data.settings,config);
  const output={mode:'live-local-model-evaluation',provider:'ollama',generatedAt:new Date().toISOString(),config,sourceHash:data.sourceHash,elapsedSeconds:(performance.now()-start)/1000,result,verification,requestCounts:tracked.counts,kind,jobId:id};
  let metrics;
  if(kind==='repro-A'){
    const alignment={...baselineContext.alignment,analysisHash:hash(result),mappings:Object.fromEntries(result.themes.map(t=>[t.id,baselineContext.alignment.mappings[t.id]])),confirmation:'Inherited only after exact labels and response-candidate signature matched the confirmed baseline.'};
    metrics=scoreOutput(output,alignment,await json('examples/synthetic-truth.json'),data);
    status.themeDrift=themeDrift(baselineContext.output.result.themes,result.themes);
    metrics.themeDrift=status.themeDrift;
    metrics.reproducibility={approach:'A',targetRuns:2,temperature:config.ollamaOptions.temperature,seed:config.ollamaOptions.seed,initialCacheEntries:status.initialCacheEntries,cacheFile};
  }else if(kind==='amazon'){
    const byId=new Map(publicLabels.map(r=>[r.respondentId,r]));
    if(data.responses.some(r=>r.raw_values.text!==byId.get(r.id)?.text))throw Error('Public label/source linkage mismatch');
    const errors=result.responses.filter(r=>r.sentiment!==byId.get(r.id).sentiment).map(r=>({respondentId:r.id,expected:byId.get(r.id).sentiment,predicted:r.sentiment}));
    const analysis={id,status:'completed',result,created_at:new Date(status.startedAt),questionnaire_version:'SYNTHETIC'},html=await ejs.renderFile('src/views/results.ejs',{analysis,bundle:{analysis,result,survey:{filename:'amazon_cells_labelled.txt',mapping:data.mapping},recommendation:null,recommendationRuns:[]},user:{role:'viewer',email:'evaluation@example.invalid'},csrfToken:'evaluation',currentPath:'/analyses/'+id+'/results'});
    await writeFile(stem+'-results.html',html);
    const confusion={positive:{positive:0,negative:0,neutral:0},negative:{positive:0,negative:0,neutral:0}};for(const r of result.responses)confusion[byId.get(r.id).sentiment][r.sentiment]++;
    if(result.sampleSize!==300||result.responses.length!==300)throw Error('Exactly the documented 300 Amazon respondents must complete before publication');
    metrics={mode:'LIVE-UCI-AMAZON-EVALUATION',sampleSize:300,subset:status.subset,sentimentAccuracy:(300-errors.length)/300,errors,confusion,verification,quoteVerificationPassRate:verification.quotePassRate,numberMatchPassRate:verification.numericalPassRate,themePrecisionRecall:null,
      noAge:{segmentViewUnavailable:html.includes('data-segments-unavailable'),generationTableRendered:html.includes('<th>Generation</th>'),knownAgeRespondents:data.responses.filter(r=>r.generation!=='Unknown').length},questionnaire,importReport:status.importReport,
      limitations:['Documented first-300-row subset in original source order; not shuffled, balanced or representative of all 1000 rows.','Short selected sentences; binary labels, no neutral truth class.','No demographics; no inferred ages or segments.','Themes are qualitative only; no theme precision/recall is defined.','Short-response policy remains unchanged and can produce neutral/irrelevant outputs for legitimate short reviews.'],whatBroke:[...(!html.includes('data-segments-unavailable')?['No-segment unavailable notice missing.']:[]),...(html.includes('<th>Generation</th>')?['Generation table rendered despite no age mapping.']:[]),...((status.rejectedExecutions||[]).map(r=>`Execution ${r.attempt} rejected before recovery: ${r.reason}`)),...((status.classificationAttempts||[]).filter(r=>r.accepted===false).map(r=>`Guarded classification attempt rejected: ${r.reason||'see status artifact'}`))],qualitativeThemes:result.themes.map(t=>({id:t.id,label:t.label,count:t.count,samples:t.quotes}))};
  }else metrics={mode:'LIVE-FULL-PIPELINE-TIMING-NOT-QUALITY-SCORING',sampleSize:result.sampleSize,elapsedSeconds:output.elapsedSeconds,requestCounts:tracked.counts,verification,expansion:status.expansion||null};
  await writeFile(stem+'-analysis.json',JSON.stringify(output,null,2)+'\n');await writeFile(stem+'-metrics.json',JSON.stringify(metrics,null,2)+'\n');status.status='completed';status.actualProcessedResponses=result.sampleSize;status.verification=verification;await save();console.log(JSON.stringify({id,status:status.status,file:stem+'-metrics.json'}));
}catch(e){status.status=e.needsAlignment?'awaiting-new-alignment':'failed';status.reason=e.message;status.failedResponseIds=e.failedResponseIds||null;await save();throw e;}
