import {hash} from '../../src/analysis/util.js';
import {classifyBatch} from '../../src/analysis/classification.js';

export function compatibleLegacyConfig(current,previous){
  if(current.classificationPolicyVersion!=='id-complete-v2-split'||previous?.classificationPolicyVersion!=='id-complete-v1')return false;
  const strip=config=>Object.fromEntries(Object.entries(config).filter(([key])=>!['classificationPolicyVersion','classificationConfigVersion'].includes(key)));
  return hash(strip(current))===hash(strip(previous));
}
export function legacyClassificationReplay(config,cache,onReplay=async()=>{}){
  return async args=>{
    const found=await classifyBatch({...args,config,cache,cacheOnly:true});
    if(!found)return null;
    await onReplay({policy:config.classificationPolicyVersion,prompt:config.promptVersion,submittedIds:args.inputs.map(r=>r.id),outcome:'revalidated-legacy-cache',relabelled:false});
    return {...found,legacyPolicy:config.classificationPolicyVersion};
  };
}
