import {hash} from '../../src/analysis/util.js';
import {quoteExists} from '../../src/verification/quotes.js';
import {mergeIdenticalThemeLabels,labelMergeAlgorithm} from '../../src/analysis/theme-merging.js';
export function labelMergeExperimentConfig(baseline){
  return{...baseline,algorithm:labelMergeAlgorithm,promptVersion:'everwell-analysis-v4-label-merge',classificationConfigVersion:'classification-config-v3-label-merge'};
}
export function mergePreview({clusters,labels,sources,config,sourceHash,baselineAnalysisHash}){
  const merged=mergeIdenticalThemeLabels(clusters,labels,config),sourceById=new Map(sources.map(r=>[r.id,r]));
  for(const cluster of clusters)for(const unit of cluster.units)if(!sourceById.get(unit.responseId)?.text.includes(unit.text))throw Error('Preview unit/source linkage mismatch');
  const rows=merged.clusters.map(cluster=>{
    const label=merged.labels.find(l=>l.id===cluster.id),originIds=merged.merges.find(m=>m.canonicalId===cluster.id)?.mergedIds||[cluster.id];
    const seen=new Set(),samples=[];
    const add=unit=>{if(unit&&!seen.has(unit.responseId)&&quoteExists(unit.text,sourceById.get(unit.responseId))){seen.add(unit.responseId);samples.push({responseId:unit.responseId,text:unit.text});}};
    // Show both original clusters when a merge occurred, rather than hiding
    // the smaller/sarcastic subgroup behind five identical larger-group rows.
    for(const id of originIds){const origin=clusters.find(c=>c.id===id);add(origin.units.find(u=>!seen.has(u.responseId)&&quoteExists(u.text,sourceById.get(u.responseId))));}
    for(const unit of cluster.units){if(samples.length>=5)break;add(unit);}
    return{id:cluster.id,label:label.label,description:label.description,keep:label.keep,sourceClusterIds:originIds,candidateSize:new Set(cluster.units.map(u=>u.responseId)).size,assignedSize:null,samples};
  });
  const signature=items=>hash(items.map(c=>({id:c.id,units:c.units.map(u=>({id:u.id,responseId:u.responseId,textHash:hash(u.text)}))})));
  return {mode:'DETERMINISTIC-MERGE-PREVIEW-NOT-LIVE-BENCHMARK',inputProvenance:'Saved live nomic embeddings and Qwen v2 labels; no new model call or classification',config,
    classificationPromptStatus:'v4 is planned for future classification; trusted wording is unchanged and merged-candidate representation is versioned',sourceHash,baselineAnalysisHash,
    baselineClusterFingerprint:signature(clusters),clusterFingerprint:signature(merged.clusters),requiresNewAlignment:merged.merges.length>0,merges:merged.merges,clusters:rows,
    reviewed:false,mappings:Object.fromEntries(rows.filter(r=>r.keep).map(r=>[r.id,null])),qualityMetrics:null};
}
export function registerDiscoveryExperiment(log,row){
  const records=log?.experiments||[],old=records.find(r=>r.id===row.id);
  const maximum=log?.maxExperiments??5;
  if(!Number.isInteger(maximum)||maximum<1||maximum>5)throw Error('Invalid experiment limit');
  if(old&&(old.baselineAnalysisHash!==row.baselineAnalysisHash||hash(old.config)!==hash(row.config)))throw Error('Experiment ID cannot be reused for a different version/input');
  if(!old&&records.length>=maximum)throw Error(maximum===5?'Maximum five discovery experiments':`Maximum ${maximum} authorized discovery experiments`);
  return{...log,maxExperiments:maximum,experiments:old?records.map(r=>r.id===row.id?row:r):[...records,row]};
}
