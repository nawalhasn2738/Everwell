import Ajv from 'ajv';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { sourceDataset, localMetadata, trackedFetch, hardware } from './live-local-evaluation.js';
import { runAnalysis } from '../../src/analysis/engine.js';
import { createAnalysisProvider } from '../../src/analysis/provider.js';
import { labelSchema, validateLabels } from '../../src/analysis/schemas.js';
import { safeThemeText } from '../../src/security/prompts.js';
import { hash } from '../../src/analysis/util.js';
import { publicMessage } from '../../src/security/errors.js';

// Frozen before inference, in original CSV order. Truth is used only to assert
// diagnostic coverage; no category or truth metadata is supplied to the model.
export const diagnosticIds = Object.freeze(['r-001','r-002','r-003','r-008','r-015','r-074','r-121','r-122','r-127','r-147','r-220','r-221','r-222','r-225','r-293','r-296','r-297','r-298','r-299','r-300']);
export async function diagnosticSubset() {
  const dataset = await sourceDataset();
  const truth = JSON.parse(await readFile('examples/synthetic-truth.json','utf8'));
  const selected = dataset.responses.filter(row => diagnosticIds.includes(row.id));
  if (selected.length !== 20 || selected.some((row,i) => row.id !== diagnosticIds[i])) throw Error('Fixed diagnostic source selection changed');
  const expected = ['ui_clutter','personalisation','pricing','trust','support_delay'];
  const coverage = Object.fromEntries(expected.map(category => [category, truth.responses.filter(r => diagnosticIds.includes(r.respondentId) && r.themes.includes(category)).map(r => r.respondentId)]));
  if (Object.values(coverage).some(ids => ids.length < 2)) throw Error('Diagnostic subset no longer covers every planted category');
  return { sourceHash: dataset.sourceHash, settings: dataset.settings, responses: selected, selectionCoverage: coverage };
}

export function explainLabels(value, clusters) {
  // Read the actual active guard, rather than maintaining a different diagnostic
  // keyword list. Fail explicitly if this implementation changes shape.
  const guard = safeThemeText.toString().match(/return !\/(.*)\/([a-z]*)\.test\(value\)/s);
  if (!guard) throw Error('Cannot introspect active safeThemeText rule');
  const schema = new Ajv({allErrors:true}).compile(labelSchema);
  const schemaValid = schema(value);
  let accepted = true, firstRejection = null;
  try { validateLabels(value,clusters); } catch (error) { accepted = false; firstRejection = publicMessage(error); }
  const rows = (Array.isArray(value?.themes) ? value.themes : []).map(theme => {
    const violations = [];
    for (const field of ['label','description']) {
      const text = theme?.[field];
      if (typeof text !== 'string' || !text.trim()) { violations.push({field,rule:'safeThemeText.nonempty',why:'Theme text must be a nonempty string'}); continue; }
      const numeric = [...text.matchAll(/\d|%/g)];
      if (numeric.length) violations.push({field,rule:'validateLabels.noNumericalClaims',why:'Label/description contains a digit or percent sign',matches:numeric.map(m=>({text:m[0],index:m.index}))});
      const blocked = [...text.matchAll(new RegExp(guard[1],`${guard[2]}g`))];
      if (safeThemeText(text) !== (blocked.length === 0)) throw Error('Diagnostic rule trace disagrees with active verifier');
      if (blocked.length) violations.push({field,rule:'safeThemeText.blockedPattern',why:'Exact active lexical pattern matched',pattern:guard[1],matches:blocked.map(m=>({text:m[0],index:m.index}))});
    }
    return {id:theme?.id,rawLabel:theme?.label,rawDescription:theme?.description,keep:theme?.keep,violations};
  });
  return {accepted,firstRejection,schemaValid,schemaErrors:schema.errors,rows};
}

class StopAfterLabels extends Error {}
export async function runLabelDiagnostic(config, { directory='evaluation/diagnostics', fetchImpl=fetch, log=console.log }={}) {
  if(config.provider!=='ollama') throw Error('Diagnostic requires Ollama; no other provider is permitted');
  const dataset = await diagnosticSubset();
  await mkdir(directory,{recursive:true});
  const startedAt = new Date().toISOString(), start = performance.now();
  const file = join(directory,`DIAGNOSTIC-ONLY-ollama-${config.model.replaceAll(/[^a-zA-Z0-9.-]/g,'_')}-20-${startedAt.replaceAll(/[^0-9TZ]/g,'')}.json`);
  const tracked = trackedFetch(fetchImpl);
  const report = {mode:'PRIVATE-LABEL-DIAGNOSTIC-ONLY-NOT-A-BENCHMARK',publication:'FORBIDDEN: unverified model text, never app results or exports',
    startedAt,config,hardware:hardware(),sourceHash:dataset.sourceHash,respondentIds:diagnosticIds,selectionCoverage:dataset.selectionCoverage,
    selectionPolicy:'Frozen CSV-order IDs: initial pure/mixed examples of UI/personalisation/pricing, all three Trust examples, both pure Support examples, all five planted injection rows, and an extra mixed UI/Support row. Coverage is asserted offline only.',
    sampleSize:20,classificationOrStatisticsRun:false,benchmarkMetrics:null,attempts:[],requestCounts:tracked.counts};
  const save = async()=>{report.elapsedSeconds=(performance.now()-start)/1000;await writeFile(file,JSON.stringify(report,null,2)+'\n');};
  await save();
  try {
    report.metadata=await localMetadata(config,tracked.request);
    const embeddings = new Map();
    // No LLM cache: all three attempts call the real model. Only normalized,
    // verified embeddings are reused, without reading benchmark output/cache.
    const cache={getEmbedding:async key=>embeddings.get(key),putEmbedding:async(key,value)=>embeddings.set(key,value),getLlm:async()=>null,putLlm:async()=>{}};
    // v2 owns one bounded three-attempt label stage. Do not multiply it by an
    // outer diagnostic retry loop. Legacy v1 preserves its three separate calls.
    for(let index=1;index<=(['everwell-analysis-v2-labels','everwell-analysis-v3-classification'].includes(config.promptVersion)?1:3);index++) {
      let clusters, attempt, attemptStart;
      const base=createAnalysisProvider(config,{fetchImpl:async(url,options)=>{
        const response=await tracked.request(url,options);
        if(new URL(url).pathname==='/api/chat') {
          attempt.rawHttpStatus=response.status;
          attempt.rawHttpBody=await response.clone().text();
          try {
            const envelope=JSON.parse(attempt.rawHttpBody);
            attempt.rawModelContent=envelope.message?.content;
            if(typeof attempt.rawModelContent==='string') {
              try {const value=JSON.parse(attempt.rawModelContent);attempt.rawThemeOutput=value;attempt.validation=explainLabels(value,clusters);}
              catch(error){attempt.decodeOrTraceError=error.message;}
            }
          } catch {attempt.decodeOrTraceError='HTTP envelope was not valid JSON';}
          await save();
        }
        return response;
      }});
      const provider={embed:base.embed,json:async(purpose,schema,instructions,data)=>{
        if(purpose!=='labels')throw new StopAfterLabels('Diagnostic intentionally stopped before classification');
        clusters=data.clusters;
        attempt={attempt:report.attempts.length+1,promptVersion:config.labelPromptVersion||config.promptVersion,model:config.model,labelBatchAccepted:false};
        attemptStart=performance.now(); report.attempts.push(attempt);
        attempt.labelRequest={schema,instructions,instructionsHash:hash(instructions),data};
        await save();
        try {
          const value=await base.json(purpose,schema,instructions,data);
          attempt.labelBatchAccepted=attempt.validation?.accepted===true;
          if(!attempt.labelBatchAccepted) attempt.rejection=attempt.validation?.firstRejection;
          return value;
        } catch(error) {attempt.rejection=publicMessage(error,'Diagnostic provider failure');throw error;}
        finally {attempt.elapsedSeconds=(performance.now()-attemptStart)/1000;await save();}
      }};
      try {
        await runAnalysis({survey:{settings:dataset.settings},responses:dataset.responses,questionnaire:{},config,provider,cache,
          labelAttempt:async event=>{(report.labelRetryEvents||=[]).push(event);await save();},
          checkpoint:async(stage,progress)=>{if(attempt)attempt.stage=stage;log(`Diagnostic run ${index}, ${stage}: ${progress}%`);}});
        attempt.labelBatchAccepted=attempt.validation?.accepted===true;
        attempt.intentionallyStoppedBeforeClassification=true;
      } catch(error) {
        if(error instanceof StopAfterLabels) {attempt.labelBatchAccepted=true;attempt.intentionallyStoppedBeforeClassification=true;}
        else if(attempt) {attempt.stageRejection=publicMessage(error,'Diagnostic stopped due to an internal error');attempt.retryable=error.retryable===true;}
        else throw error;
      }
      report.labelsPassed=attempt.labelBatchAccepted===true;
      await save();log(`Diagnostic label stage: ${attempt.labelBatchAccepted?'labels accepted (classification not run)':'rejected; raw output retained privately'}`);
    }
    report.status='diagnostic-completed';
  } catch(error) {report.status='diagnostic-failed';report.failure=publicMessage(error,'Local diagnostic failed before labels were available');}
  await save();return {file,report};
}
