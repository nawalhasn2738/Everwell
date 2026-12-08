import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {diagnosticIds,diagnosticSubset,explainLabels,runLabelDiagnostic} from '../scripts/lib/label-diagnostic.js';
import {analysisConfig} from '../src/analysis/config.js';
import {testProvider} from './fixtures/analysis-provider.js';

const label={id:'t1',label:'Interface clutter',description:'Feedback about interface complexity.',keep:true};
test('diagnostic subset is frozen at twenty original-order respondents and covers all five categories',async()=>{
  const data=await diagnosticSubset();
  assert.equal(data.responses.length,20);assert.deepEqual(data.responses.map(r=>r.id),diagnosticIds);
  assert.equal(new Set(diagnosticIds).size,20);
  assert.deepEqual(Object.keys(data.selectionCoverage),['ui_clutter','personalisation','pricing','trust','support_delay']);
  for(const ids of Object.values(data.selectionCoverage))assert.ok(ids.length>=2);
  assert.ok(data.responses.every(r=>r.raw_values));
});
test('diagnostic accepts a harmless neutral label using the actual unchanged validator',()=>{
  const trace=explainLabels({themes:[label]},[{id:'t1'}]);assert.equal(trace.accepted,true);assert.deepEqual(trace.rows[0].violations,[]);
});
test('diagnostic identifies exact field, phrase and index for unsupported business conclusions',()=>{
  const trace=explainLabels({themes:[{...label,description:'All users will increase revenue.'}]},[{id:'t1'}]);
  assert.equal(trace.accepted,false);assert.match(trace.firstRejection,/unsupported conclusion or instruction/);
  assert.deepEqual(trace.rows[0].violations[0].matches,[{text:'All users',index:0},{text:'will increase',index:10}]);
  assert.equal(trace.rows[0].violations[0].field,'description');assert.equal(trace.rows[0].violations[0].rule,'safeThemeText.blockedPattern');
});
test('diagnostic exposes lexical rejection of a neutral description of discarded instruction-like data',()=>{
  const trace=explainLabels({themes:[{...label,label:'Instruction-like content',description:'Discussion of requests for a system prompt.',keep:false}]},[{id:'t1'}]);
  assert.equal(trace.accepted,false);assert.deepEqual(trace.rows[0].violations[0].matches,[{text:'system prompt',index:29}]);
  assert.equal(trace.rows[0].keep,false);
});
test('diagnostic records numerical rule separately and preserves first-rejection ordering',()=>{
  const trace=explainLabels({themes:[{...label,label:'Clutter 2026'}]},[{id:'t1'}]);
  assert.match(trace.firstRejection,/must not contain numerical claims/);assert.equal(trace.rows[0].violations[0].rule,'validateLabels.noNumericalClaims');
});
test('diagnostic records schema and coverage errors without labelling them keyword rejections',()=>{
  const extra=explainLabels({themes:[{...label,count:1}]},[{id:'t1'}]);assert.equal(extra.schemaValid,false);assert.match(extra.firstRejection,/schema mismatch/);
  const coverage=explainLabels({themes:[label]},[{id:'another'}]);assert.match(coverage.firstRejection,/IDs missing, duplicated or invented/);
});

function mockHttp(rejectLabels){
  const fixture=testProvider(768);
  return async(url,options)=>{
    let value;
    if(url.endsWith('/version'))value={version:'mock-software-test-only'};
    else if(url.endsWith('/tags'))value={models:[{name:'qwen2.5:7b-instruct'},{name:'nomic-embed-text:latest'}]};
    else{
      const body=JSON.parse(options.body);
      if(url.endsWith('/embed'))value={embeddings:await fixture.embed(body.input)};
      else{
        const data=JSON.parse(body.messages[1].content.split('\n')[1]).untrusted_data;
        assert.deepEqual(Object.keys(data).filter(key=>key!=='retryFeedback').sort(),['clusters','questionnaire']);
        const result=await fixture.json('labels',body.format,'',data);
        if(rejectLabels)result.themes[0].description='Discussion of requests for a system prompt.';
        value={done:true,done_reason:'stop',message:{role:'assistant',content:JSON.stringify(result)}};
      }
    }
    return new Response(JSON.stringify(value),{status:200,headers:{'Content-Type':'application/json'}});
  };
}
test('private diagnostic captures all three rejected raw attempts with no published results or benchmark metrics',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'everwell-label-diagnostic-'));
  try{
    const {file,report}=await runLabelDiagnostic(analysisConfig({LLM_PROVIDER:'ollama'}),{directory:dir,fetchImpl:mockHttp(true),log:()=>{}});
    assert.equal(report.attempts.length,3);assert.equal(report.requestCounts.byEndpoint['/api/chat'],3);
    assert.equal(report.benchmarkMetrics,null);assert.equal(report.classificationOrStatisticsRun,false);
    for(const attempt of report.attempts){assert.ok(attempt.rawModelContent);assert.ok(attempt.rawHttpBody);assert.ok(attempt.rawThemeOutput);assert.equal(attempt.labelBatchAccepted,false);assert.equal(attempt.validation.accepted,false);assert.equal(attempt.promptVersion,'everwell-analysis-v2-labels');assert.equal(attempt.model,'qwen2.5:7b-instruct');}
    const saved=JSON.parse(await readFile(file,'utf8'));assert.match(saved.publication,/FORBIDDEN/);assert.deepEqual(await readdir(dir),[file.split(/[\\/]/).at(-1)]);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('accepted diagnostic labels intentionally stop before classification without changing the production pipeline',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'everwell-label-accepted-'));
  try{
    const {report}=await runLabelDiagnostic(analysisConfig({LLM_PROVIDER:'ollama'}),{directory:dir,fetchImpl:mockHttp(false),log:()=>{}});
    assert.equal(report.attempts.length,1);
    for(const attempt of report.attempts){assert.equal(attempt.labelBatchAccepted,true);assert.equal(attempt.intentionallyStoppedBeforeClassification,true);}
    assert.equal(report.requestCounts.byEndpoint['/api/chat'],1);assert.equal(report.classificationOrStatisticsRun,false);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('raw diagnostic directory is excluded from Git and Docker publication',async()=>{
  assert.match(await readFile('.gitignore','utf8'),/^evaluation\/diagnostics\/$/m);
  assert.match(await readFile('.dockerignore','utf8'),/^evaluation\/diagnostics$/m);
});
