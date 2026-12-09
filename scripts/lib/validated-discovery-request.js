import {hash} from '../../src/analysis/util.js';
export async function validatedDiscoveryRequest({config,sourceHash,purpose,schema,instructions,data,validate,provider,cache,saveCache,onAttempt=async()=>{},onRejected=async()=>{}}){
  // Recovery orchestration does not change an accepted first request. Preserve
  // its exact old request identity; feedback requests have distinct identities.
  const {proposalRecoveryVersion,mergeContractVersion,...requestConfig}=config;
  const keyFor=input=>hash({config:requestConfig,sourceHash,purpose,schema,instructions,data:input});
  const baseKey=keyFor(data),indexKey=hash({kind:'validated-discovery-feedback-resolution-v1',baseKey,proposalRecoveryVersion});
  const found=cache[indexKey];
  if(found?.feedback&&found.requestKey===keyFor({...data,retryFeedback:found.feedback})&&cache[found.requestKey]){
    try{const result=validate(cache[found.requestKey]);await onAttempt({purpose,cacheHit:true,accepted:true,requestKey:found.requestKey,recoveryVersion:proposalRecoveryVersion});return result;}catch{}
  }
  if(cache[baseKey]){
    try{const result=validate(cache[baseKey]);await onAttempt({purpose,cacheHit:true,accepted:true,requestKey:baseKey});return result;}catch{}
  }
  let feedback;
  for(let attempt=1;attempt<=3;attempt++){
    const input=feedback?{...data,retryFeedback:feedback}:data,key=keyFor(input);let generated;
    try{
      generated=await provider.json(purpose,schema,instructions,input);const result=validate(generated);
      cache[key]=generated;if(feedback)cache[indexKey]={requestKey:key,feedback};await saveCache();
      await onAttempt({purpose,attempt,accepted:true,requestKey:key,feedback:!!feedback});return result;
    }catch(error){
      await onRejected({purpose,attempt,value:generated??null});
      await onAttempt({purpose,attempt,accepted:false,requestKey:key,reason:error.message,feedback:!!feedback});
      if(attempt===3||error.status&&!error.retryable)throw error;
      if(generated||/schema|structured JSON/i.test(error.message))feedback={rule:/owned|source|sample/i.test(error.message)?'SOURCE_QUOTE_OWNERSHIP':/coverage|proposal.*ID/i.test(error.message)?'PROPOSAL_ID_COVERAGE':'THEME_TEXT_OR_SCHEMA',backendValidationError:error.message,previousOutput:generated??null};
    }
  }
}
