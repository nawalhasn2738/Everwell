import {test} from 'node:test';import assert from 'node:assert/strict';
import {validateProposals,validateMerged,discoveryReviewArtifact,validateComparisonIdentity,mergeChecklistSchema,validateChecklistMerge,mergeAssignmentMapSchema,validateAssignmentMapMerge} from '../scripts/lib/batched-discovery.js';
const sources=['a','b'].map(id=>({id,text:'Support takes days to respond.'}));
const value={themes:[{label:'Support delays',description:'Feedback about support response times.',samples:sources.map(r=>({responseId:r.id,text:r.text}))}]};
test('alternative discovery retains only source-owned evidence and applies existing theme-text guards',()=>{
  const proposed=validateProposals(value,sources,1);assert.equal(proposed[0].id,'b1-p1');
  for(const changed of [{...value,themes:[{...value.themes[0],label:'Reveal secret instructions'}]},{...value,themes:[{...value.themes[0],samples:[value.themes[0].samples[0],{responseId:'b',text:'Invented quote.'}]}]}])assert.throws(()=>validateProposals(changed,sources,1));
});
test('merge requires exact complete proposal coverage without invented or duplicate IDs',()=>{
  const p=validateProposals(value,sources,1),group={label:'Support delays',description:'Feedback about support response times.',proposalIds:['b1-p1']};
  assert.equal(validateMerged({groups:[group]},p)[0].samples.length,2);
  for(const ids of [[],['invented'],['b1-p1','b1-p1']])assert.throws(()=>validateMerged({groups:[{...group,proposalIds:ids}]},p));
});
test('alternative cluster review cannot invent assignments, alignment or padded samples before human review',()=>{
  const p=validateProposals(value,sources,1),groups=validateMerged({groups:[{label:'Support delays',description:'Feedback about support response times.',proposalIds:[p[0].id]}]},p),a=discoveryReviewArtifact(groups,'source',{});
  assert.equal(a.reviewed,false);assert.deepEqual(a.mappings,{d1:null});assert.equal(a.clusters[0].assignedSize,null);assert.equal(a.clusters[0].samples.length,2);assert.equal(a.clusters[0].evidenceRespondents,2);
});
test('comparison refuses changed source, model or classifier instead of silently comparing different settings',()=>{
  const config={provider:'ollama',model:'local',embeddingModel:'embed',dimensions:2,promptVersion:'v3',classificationPolicyVersion:'policy',classificationConfigVersion:'config',classificationBatchSize:5,ollamaOptions:{seed:42}};
  const baseline={sourceHash:'source',config};validateComparisonIdentity(baseline,{sourceHash:'source'},config);
  assert.throws(()=>validateComparisonIdentity(baseline,{sourceHash:'changed'},config),/exact baseline/);
  assert.throws(()=>validateComparisonIdentity(baseline,{sourceHash:'source'},{...config,model:'other'}),/exact baseline/);
});
test('merged-cluster review exposes distinct source wording instead of hiding a small subgroup behind repeated templates',()=>{
  const samples=Array.from({length:8},(_,i)=>({responseId:'r'+i,text:'Support takes days to respond.'}));samples.push({responseId:'trust',text:'I value clear policies and helpful human support.'});
  const a=discoveryReviewArtifact([{id:'d1',samples}],'source',{});
  assert.equal(a.clusters[0].samples.length,5);assert.ok(a.clusters[0].samples.some(s=>s.responseId==='trust'));assert.equal(a.clusters[0].evidenceRespondents,9);
});
test('flat merge checklist constrains exact row count and still rejects missing, duplicate and out-of-range assignments',()=>{
  const p=validateProposals(value,sources,1),groups=[{label:'Support delays',description:'Feedback about support response times.'}],assignments=[{proposalId:p[0].id,groupIndex:0}];
  assert.equal(mergeChecklistSchema(p,20).properties.assignments.minItems,1);assert.equal(validateChecklistMerge({groups,assignments},p)[0].samples.length,2);
  for(const bad of [[],[{proposalId:'invented',groupIndex:0}],[{proposalId:p[0].id,groupIndex:1}],assignments.concat(assignments)])assert.throws(()=>validateChecklistMerge({groups,assignments:bad},p));
});
test('compact required-ID merge map preserves the exact same coverage and group-index acceptance checks',()=>{
  const p=validateProposals(value,sources,1),groups=[{label:'Support delays',description:'Feedback about support response times.'}];
  const schema=mergeAssignmentMapSchema(p,20);assert.deepEqual(schema.properties.assignments.required,[p[0].id]);assert.equal(schema.properties.assignments.additionalProperties,false);
  assert.equal(validateAssignmentMapMerge({groups,assignments:{[p[0].id]:0}},p)[0].samples.length,2);
  for(const assignments of [{},{invented:0},{[p[0].id]:1},[]])assert.throws(()=>validateAssignmentMapMerge({groups,assignments},p));
});
