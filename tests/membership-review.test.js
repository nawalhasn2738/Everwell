import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runAnalysis } from '../src/analysis/engine.js';
import { analysisConfig } from '../src/analysis/config.js';
import { ingestionConfig } from '../src/ingestion/config.js';
import { validateMembershipReview } from '../src/analysis/membership-review.js';
import { verifyAnalysisResult } from '../src/verification/analysis.js';
import { testProvider, memoryCache } from './fixtures/analysis-provider.js';

test('membership decisions reject missing, duplicate, foreign, nonboolean and extra-field output',()=>{
  const members=[{id:'one'},{id:'two'}], valid={members:[{id:'one',reason:'Supported subject',on_topic:true},{id:'two',reason:'Different subject',on_topic:false}]};
  validateMembershipReview(valid,members);
  for(const value of [null,{}, {members:valid.members.slice(1)}, {members:[valid.members[0],valid.members[0]]}, {members:[valid.members[0],{id:'foreign',supported:true}]}, {members:[valid.members[0],{id:'two',supported:'true'}]}, {...valid,extra:1}]) assert.throws(()=>validateMembershipReview(value,members),/coverage/);
});

test('a separate topic review only removes unsupported memberships, preserves polarity/coverage and gates publication',async()=>{
  const config={...analysisConfig({LLM_PROVIDER:'ollama'}),provenanceVersion:undefined}, settings=ingestionConfig({});
  const responses=[
    {id:'a',text:'The sidebar is cluttered and difficult to navigate.',generation:'Unknown'},
    {id:'b',text:'Navigating the cluttered sidebar is slow.',generation:'Unknown'},
    {id:'c',text:'I want different colours for the home page.',generation:'Unknown'},
  ];
  const provider=testProvider(768), original=provider.json.bind(provider); let reviews=0;
  provider.json=async(purpose,schema,instructions,data)=>{
    if(purpose!=='membership_review')return original(purpose,schema,instructions,data);
    reviews++; return {members:data.members.map(m=>({id:m.id,reason:'Software fixture topic comparison',on_topic:m.id!=='c'}))};
  };
  const cache=memoryCache(), args={survey:{settings},responses,questionnaire:{},config,provider,cache};
  const result=await runAnalysis(args);
  assert.equal(result.responses.length,3); assert.equal(result.responses.find(r=>r.id==='c').sentiment,'neutral');
  assert.equal(result.responses.find(r=>r.id==='c').themes.length,0);
  assert.equal(result.themes[0].count,2); assert.equal(result.diagnostics.membershipsRejected,1);
  assert.ok(reviews>0); verifyAnalysisResult(result,responses,settings,config);
  const before=reviews; await runAnalysis(args); assert.equal(reviews,before);
  for(const mutate of [r=>delete r.membershipReview,r=>{r.membershipReview.decisions[0].supported=false;},r=>{r.membershipReview.decisions[0].evidence='fabricated source quote';},r=>{r.membershipReview.decisions.push(r.membershipReview.decisions[0]);}]) {
    const forged=structuredClone(result); mutate(forged); assert.throws(()=>verifyAnalysisResult(forged,responses,settings,config),/verification failed/);
  }
  const legacy={...config};delete legacy.membershipReviewVersion;
  const historical=await runAnalysis({...args,config:legacy,cache:memoryCache()});
  assert.equal(historical.membershipReview,undefined); assert.equal(historical.themes[0].count,3);
  verifyAnalysisResult(historical,responses,settings,legacy);
  await assert.rejects(runAnalysis({...args,cache:memoryCache(),provider:{...provider,json:async(purpose,...rest)=>purpose==='membership_review'?{members:[]}:original(purpose,...rest)}}),/coverage/);
});

test('large repeated surveys reuse only exact source/quote decisions while retaining every respondent ledger entry',async()=>{
  const config=analysisConfig({LLM_PROVIDER:'ollama'}), settings=ingestionConfig({}), provider=testProvider(768);
  const responses=Array.from({length:12},(_,i)=>({id:`row-${i}`,text:'The interface is cluttered and slow.',generation:'Unknown'}));
  const original=provider.json.bind(provider); let submitted=0;
  provider.json=async(purpose,...args)=>{if(purpose==='membership_review')submitted+=args[2].members.length;return original(purpose,...args);};
  const result=await runAnalysis({survey:{settings},responses,questionnaire:{},config,provider,cache:memoryCache()});
  assert.equal(submitted,1);assert.equal(result.responses.length,12);assert.equal(result.membershipReview.decisions.length,12);
  assert.equal(new Set(result.membershipReview.decisions.map(d=>d.responseId)).size,12);assert.equal(result.membershipReview.reusedDecisions,11);
  verifyAnalysisResult(result,responses,settings,config);
});
