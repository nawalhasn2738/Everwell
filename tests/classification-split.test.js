import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyBatch,classifyWithSplits,classificationInstructions} from '../src/analysis/classification.js';
import {analysisConfig} from '../src/analysis/config.js';
import {analysisError} from '../src/analysis/util.js';
import {validateClassifications} from '../src/analysis/schemas.js';
import {memoryCache} from './fixtures/analysis-provider.js';
import {compatibleLegacyConfig,legacyClassificationReplay} from '../scripts/lib/classification-resume.js';
// These tests cover the historical orchestration-only split/replay policy.
const config={...analysisConfig({LLM_PROVIDER:'ollama'}),classificationConfigVersion:'classification-config-v2-split'};
const inputs=['a','b','c','d','e'].map(id=>({id,text:`Original response ${id} has unique evidence.`,candidates:['t'],source:{id,text:`Original response ${id} has unique evidence.`,raw_values:{text:`Original response ${id} has unique evidence.`}}}));
const good=rows=>({responses:rows.map(r=>({id:r.id,relevant:true,sentiment:'negative',mixed:false,themes:[{id:'t',sentiment:'negative',mixed:false,evidence:r.text}]}))});
const args=(provider,extra={})=>({config,provider,cache:memoryCache(),inputs,data:{responses:inputs.map(({source,...r})=>r),themes:[{id:'t',label:'Experience'}],questionnaire:{}},instructions:classificationInstructions,...extra});
test('adaptive split exhausts normal guards then recovers 5 into 3+2 and revalidates exact combined coverage',async()=>{
  const events=[],calls=[];const a=args({json:async(p,s,i,d)=>{calls.push(d.responses.map(r=>r.id));return d.responses.length===5?{responses:[]}:good(d.responses);}},{onSplit:async e=>events.push(e)});
  const r=await classifyWithSplits(a);assert.deepEqual(r.value.responses.map(r=>r.id),inputs.map(r=>r.id));assert.equal(r.recoveredBySplitting,true);
  assert.equal(calls.filter(c=>c.length===5).length,3);assert.deepEqual(calls.slice(3).map(c=>c.length),[3,2]);
  assert.deepEqual(events[0].subBatches,[['a','b','c'],['d','e']]);assert.equal(events.at(-1).outcome,'recovered');
  validateClassifications(r.value,inputs);assert.equal((await classifyWithSplits(a)).cacheHit,true);assert.equal(calls.length,5);
});
test('single response exhaustion stops recovery without an unclassified or partial accepted result',async()=>{
  const events=[];let calls=0;
  await assert.rejects(classifyWithSplits(args({json:async()=>{calls++;return{responses:[]};}},{onSplit:async e=>events.push(e)})),e=>e.failedResponseIds?.[0]==='a'&&e.classificationRetriesExhausted&&!e.retryable);
  assert.equal(calls,12);assert.equal(events.some(e=>e.type==='single-response-failed'),true);assert.equal(events.filter(e=>e.outcome==='recovered').length,0);
});
test('fabricated cross-respondent quotes are rejected at every split depth, including a singleton',async()=>{
  const sizes=[],events=[];
  await assert.rejects(classifyWithSplits(args({json:async(p,s,i,d)=>{sizes.push(d.responses.length);const output=good(d.responses);output.responses[0].themes[0].evidence=inputs[4].text;return output;}},{onSplit:async e=>events.push(e)})),/Single-response classification failed verification/);
  assert.deepEqual([...new Set(sizes)],[5,3,2,1]);assert.ok(events.every(e=>e.outcome!=='recovered'));assert.ok(events.filter(e=>e.reason).every(e=>e.reason.includes('source substring')||e.reason.includes('Classification validation')));
});
test('transport timeout exhausts three attempts before splitting and preserves independent child validation',async()=>{
  let failures=0;const events=[];
  const r=await classifyWithSplits(args({json:async(p,s,i,d)=>{if(d.responses.length===5){failures++;throw analysisError('Ollama request timed out',{retryable:true});}return good(d.responses);}},{onSplit:async e=>events.push(e)}));
  assert.equal(failures,3);assert.equal(r.value.responses.length,5);assert.equal(events.at(-1).outcome,'recovered');
});
test('split children cannot return another child ID or silently omit/duplicate a respondent',async()=>{
  for(const mode of ['foreign','omit','duplicate']){
    await assert.rejects(classifyWithSplits(args({json:async(p,s,i,d)=>{const o=good(d.responses);if(mode==='foreign')o.responses[0].id='foreign';if(mode==='omit')o.responses.pop();if(mode==='duplicate')o.responses.push(o.responses[0]);return o;}})),/Single-response classification failed verification/);
  }
});
test('old policy cache is not a hit under new policy and is never relabelled or overwritten',async()=>{
  const cache=memoryCache();let calls=0;const a=args({json:async(p,s,i,d)=>{calls++;return good(d.responses);}},{cache});
  const oldConfig={...config,classificationPolicyVersion:'id-complete-v1'};delete oldConfig.classificationConfigVersion;
  await classifyBatch({...a,config:oldConfig});const oldEntries=new Map(cache.llm);assert.equal(calls,1);
  const r=await classifyWithSplits(a);assert.equal(r.cacheHit,false);assert.equal(calls,2);for(const [k,v] of oldEntries)assert.deepEqual(cache.llm.get(k),v);
  assert.equal((await classifyWithSplits(a)).cacheHit,true);
});
test('explicit legacy replay is read-only, revalidated and identified as the original policy',async()=>{
  const cache=memoryCache(),events=[];const oldConfig={...config,classificationPolicyVersion:'id-complete-v1'};delete oldConfig.classificationConfigVersion;
  const a=args({json:async(p,s,i,d)=>good(d.responses)},{cache});await classifyBatch({...a,config:oldConfig});
  const before=JSON.stringify([...cache.llm]);const replay=legacyClassificationReplay(oldConfig,{getLlm:k=>cache.getLlm(k)},async e=>events.push(e));
  const r=await replay({...a,provider:{json:()=>assert.fail('No network allowed')}});assert.equal(r.legacyPolicy,'id-complete-v1');assert.equal(events[0].relabelled,false);assert.equal(JSON.stringify([...cache.llm]),before);
  assert.equal(compatibleLegacyConfig(config,oldConfig),true);assert.equal(compatibleLegacyConfig({...config,model:'other'},oldConfig),false);assert.equal(compatibleLegacyConfig({...config,classificationBatchSize:3},oldConfig),false);
  for(const k of cache.llm.keys())cache.llm.set(k,{responses:[]});assert.equal(await replay(a),null);
});
test('non-retryable provider errors are surfaced without subdivision or invented output',async()=>{
  const events=[];await assert.rejects(classifyWithSplits(args({json:async()=>{throw analysisError('Configured model missing',{retryable:false});}},{onSplit:async e=>events.push(e)})),/Configured model missing/);assert.equal(events.length,0);
});
test('non-timeout transient failures preserve existing queue retry semantics without splitting',async()=>{
  let calls=0;const events=[];
  await assert.rejects(classifyWithSplits(args({json:async()=>{calls++;throw analysisError('OpenAI HTTP 503',{retryable:true});}},{onSplit:async e=>events.push(e)})),e=>e.retryable===true);
  assert.equal(calls,1);assert.equal(events.length,0);
});
test('recursive subdivision can recover down to individual respondents with exact final membership',async()=>{
  const events=[];
  const result=await classifyWithSplits(args({json:async(p,s,i,d)=>d.responses.length>1?{responses:[]}:good(d.responses)},{onSplit:async e=>events.push(e)}));
  assert.deepEqual(result.value.responses.map(r=>r.id),inputs.map(r=>r.id));assert.equal(events.filter(e=>e.type==='split'&&e.outcome==='recovered').length,4);
});
test('tampered combined cache is revalidated and cannot bypass source verification',async()=>{
  let calls=0;const cache=memoryCache();
  const a=args({json:async(p,s,i,d)=>{calls++;return d.responses.length===5?{responses:[]}:good(d.responses);}},{cache});
  await classifyWithSplits(a);
  for(const [key,value] of cache.llm){if(value.responses?.length===5){const corrupted=structuredClone(value);corrupted.responses[0].themes[0].evidence=inputs[4].text;cache.llm.set(key,corrupted);}}
  const before=calls,result=await classifyWithSplits(a);validateClassifications(result.value,inputs);assert.equal(calls,before+3);assert.equal(result.value.responses[0].themes[0].evidence,inputs[0].text);
});
