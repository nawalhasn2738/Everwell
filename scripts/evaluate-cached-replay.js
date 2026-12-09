// Backend reproducibility/scale only: no model calls, no fresh inference claim.
import {readFile,writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {loadExperimentContext} from './lib/targeted-experiments.js';
import {buildUnits} from '../src/analysis/units.js';
import {discoverClusters} from '../src/analysis/clustering.js';
import {hash} from '../src/analysis/util.js';
import {artifactPrefix,scoreOutput,hardware} from './lib/live-local-evaluation.js';
const c=await loadExperimentContext(),truth=JSON.parse(await readFile('examples/synthetic-truth.json','utf8'));
const prefix=artifactPrefix(c.output.config),measured=[];
const vectors=new Map(c.clusters.flatMap(cluster=>cluster.units.map(u=>[u.text,u.vector])));
// Include embedding units discarded by support filtering, not just labelled clusters.
const latest=JSON.parse(await readFile(`evaluation/${prefix}-latest.json`,'utf8'));
const status=JSON.parse(await readFile('evaluation/'+latest.files.status,'utf8'));
const cache=JSON.parse(await readFile(`tmp/${prefix}-${hash({config:c.output.config,sourceHash:c.output.sourceHash})}-cache.json`,'utf8'));
const legacy=status.legacyCache?JSON.parse(await readFile(status.legacyCache.file,'utf8')):{embeddings:{}};
const embeddings={...legacy.embeddings,...cache.embeddings};
for(const n of [300,1000]){
  const sources=Array.from({length:n},(_,i)=>({...c.dataset.responses[i%300],id:n===300?c.dataset.responses[i].id:`scale-${i+1}`}));
  for(let repetition=1;repetition<=3;repetition++){
    const start=performance.now();
    const units=buildUnits(sources,c.output.config).units.map(u=>({...u,vector:vectors.get(u.text)||embeddings[hash({provider:c.output.config.provider,model:c.output.config.embeddingModel,dimensions:c.output.config.dimensions,digest:hash(u.text)})]}));
    const result=await discoverClusters(units,c.output.config);
    measured.push({n,repetition,elapsedSeconds:(performance.now()-start)/1000,units:units.length,clusters:result.clusters.length,clusterFingerprint:hash(result.clusters.map(cluster=>({id:cluster.id,ids:cluster.units.map(u=>u.id)})))});
  }
}
const scoring=[];
for(let repetition=1;repetition<=3;repetition++){
  const start=performance.now(),metrics=scoreOutput(c.output,c.alignment,truth,c.dataset);
  scoring.push({repetition,elapsedSeconds:(performance.now()-start)/1000,fingerprint:hash({categories:metrics.categories,sentimentAccuracy:metrics.sentimentAccuracy,verification:metrics.verification})});
}
const average=n=>{const rows=measured.filter(r=>r.n===n);return rows.reduce((a,r)=>a+r.elapsedSeconds,0)/rows.length;};
const report={mode:'CACHED-BACKEND-REPLAY-NOT-INDEPENDENT-LIVE-REPRODUCIBILITY',generatedAt:new Date().toISOString(),config:c.output.config,hardware:hardware(),sourceHash:c.dataset.sourceHash,analysisHash:hash(c.output.result),newModelRequests:0,
  data:'300 original respondents; 1000 uses explicitly repeated source rows with new IDs for scale timing only. No quality truth or score exists for the expanded corpus.',measured,scoring,
  reproducibleClusters:[300,1000].every(n=>new Set(measured.filter(r=>r.n===n).map(r=>r.clusterFingerprint)).size===1),reproducibleScores:new Set(scoring.map(r=>r.fingerprint)).size===1,
  estimate5000:{scope:'Cached unit construction and clustering only; excludes embedding, labeling, classification, queue, database and HTTP. Linear extrapolation is not measured end-to-end latency.',seconds:average(1000)*5,method:'Mean cached 1000-row backend duration multiplied by five.'},
  historicalLive300Seconds:c.output.elapsedSeconds,limitations:['N=3 cached backend/scoring replay is not N=3 independent model inference.','Historical 300-row run was resumed and overlapped tests.','1000/5000 end-to-end fresh model timings remain unmeasured.','Model inference was active during these backend timings; they are not isolated performance benchmarks.']};
const path=`evaluation/${prefix}-cached-replay-and-scale.json`;await writeFile(path,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({file:path,reproducibleClusters:report.reproducibleClusters,reproducibleScores:report.reproducibleScores,mean300:average(300),mean1000:average(1000),estimate5000:report.estimate5000}));
