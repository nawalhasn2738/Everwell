import {test} from 'node:test';import assert from 'node:assert/strict';
import {runAnalysis,analysisSafety} from '../src/analysis/engine.js';import {classifyResponseInputs} from '../src/analysis/classify-responses.js';import {finalizeClassifications} from '../src/analysis/finalize-classifications.js';
import {analysisConfig} from '../src/analysis/config.js';import {ingestionConfig} from '../src/ingestion/config.js';import {testProvider} from './fixtures/analysis-provider.js';
const memory=()=>{const embeddings={},llm={};return{getEmbedding:async k=>embeddings[k],putEmbedding:async(k,v)=>embeddings[k]=v,getLlm:async k=>llm[k],putLlm:async(k,v)=>llm[k]=v};};
test('both discovery approaches share identical classifier request, source guard and backend counting code',async()=>{
  const responses=['a','b','c','d'].map(id=>({id,generation:'Unknown',text:'The UI feels cluttered and checkout has too many steps.'})),config=analysisConfig({}),settings=ingestionConfig({}),calls=[];
  const original=testProvider(),provider={...original,json:async(...args)=>{if(args[0]==='classify')calls.push(structuredClone(args));return original.json(...args);}};
  const result=await runAnalysis({survey:{settings},responses,questionnaire:{},config,provider,cache:memory()});
  const first=structuredClone(calls),data=first[0][3];calls.length=0;
  const classified=await classifyResponseInputs({inputs:data.responses.map(r=>({...r,source:responses.find(s=>s.id===r.id)})),responses,labels:data.themes,questionnaire:{},config,provider,cache:memory(),safety:analysisSafety});
  assert.deepEqual(calls,first);const finalized=finalizeClassifications({responses,labels:data.themes,classifications:classified.classifications,settings,config,diagnostics:structuredClone(result.diagnostics)});assert.deepEqual(finalized,result);
});
test('discovery review gate runs before any classification model request',async()=>{
  let classCalls=0,reviewCalls=0;const model=testProvider(),provider={...model,json:async(...args)=>{if(args[0]==='classify')classCalls++;return model.json(...args);}};
  const responses=['a','b'].map(id=>({id,generation:'Unknown',text:'The UI feels cluttered and checkout has too many steps.'}));
  await assert.rejects(runAnalysis({survey:{settings:ingestionConfig({})},responses,questionnaire:{},config:analysisConfig({}),provider,cache:memory(),beforeClassification:async({inputs,labels})=>{reviewCalls++;assert.equal(inputs.length,2);assert.equal(labels.length,1);throw Error('New alignment required');}}),/New alignment/);
  assert.equal(classCalls,0);assert.equal(reviewCalls,1);
});
