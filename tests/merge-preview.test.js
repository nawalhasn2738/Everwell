import {test} from 'node:test';import assert from 'node:assert/strict';
import {mergePreview,registerDiscoveryExperiment,labelMergeExperimentConfig} from '../scripts/lib/merge-preview.js';
const text1='Support takes days to reply.',text2='Great, another week waiting for a reply.',sources=[{id:'a',text:text1,raw_values:{text:text1}},{id:'b',text:text2,raw_values:{text:text2}}],clusters=sources.map((r,i)=>({id:`t${i+1}`,centroid:[1,0],units:[{id:`${r.id}:0`,responseId:r.id,text:r.text,vector:[1,0]}]})),labels=clusters.map(c=>({id:c.id,label:'Support response times',description:'Support feedback.',keep:true}));
test('changed cluster preview requires review and never fills mappings or invents assigned/quality scores',()=>{
  const r=mergePreview({clusters,labels,sources,config:labelMergeExperimentConfig({dimensions:2}),sourceHash:'source',baselineAnalysisHash:'baseline'});
  assert.equal(r.requiresNewAlignment,true);assert.equal(r.reviewed,false);assert.deepEqual(r.mappings,{t1:null});assert.equal(r.clusters[0].candidateSize,2);assert.equal(r.clusters[0].assignedSize,null);assert.equal(r.qualityMetrics,null);assert.match(r.mode,/NOT-LIVE-BENCHMARK/);assert.deepEqual(r.clusters[0].samples.map(s=>s.text),[text1,text2]);assert.notEqual(r.clusterFingerprint,r.baselineClusterFingerprint);
});
test('preview rejects foreign or fabricated units instead of inventing source evidence',()=>{
  assert.throws(()=>mergePreview({clusters:[{...clusters[0],units:[{...clusters[0].units[0],text:'Fabricated source claim.'}]}],labels,sources,config:labelMergeExperimentConfig({dimensions:2})}),/linkage mismatch/);
});
test('experiment registry caps trials at five and cannot silently rewrite a historical version',()=>{
  const row={id:'C01',baselineAnalysisHash:'b',config:{version:'v1'}};let log=registerDiscoveryExperiment({},row);
  assert.equal(registerDiscoveryExperiment(log,row).experiments.length,1);
  assert.throws(()=>registerDiscoveryExperiment(log,{...row,config:{version:'v2'}}),/cannot be reused/);
  for(let i=2;i<=5;i++)log=registerDiscoveryExperiment(log,{...row,id:`C0${i}`});
  assert.throws(()=>registerDiscoveryExperiment(log,{...row,id:'C06'}),/Maximum five/);
});
test('experiment registry preserves the stricter three-trial user limit even when refreshing an existing preview',()=>{
  const row={id:'C01',baselineAnalysisHash:'b',config:{version:'v1'}};
  let log=registerDiscoveryExperiment({maxExperiments:3},row);
  log=registerDiscoveryExperiment(log,{...row,id:'C02'});log=registerDiscoveryExperiment(log,{...row,id:'C03'});
  assert.equal(registerDiscoveryExperiment(log,row).maxExperiments,3);
  assert.throws(()=>registerDiscoveryExperiment(log,{...row,id:'C04'}),/Maximum 3/);
});
