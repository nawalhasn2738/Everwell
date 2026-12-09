import {validateLabels} from '../../src/analysis/schemas.js';
import {quoteExists} from '../../src/verification/quotes.js';
import {hash} from '../../src/analysis/util.js';
const object=properties=>({type:'object',additionalProperties:false,required:Object.keys(properties),properties});
const label={type:'string',minLength:1,maxLength:64},description={type:'string',minLength:1,maxLength:160};
export function validateComparisonIdentity(reference,dataset,config){
  const keys=['provider','model','embeddingModel','dimensions','promptVersion','classificationPolicyVersion','classificationConfigVersion','classificationBatchSize','ollamaOptions'];
  if(reference.sourceHash!==dataset.sourceHash||keys.some(key=>hash(reference.config[key])!==hash(config[key])))throw Error('Comparison requires the exact baseline source, models and classification configuration');
}
export function extractionSchema(responses,maxThemes){return object({themes:{type:'array',maxItems:maxThemes,items:object({label,description,samples:{type:'array',minItems:2,maxItems:2,items:object({responseId:{type:'string',enum:responses.map(r=>r.id)},text:{type:'string',minLength:8,maxLength:500}})}})}});}
export function validateProposals(value,responses,batchIndex){
  if(!Array.isArray(value?.themes))throw Error('Proposal schema mismatch');
  const themes=value.themes.map((theme,i)=>({...theme,id:`b${batchIndex}-p${i+1}`,keep:true}));
  validateLabels({themes:themes.map(({samples,...t})=>t)},themes.map(t=>({id:t.id})),{promptVersion:'everwell-analysis-v2-labels'});
  for(const theme of themes){
    if(theme.samples.length!==2||new Set(theme.samples.map(s=>s.responseId)).size!==2)throw Error('Proposals require two distinct source respondents');
    for(const sample of theme.samples){const source=responses.find(r=>r.id===sample.responseId);if(!source||!source.text.includes(sample.text)||!quoteExists(sample.text,source))throw Error('Proposal evidence is not owned by supplied source');}
  }
  return themes;
}
export function mergeSchema(proposals,maxThemes){return object({groups:{type:'array',maxItems:maxThemes,items:object({label,description,proposalIds:{type:'array',minItems:1,maxItems:proposals.length,items:{type:'string',enum:proposals.map(t=>t.id)}}})}});}
export function mergeChecklistSchema(proposals,maxThemes){return object({groups:{type:'array',minItems:1,maxItems:maxThemes,items:object({label,description})},assignments:{type:'array',minItems:proposals.length,maxItems:proposals.length,items:object({proposalId:{type:'string',enum:proposals.map(p=>p.id)},groupIndex:{type:'integer',minimum:0,maximum:maxThemes-1}})}});}
export function validateChecklistMerge(value,proposals){
  if(!Array.isArray(value?.groups)||!value.groups.length||!Array.isArray(value.assignments)||value.assignments.length!==proposals.length||value.assignments.some(a=>!Number.isInteger(a.groupIndex)||a.groupIndex<0||a.groupIndex>=value.groups.length))throw Error('Merge checklist coverage/group index mismatch');
  const groups=value.groups.map((g,i)=>({...g,proposalIds:value.assignments.filter(a=>a.groupIndex===i).map(a=>a.proposalId)}));
  if(groups.some(g=>!g.proposalIds.length))throw Error('Merge checklist has an empty group');
  return validateMerged({groups},proposals); // Identical original acceptance check.
}
export function mergeAssignmentMapSchema(proposals,maxThemes){
  return object({groups:mergeChecklistSchema(proposals,maxThemes).properties.groups,assignments:object(Object.fromEntries(proposals.map(p=>[p.id,{type:'integer',minimum:0,maximum:maxThemes-1}])))});
}
export function validateAssignmentMapMerge(value,proposals){
  if(!value?.assignments||typeof value.assignments!=='object'||Array.isArray(value.assignments))throw Error('Merge requires an explicit ID-keyed assignment object');
  return validateChecklistMerge({groups:value.groups,assignments:Object.entries(value.assignments).map(([proposalId,groupIndex])=>({proposalId,groupIndex}))},proposals);
}
export function validateMerged(value,proposals){
  if(!Array.isArray(value?.groups))throw Error('Merge schema mismatch');
  const actual=value.groups.flatMap(g=>g.proposalIds),expected=proposals.map(t=>t.id);
  if(actual.length!==expected.length||new Set(actual).size!==expected.length||expected.some(id=>!actual.includes(id)))throw Error('Merge must cover every proposal exactly once; no invented/duplicate IDs');
  const groups=value.groups.map((g,i)=>({...g,id:`d${i+1}`,keep:true}));
  validateLabels({themes:groups.map(({proposalIds,...t})=>t)},groups.map(g=>({id:g.id})),{promptVersion:'everwell-analysis-v2-labels'});
  return groups.map(group=>({...group,samples:[...new Map(group.proposalIds.flatMap(id=>proposals.find(p=>p.id===id).samples).map(s=>[s.responseId,s])).values()]}));
}
export function discoveryReviewArtifact(groups,sourceHash,config){
  const reviewSamples=samples=>{
    const chosen=[],ids=new Set(),texts=new Set();
    for(const sample of samples)if(!texts.has(sample.text)&&chosen.length<5){chosen.push(sample);ids.add(sample.responseId);texts.add(sample.text);}
    for(const sample of samples)if(!ids.has(sample.responseId)&&chosen.length<5){chosen.push(sample);ids.add(sample.responseId);}
    return chosen;
  };
  return{mode:'LIVE-BATCHED-LLM-DISCOVERY-AWAITING-ALIGNMENT-NOT-SCORED',sourceHash,config,clusterFingerprint:hash(groups),reviewed:false,categories:['ui_clutter','personalisation','pricing','trust','support_delay'],mappings:Object.fromEntries(groups.map(g=>[g.id,null])),clusters:groups.map(g=>({...g,evidenceRespondents:g.samples.length,assignedSize:null,samples:reviewSamples(g.samples)})),
    candidatePolicy:'After user alignment confirmation, every retained merged theme is a candidate for each substantive respondent; the SAME classification/quote/coverage guards and backend statistics must be used. No classification performed yet.',
    sizeLimitation:'Evidence respondents are distinct sampled source respondents from proposals, not final cluster membership or population prevalence.'};
}
