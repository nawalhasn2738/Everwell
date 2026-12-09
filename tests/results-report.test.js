import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resultsReport} from '../scripts/lib/results-report.js';
const a='The interface is cluttered. Great, another week waiting.',b='Support takes days to respond.';
const source={sourceHash:'hash',responses:[{id:'r-117',text:a,raw_values:{text:a}},{id:'r-120',text:b,raw_values:{text:b}}]};
const example={sourceHash:'hash',responseId:'r-117',actualOwnerId:'r-120',originalText:a,actualOwnerOriginalText:b,rejectedEvidence:b,model:'local-model',prompt:'v3',attempts:3,validatorResult:'source substring rejected'};
const status={status:'failed',config:{model:'local-model',promptVersion:'v3'},requestCounts:{total:5},recoveredBySplitting:2,legacyCacheReplays:[{}]};
test('generated results distinguish observed rejection, unavailable metrics and recovery counts',()=>{
  const text=resultsReport({status,example,source});assert.match(text,/unavailable until/);assert.ok(text.includes(a)&&text.includes(b));assert.match(text,/Recovered split nodes this run: 2/);assert.match(text,/not benchmark/);assert.match(text,/not a fresh performance benchmark/);
});
test('generated worked example rejects changed original fields, evidence and source hashes',()=>{
  for(const changed of [{...example,originalText:'invented'},{...example,rejectedEvidence:'fabricated'},{...example,sourceHash:'changed'}])assert.throws(()=>resultsReport({status,example:changed,source}),/mismatch/);
});
test('incomplete runs cannot display metrics as successful benchmark results',()=>{
  assert.throws(()=>resultsReport({status,example,source,metrics:{precision:1}}),/incomplete run/);
});
test('results report refuses to present mocked adversarial observations as live results',()=>{
  assert.throws(()=>resultsReport({status,example,source,injection:{mode:'MOCK-PROBE-TEST-NOT-LIVE'}}),/mocked injection/);
});
test('live probe observations retain the classification-only limitation and exact saved configuration',()=>{
  const text=resultsReport({status,example,source,injection:{mode:'LIVE-LOCAL-CLASSIFICATION-PROBE-NOT-BENCHMARK',config:{model:'test-model',promptVersion:'test-version'},counts:{cases:12}}});
  assert.match(text,/Classification-only controlled probe/);assert.match(text,/test-version/);assert.match(text,/Output changes alone do not prove/);
});
test('scored reports render complete error IDs, exact backend rates and no stale alignment blockade',()=>{
  const fp=Array.from({length:35},(_,i)=>`fp-${i}`),metrics={sourceHash:'hash',analysisHash:'analysis',sampleSize:300,sentimentErrors:[{respondentId:'r-117'}],sentimentAccuracy:299/300,
    quoteVerificationPassRate:1,numberMatchPassRate:1,verification:{quotesChecked:365,numericalChecks:256},categories:[{category:'trust',precision:0.5,recall:1,tp:35,fp:35,fn:0,falsePositiveIds:fp,falseNegativeIds:[]}]};
  const diagnosis={sourceHash:'hash',analysisHash:'analysis',below80Categories:['trust'],candidateAssignmentLosses:[],sentimentPairs:{'negative -> neutral':['r-117']}};
  const text=resultsReport({status:{...status,status:'completed'},example,source,metrics,diagnosis});
  assert.ok(text.includes(fp.join(', ')));assert.match(text,/99.67%/);assert.match(text,/365 checked/);assert.doesNotMatch(text,/Missed or merged live categories cannot be concluded before alignment/);
});
test('scored report rejects diagnosis from a different analysis',()=>{
  assert.throws(()=>resultsReport({status:{...status,status:'completed'},example,source,metrics:{analysisHash:'a',sourceHash:'hash'},diagnosis:{analysisHash:'other',sourceHash:'hash'}}),/identity mismatch/);
});
test('synthetic caveats and category sentiment limitation retain the overall headline',()=>{
  const metrics={sampleSize:300,sentimentErrors:Array(82).fill({respondentId:'a'}),sentimentAccuracy:218/300,quoteVerificationPassRate:1,numberMatchPassRate:1,verification:{quotesChecked:365,numericalChecks:256},categories:[],sentimentByCategory:{personalisation:{support:97,correct:15,accuracy:15/97},trust:{support:3,correct:3,accuracy:1}}};
  const text=resultsReport({status:{...status,status:'completed'},example,source,metrics});
  assert.match(text,/repeats sentence templates/);assert.match(text,/not real-language performance/);assert.match(text,/only \*\*3 respondents\*\*/);assert.match(text,/82 of 97 wrong/);assert.match(text,/Overall sentiment accuracy: \*\*72.67%\*\*/);assert.match(text,/no excluding-personalisation figure replaces it/);
});
