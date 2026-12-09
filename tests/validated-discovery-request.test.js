import {test} from 'node:test';import assert from 'node:assert/strict';
import {validatedDiscoveryRequest} from '../scripts/lib/validated-discovery-request.js';
import {hash} from '../src/analysis/util.js';
const common={config:{model:'test',proposalRecoveryVersion:'source-ownership-feedback-v1'},sourceHash:'source',purpose:'propose',schema:{},instructions:'test instructions',data:{responses:[{id:'a',text:'Source text.'}]},saveCache:async()=>{},validate:value=>{if(value.quote!=='Source text.')throw Error('Proposal evidence is not owned by supplied source');return value;}};
test('discovery retries preserve rejected source proof, separate feedback cache identity and replay only validated resolution',async()=>{
  const cache={},events=[],rejected=[];let calls=0;const provider={json:async(p,s,i,data)=>{calls++;if(calls===1)return{quote:'Invented'};assert.equal(data.retryFeedback.rule,'SOURCE_QUOTE_OWNERSHIP');return{quote:'Source text.'};}};
  const args={...common,cache,provider,onAttempt:async e=>events.push(e),onRejected:async e=>rejected.push(e)};
  assert.equal((await validatedDiscoveryRequest(args)).quote,'Source text.');assert.equal(calls,2);assert.notEqual(events[0].requestKey,events[1].requestKey);assert.equal(rejected.length,1);assert.equal(cache[events[0].requestKey],undefined);
  await validatedDiscoveryRequest(args);assert.equal(calls,2);
});
test('accepted original first-request cache remains exact and revalidated under the recovery policy',async()=>{
  const {proposalRecoveryVersion,...config}=common.config;
  const key=hash({config,sourceHash:common.sourceHash,purpose:common.purpose,schema:common.schema,instructions:common.instructions,data:common.data});
  const result=await validatedDiscoveryRequest({...common,cache:{[key]:{quote:'Source text.'}},provider:{json:async()=>{throw Error('Unexpected model call');}}});assert.equal(result.quote,'Source text.');
});
test('persistent source violations exhaust three attempts without publishing accepted cache output',async()=>{
  const cache={};let calls=0;
  await assert.rejects(validatedDiscoveryRequest({...common,cache,provider:{json:async()=>{calls++;return{quote:'Invented'};}}}),/not owned/);assert.equal(calls,3);assert.deepEqual(cache,{});
});
