import {normalize} from './util.js';
export const labelMergeAlgorithm='sentence-centroid-cosine-v2-label-merge';
export function mergeIdenticalThemeLabels(clusters,labels,config){
  if(config.algorithm!==labelMergeAlgorithm)return{clusters,labels,merges:[]};
  const labelById=new Map(labels.map(label=>[label.id,label])),groups=[],byText=new Map();
  for(const cluster of clusters){
    const label=labelById.get(cluster.id);
    if(!label)throw Error('Cluster label missing before deterministic merge');
    // Excluded content stays separate. Exact equality is conservative: no
    // similarity threshold, truth category or model-generated count is used.
    const key=label.keep?JSON.stringify([label.label,label.description]):null;
    let group=key===null?null:byText.get(key);
    if(!group){group=[];groups.push(group);if(key!==null)byText.set(key,group);}
    group.push(cluster);
  }
  const merges=[];
  const merged=groups.map(group=>{
    if(group.length===1)return group[0];
    const canonical=group[0],units=[...new Map(group.flatMap(c=>c.units).map(u=>[u.id,u])).values()];
    const sum=Array(config.dimensions).fill(0);for(const unit of units)for(let i=0;i<sum.length;i++)sum[i]+=unit.vector[i];
    merges.push({canonicalId:canonical.id,mergedIds:group.map(c=>c.id)});
    return{...canonical,units,centroid:normalize(sum,config.dimensions)};
  });
  return{clusters:merged,labels:merged.map(c=>labelById.get(c.id)),merges};
}
