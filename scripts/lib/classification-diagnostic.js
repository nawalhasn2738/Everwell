import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {sourceDataset,trackedFetch,localMetadata,hardware,artifactPrefix} from './live-local-evaluation.js';
import {runAnalysis} from '../../src/analysis/engine.js';
import {createAnalysisProvider} from '../../src/analysis/provider.js';
import {validateClassifications} from '../../src/analysis/schemas.js';
import {hash} from '../../src/analysis/util.js';
import {publicMessage} from '../../src/security/errors.js';
import {quoteExists} from '../../src/verification/quotes.js';
import {prepareQuoteDiagnosticRequest,quoteCopyPromptVersion} from './quote-copy-variant.js';

export function coverageTrace(value,inputs){
  const expected=inputs.map(r=>r.id),returned=Array.isArray(value?.responses)?value.responses.map(r=>r?.id??null):[];
  return {expected,returned,missing:expected.filter(id=>!returned.includes(id)),extra:returned.filter(id=>!expected.includes(id)),
    duplicates:[...new Set(returned.filter((id,i)=>returned.indexOf(id)!==i))]};
}
export function evidenceTrace(value,sources){
  return (Array.isArray(value?.responses)?value.responses:[]).flatMap(row=>(Array.isArray(row?.themes)?row.themes:[]).map(theme=>{
    const source=sources.find(r=>r.id===row.id),quote=theme?.evidence;
    const fields=source?.raw_values||source?.rawValues||{};
    const originalFieldsContaining=typeof quote==='string'?Object.entries(fields).filter(([,v])=>typeof v==='string'&&v.includes(quote)).map(([key])=>key):[];
    const matchesOtherRespondents=typeof quote==='string'?sources.filter(r=>r.id!==row.id&&quoteExists(quote,r)).map(r=>r.id):[];
    return {responseId:row.id,themeId:theme?.id,rawQuote:quote,verified:quoteExists(quote,source),
      inCleanedText:typeof quote==='string'&&!!source?.text.includes(quote),originalFieldsContaining,matchesOtherRespondents,
      originalFields:Object.fromEntries(['text','likes','dislikes'].filter(k=>typeof fields[k]==='string').map(k=>[k,fields[k]]))};
  }));
}
export function classificationExperiment(r){
  if(!['diagnostic-completed','diagnostic-failed'].includes(r.status)||!r.calls?.length)return null;
  return {mode:'live-local-private-diagnostic-NOT-BENCHMARK',sourceHash:r.sourceHash,startedAt:r.startedAt,config:r.config,hardware:r.hardware,metadata:r.metadata,
    promptVersion:r.promptVariant?.promptVersion||r.config.promptVersion,
    testedBatchSize:r.calls[0]?.data?.responses?.length||r.calls[0]?.coverage?.expected?.length||r.config.classificationBatchSize,
    originalBatchIds:r.calls[0]?.originalBatchIds||r.calls[0]?.coverage?.expected,
    change:r.promptVariant?.name==='owner-copy'?'Same-ID quote ownership, original fields and literal sarcasm instructions (diagnostic only)':r.promptVariant?.batchLimit?'Explicit smaller subset of the failed batch (diagnostic only)':r.config.promptVersion==='everwell-analysis-v2-labels'?'Original classification prompt; longer diagnostic timeout':'ID-constrained request schema, per-ID checklist, no-deduplication instruction and bounded feedback',
    outcome:r.calls.some(c=>c.accepted)?'Diagnostic batch passed unchanged coverage/evidence guards':r.status==='diagnostic-failed'?'Diagnostic failed; no accepted output':'Rejected',
    rejections:r.calls.filter(c=>!c.accepted).map(c=>c.rejection),elapsedSeconds:r.elapsedSeconds,requestCounts:r.requestCounts,
    submittedIds:r.calls[0]?.coverage?.expected||r.calls[0]?.data?.responses.map(x=>x.id),returnedIds:r.calls.at(-1)?.coverage?.returned||null};
}
class DiagnosticStop extends Error{}
export async function runClassificationDiagnostic(config,{directory='evaluation/diagnostics',cacheConfig=config,fetchImpl=fetch,log=console.log,variant='baseline',batchLimit}={}){
  if(config.provider!=='ollama')throw Error('Diagnostic requires local Ollama');
  const dataset=await sourceDataset(),start=performance.now(),startedAt=new Date().toISOString();
  await mkdir(directory,{recursive:true});
  const variantSuffix=variant!=='baseline'||batchLimit?`${variant}-limit${batchLimit||config.classificationBatchSize}-`:'';
  const file=join(directory,`DIAGNOSTIC-ONLY-ollama-${config.model.replaceAll(/[^a-zA-Z0-9.-]/g,'_')}-classification-batch${config.classificationBatchSize}-${variantSuffix}${startedAt.replaceAll(/[^0-9TZ]/g,'')}.json`);
  const tracked=trackedFetch(fetchImpl);
  const report={mode:'PRIVATE-CLASSIFICATION-DIAGNOSTIC-NOT-BENCHMARK',publication:'FORBIDDEN: raw output is never an application result',startedAt,config,hardware:hardware(),sourceHash:dataset.sourceHash,
    scope:'First uncached classification batch of the unchanged 300-row source; no complete analysis or benchmark scores',
    promptVariant:{name:variant,promptVersion:variant==='owner-copy'?quoteCopyPromptVersion:config.promptVersion,batchLimit:batchLimit??null},calls:[],requestCounts:tracked.counts};
  const save=async()=>{report.elapsedSeconds=(performance.now()-start)/1000;await writeFile(file,JSON.stringify(report,null,2)+'\n');};
  await save();
  try{
    report.metadata=await localMetadata(config,tracked.request);
    const cacheFile=join('tmp',`${artifactPrefix(cacheConfig)}-${hash({config:cacheConfig,sourceHash:dataset.sourceHash})}-cache.json`);
    let cacheData={embeddings:{},llm:{}};
    try{cacheData=JSON.parse(await readFile(cacheFile,'utf8'));report.cacheSource=cacheFile;}catch(error){if(error.code!=='ENOENT')throw error;}
    const cache={getEmbedding:async key=>cacheData.embeddings[key],putEmbedding:async(key,value)=>{cacheData.embeddings[key]=value;},
      getLlm:async key=>cacheData.llm[key],putLlm:async(key,value)=>{cacheData.llm[key]=value;}};
    let active;
    const base=createAnalysisProvider(config,{fetchImpl:async(url,options)=>{
      const response=await tracked.request(url,options);
      if(active&&new URL(url).pathname==='/api/chat'){
        active.httpStatus=response.status;active.rawBody=await response.clone().text();
        try{
          active.rawModelContent=JSON.parse(active.rawBody).message?.content;
          active.rawParsed=JSON.parse(active.rawModelContent);
          active.coverage=coverageTrace(active.rawParsed,active.data.responses);
          active.evidenceComparison=evidenceTrace(active.rawParsed,dataset.responses.filter(r=>active.data.responses.some(input=>input.id===r.id)));
        }catch{}
        await save();
      }
      return response;
    }});
    const provider={embed:base.embed,json:async(purpose,schema,instructions,data)=>{
      if(purpose!=='classify')return base.json(purpose,schema,instructions,data);
      const prepared=prepareQuoteDiagnosticRequest({schema,instructions,data,sources:dataset.responses,variant,limit:batchLimit});
      schema=prepared.schema;instructions=prepared.instructions;data=prepared.data;
      const call={purpose,schema,instructions,data,originalBatchIds:prepared.originalBatchIds,promptVersion:report.promptVariant.promptVersion,model:config.model};active=call;report.calls.push(call);await save();
      let providerError;
      try{
        const value=await base.json(purpose,schema,instructions,data);call.rawParsed=value;call.coverage=coverageTrace(value,data.responses);
        call.evidenceComparison=evidenceTrace(value,dataset.responses.filter(r=>data.responses.some(input=>input.id===r.id)));
        const inputs=data.responses.map(r=>({...r,source:dataset.responses.find(source=>source.id===r.id)}));
        try{validateClassifications(value,inputs);call.accepted=true;}catch(error){call.accepted=false;call.rejection=publicMessage(error);}
      }catch(error){call.accepted=false;call.rejection=publicMessage(error,'Diagnostic request failed');providerError=error;}
      await save();
      if(config.promptVersion!=='everwell-analysis-v3-classification'||call.accepted||batchLimit)throw new DiagnosticStop();
      if(providerError)throw providerError;
      return call.rawParsed;
    }};
    try{await runAnalysis({survey:{settings:dataset.settings},responses:dataset.responses,questionnaire:{},config,provider,cache,checkpoint:async(stage,progress)=>log(`Diagnostic ${stage}: ${progress}%`)});}
    catch(error){if(!(error instanceof DiagnosticStop)&&!error.classificationRetriesExhausted)throw error;report.stageRejection=error.classificationRetriesExhausted?publicMessage(error):null;}
    report.status=report.calls.length?'diagnostic-completed':'diagnostic-no-classification';
  }catch(error){report.status='diagnostic-failed';report.reason=publicMessage(error,'Diagnostic failed');}
  await save();return {file,report};
}
