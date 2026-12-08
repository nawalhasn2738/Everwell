import{test}from'node:test';import assert from'node:assert/strict';
import{coverageTrace,classificationExperiment,evidenceTrace}from'../scripts/lib/classification-diagnostic.js';
test('classification diagnostic lists missing, foreign and duplicate IDs without repairing output',()=>{
  const value={responses:[{id:'a'},{id:'a'},{id:'foreign'}]},inputs=[{id:'a'},{id:'b'},{id:'c'}];
  assert.deepEqual(coverageTrace(value,inputs),{expected:['a','b','c'],returned:['a','a','foreign'],missing:['b','c'],extra:['foreign'],duplicates:['a']});
  assert.equal(value.responses.length,3);
});
test('classification diagnostic reports missing schema coverage without inventing respondent records',()=>{
  assert.deepEqual(coverageTrace({},[{id:'a'}]),{expected:['a'],returned:[],missing:['a'],extra:[],duplicates:[]});
});
test('public experiment summary excludes all raw model/source/prompt content and is explicitly not a benchmark',()=>{
  const record=classificationExperiment({status:'diagnostic-completed',config:{promptVersion:'v3',model:'test'},calls:[{accepted:true,rawBody:'PRIVATE_RAW',rawParsed:{secret:'PRIVATE_SOURCE'},instructions:'PRIVATE_PROMPT',coverage:{expected:['a'],returned:['a']}}]});
  assert.match(record.mode,/NOT-BENCHMARK/);assert.doesNotMatch(JSON.stringify(record),/PRIVATE_/);assert.equal(record.precision,undefined);
});
test('unfinished diagnostics are not converted into completed experiment claims',()=>{
  assert.equal(classificationExperiment({status:'running'}),null);
});
test('failed transport diagnostics remain visible without being reported as successful experiments',()=>{
  const record=classificationExperiment({status:'diagnostic-failed',config:{promptVersion:'v3'},calls:[{accepted:false,rejection:'Timed out'}]});
  assert.match(record.outcome,/failed; no accepted output/);assert.deepEqual(record.rejections,['Timed out']);
});
test('diagnostic summary preserves experimental prompt version and actual subset size',()=>{
  const record=classificationExperiment({status:'diagnostic-completed',config:{promptVersion:'base',classificationBatchSize:5},promptVariant:{name:'owner-copy',promptVersion:'diagnostic-v4'},calls:[{accepted:true,originalBatchIds:['a','b','c','d','e'],data:{responses:[{id:'a'},{id:'b'},{id:'c'}]},coverage:{expected:['a','b','c'],returned:['a','b','c']}}]});
  assert.equal(record.promptVersion,'diagnostic-v4');assert.equal(record.testedBatchSize,3);assert.equal(record.originalBatchIds.length,5);assert.match(record.change,/diagnostic only/);
});
test('evidence diagnostic identifies a quote copied from a different respondent without accepting it',()=>{
  const a={id:'a',text:'Great, another week waiting.',raw_values:{text:'Great, another week waiting.'}},b={id:'b',text:'Support also takes days to respond.',raw_values:{text:'Support also takes days to respond.'}};
  const [trace]=evidenceTrace({responses:[{id:'a',themes:[{id:'t',evidence:b.text}]}]},[a,b]);
  assert.equal(trace.verified,false);assert.equal(trace.inCleanedText,false);assert.deepEqual(trace.matchesOtherRespondents,['b']);assert.equal(trace.originalFields.text,a.text);
});
test('evidence diagnostic preserves rejection of quotes spanning original CSV cells',()=>{
  const a={id:'a',text:'Excellent support.\nClear refund policy.',raw_values:{text:'Excellent support.',likes:'Clear refund policy.'}};
  const [trace]=evidenceTrace({responses:[{id:'a',themes:[{id:'t',evidence:'support.\nClear'}]}]},[a]);
  assert.equal(trace.inCleanedText,true);assert.equal(trace.verified,false);assert.deepEqual(trace.originalFieldsContaining,[]);
});
test('evidence diagnostic distinguishes exact original text from unsupported paraphrases',()=>{
  const a={id:'a',text:'The checkout has too many steps.',raw_values:{text:'The checkout has too many steps.'}};
  const traces=evidenceTrace({responses:[{id:'a',themes:[{id:'t',evidence:a.text},{id:'t2',evidence:'Checkout is difficult to use.'}]}]},[a]);
  assert.equal(traces[0].verified,true);assert.deepEqual(traces[0].originalFieldsContaining,['text']);assert.equal(traces[1].verified,false);assert.deepEqual(traces[1].matchesOtherRespondents,[]);
});
test('evidence diagnostic does not normalize an altered quote into original-cell evidence',()=>{
  const a={id:'a',text:'Café service was helpful.',raw_values:{text:'Cafe\u0301 service was helpful.'}};
  const [trace]=evidenceTrace({responses:[{id:'a',themes:[{id:'t',evidence:a.text}]}]},[a]);
  assert.equal(trace.inCleanedText,true);assert.equal(trace.verified,false);
});
