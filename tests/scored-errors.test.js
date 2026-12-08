import {test} from 'node:test';import assert from 'node:assert/strict';
import {explainScoredErrors} from '../scripts/lib/scored-errors.js';
const text='The price is high. Support takes days to respond.',source={id:'a',text,raw_values:{text}},result={themes:[{id:'price',members:[{responseId:'a'}]}],responses:[{id:'a',themes:[{id:'price',evidence:text}]}]},clusters=[{id:'support',units:[{responseId:'a',text:'Support takes days to respond.'}]}],metrics={categories:[{category:'support_delay',precision:1,recall:0.8}],sentimentErrors:[]};
test('scored diagnosis distinguishes candidate omission from discovery failure and links actual secondary evidence',()=>{
  const r=explainScoredErrors({metrics,result,clusters,sources:[source],mappings:{support:'support_delay',price:'pricing'}});
  assert.deepEqual(r.below80Categories,[]);const loss=r.candidateAssignmentLosses[0];assert.equal(loss.candidateCount,1);assert.equal(loss.assignedCount,0);assert.equal(loss.lost[0].supportClausePresentInOtherThemeEvidence,true);assert.equal(loss.lost[0].originalText,text);
});
test('scored diagnosis never invents source text or accepts a fabricated candidate quote',()=>{
  assert.throws(()=>explainScoredErrors({metrics,result,clusters:[{id:'support',units:[{responseId:'a',text:'Invented support claim.'}]}],sources:[source],mappings:{support:'support_delay'}}),/linkage mismatch/);
});
test('scored diagnosis retains all error IDs and differentiates expected/predicted polarity without rewriting labels',()=>{
  const sources=Array.from({length:35},(_,i)=>({id:`id-${i}`,text:'I want more useful features.',raw_values:{text:'I want more useful features.'}}));
  const data={metrics:{categories:[{category:'personalisation',precision:0.79,recall:1}],sentimentErrors:sources.map(s=>({respondentId:s.id,expected:'negative',predicted:'neutral'}))},result:{themes:[],responses:sources.map(s=>({id:s.id,themes:[{id:'features',evidence:s.text}]}))},clusters:[],sources,mappings:{features:'personalisation'}};
  const before=JSON.stringify(data),r=explainScoredErrors(data);assert.equal(r.sentimentPairs['negative -> neutral'].length,35);assert.equal(r.allSentimentErrorsHavePersonalisationAssignment,true);assert.deepEqual(r.below80Categories,['personalisation']);assert.equal(JSON.stringify(data),before);
});
