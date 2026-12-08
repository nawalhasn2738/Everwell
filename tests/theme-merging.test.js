import {test} from 'node:test';import assert from 'node:assert/strict';
import {mergeIdenticalThemeLabels,labelMergeAlgorithm} from '../src/analysis/theme-merging.js';
import {runAnalysis} from '../src/analysis/engine.js';
import {analysisConfig} from '../src/analysis/config.js';
import {ingestionConfig} from '../src/ingestion/config.js';
import {testProvider,memoryCache} from './fixtures/analysis-provider.js';
import {verifyAnalysisResult} from '../src/verification/analysis.js';
const units=[{id:'a:0',responseId:'a',text:'Support takes days to answer.',vector:[1,0]},{id:'b:0',responseId:'b',text:'Still waiting for the support reply.',vector:[0.9,0.1]}],clusters=units.map((u,i)=>({id:`t${i+1}`,units:[u],centroid:u.vector})),labels=clusters.map(c=>({id:c.id,label:'Support response times',description:'Support response feedback.',keep:true})),config={algorithm:labelMergeAlgorithm,dimensions:2};
test('exact-label experiment is opt-in and baseline cluster objects stay unchanged',()=>{
  assert.equal(analysisConfig({LLM_PROVIDER:'ollama'}).algorithm,'sentence-centroid-cosine-v1');assert.equal(analysisConfig({LLM_PROVIDER:'ollama'}).promptVersion,'everwell-analysis-v3-classification');
  const before=JSON.stringify({clusters,labels}),r=mergeIdenticalThemeLabels(clusters,labels,{...config,algorithm:'sentence-centroid-cosine-v1'});
  assert.equal(r.clusters,clusters);assert.deepEqual(r.merges,[]);assert.equal(JSON.stringify({clusters,labels}),before);
});
test('exact equal retained labels/descriptions merge with stable ID and source-unit ownership',()=>{
  const before=JSON.stringify({clusters,labels}),r=mergeIdenticalThemeLabels(clusters,labels,config);
  assert.equal(r.clusters.length,1);assert.equal(r.clusters[0].id,'t1');assert.deepEqual(r.clusters[0].units.map(u=>u.id),['a:0','b:0']);assert.deepEqual(r.merges,[{canonicalId:'t1',mergedIds:['t1','t2']}]);assert.equal(JSON.stringify({clusters,labels}),before);
  assert.ok(Math.abs(Math.hypot(...r.clusters[0].centroid)-1)<1e-10);
});
test('same generic label with different description, different case or excluded status does not merge',()=>{
  for(const change of [{description:'Different support experience.'},{label:'support response times'},{keep:false}]){
    const r=mergeIdenticalThemeLabels(clusters,[labels[0],{...labels[1],...change}],config);assert.equal(r.clusters.length,2);
  }
  assert.equal(mergeIdenticalThemeLabels(clusters,labels.map(l=>({...l,keep:false})),config).clusters.length,2);
});
test('merging preserves overlapping respondents and deduplicates only identical sentence-unit IDs',()=>{
  const r=mergeIdenticalThemeLabels([{...clusters[0],units:[units[0]]},{...clusters[1],units:[units[0],{...units[1],responseId:'a'}]}],labels,config);
  assert.equal(r.clusters[0].units.length,2);assert.equal(new Set(r.clusters[0].units.map(u=>u.responseId)).size,1);
});
test('missing source label is surfaced rather than inventing a merged topic',()=>{
  assert.throws(()=>mergeIdenticalThemeLabels(clusters,[labels[0]],config),/label missing/);
});
test('experimental engine merges before candidate assignment and still passes original publication verification',async()=>{
  const cfg={...analysisConfig({LLM_PROVIDER:'ollama'}),dimensions:2,algorithm:labelMergeAlgorithm,promptVersion:'everwell-analysis-v4-label-merge',classificationConfigVersion:'classification-config-v3-label-merge'};
  const responses=[['a','The interface feels cluttered.'],['b','The interface feels cluttered.'],['c','Support staff are helpful.'],['d','Support staff are helpful.']].map(([id,text])=>({id,text,generation:'Unknown',raw_values:{text}}));
  const provider=testProvider(2),original=provider.json;provider.json=async(p,s,i,d)=>p==='labels'?{themes:d.clusters.map(c=>({id:c.id,label:'Customer experience',description:'Feedback about the experience.',keep:true}))}:original(p,s,i,d);
  const settings=ingestionConfig({}),result=await runAnalysis({survey:{settings},responses,questionnaire:{},config:cfg,provider,cache:memoryCache()});
  assert.equal(result.themes.length,1);assert.equal(result.themes[0].count,4);assert.equal(result.diagnostics.mergedClusterCount,1);assert.equal(result.responses.length,4);assert.equal(verifyAnalysisResult(result,responses,settings,cfg).quotePassRate,1);
});
