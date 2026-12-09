import {test} from 'node:test';import assert from 'node:assert/strict';import {executionReport} from '../scripts/lib/execution-report.js';
test('unfinished jobs do not become completed N=2 or measured full-pipeline timing',async()=>{
  const text=await executionReport('test',{load:async path=>path.endsWith('-continuation-plan.json')?{status:'running',currentJob:'A-repro-1',jobs:[{id:'A-repro-1',status:'running'}]}:null});
  assert.match(text,/0\/2/);assert.match(text,/Do not report this as completed N=2/);assert.match(text,/1000\/5000-row extrapolations remain unavailable/);assert.match(text,/unavailable/);
});
test('two fresh A timings produce labelled extrapolations and explicit drift without B repeats',async()=>{
  const jobs=[1,2].map(n=>({id:`A-repro-${n}`,status:'completed'}));
  const text=await executionReport('test',{load:async path=>path.endsWith('-continuation-plan.json')?{status:'completed',jobs}:path.endsWith('-status.json')?{status:'completed',sampleSize:300,elapsedSeconds:90,requestCounts:{total:70}}:path.endsWith('-metrics.json')?{mode:'live-local-model-evaluation',sentimentAccuracy:0.72,categories:[],themeDrift:[]}:null});
  assert.match(text,/2\/2/);assert.match(text,/Temperature 0 with a fixed seed makes close agreement expected/);assert.match(text,/1000-row linear extrapolation, NOT MEASURED:\*\* 300.0 seconds/);assert.match(text,/5000-row linear extrapolation, NOT MEASURED:\*\* 1500.0 seconds/);assert.match(text,/label\/assigned-count drift versus baseline: none/);assert.doesNotMatch(text,/B independent complete runs/);
});
test('public results require first-300 provenance and retain no-segment and failure observations',async()=>{
  const metric={mode:'LIVE-UCI-AMAZON-EVALUATION',sampleSize:300,subset:{evaluatedRows:300,fullImportedRows:1000},sentimentAccuracy:0.8,quoteVerificationPassRate:1,numberMatchPassRate:1,noAge:{segmentViewUnavailable:true,generationTableRendered:false,knownAgeRespondents:0},confusion:{},errors:[],limitations:['Binary labels.'],whatBroke:['One guarded attempt rejected.'],qualitativeThemes:[]};
  const load=async p=>p.endsWith('-continuation-plan.json')?{status:'running',jobs:[{id:'E-amazon',status:'completed'}]}:p.endsWith('-status.json')?{status:'completed',elapsedSeconds:10,requestCounts:{total:3}}:p.endsWith('-metrics.json')?metric:null;
  const text=await executionReport('test',{load});assert.match(text,/300 evaluated rows/);assert.match(text,/80.00%/);assert.match(text,/One guarded attempt rejected/);assert.match(text,/Segment view unavailable: \*\*true/);assert.match(text,/original 1000-row file and full import remain intact/);
  metric.sampleSize=1000;await assert.rejects(executionReport('test',{load}),/subset provenance/);
});
test('stop decision supersedes queued reproducibility and timings without inventing Amazon evidence',async()=>{
  const plan={haltLongJobs:true,jobs:[{id:'D-initial-classification',status:'stopped by decision'},{id:'A-repro-1',status:'skipped by decision'},{id:'A-repro-2',status:'skipped by decision'},{id:'timing-300',status:'skipped by decision'},{id:'timing-1000',status:'skipped by decision'},{id:'E-amazon',status:'not run'}]};
  const text=await executionReport('test',{load:async p=>p.endsWith('-continuation-plan.json')?plan:null});
  assert.match(text,/cached\/backend replay only/);assert.match(text,/classification not completed; not scored/);assert.match(text,/under 3 hours/);assert.match(text,/actual public no-segment rendering check are \*\*unavailable/);assert.match(text,/Docker boot, browser visuals and native PostgreSQL concurrency/);assert.doesNotMatch(text,/A independent complete runs|N=2|linear extrapolation, NOT MEASURED/);
});
test('mocked scores cannot be rendered as completed fresh model runs',async()=>{
  await assert.rejects(executionReport('test',{load:async path=>path.endsWith('-continuation-plan.json')?{status:'completed',jobs:[{id:'A-repro-1',status:'completed'}]}:path.endsWith('-status.json')?{status:'completed',elapsedSeconds:1,requestCounts:{total:0}}:path.endsWith('-metrics.json')?{mode:'deterministic-fixture',sentimentAccuracy:1}:null}),/Fixture metrics/);
});
