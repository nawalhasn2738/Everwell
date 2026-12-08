import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {sourceDataset,artifactPrefix} from './lib/live-local-evaluation.js';
import {buildUnits} from '../src/analysis/units.js';
import {discoverClusters} from '../src/analysis/clustering.js';
import {validateLabels} from '../src/analysis/schemas.js';
import {hash,normalize} from '../src/analysis/util.js';
import {labelMergeExperimentConfig,mergePreview,registerDiscoveryExperiment} from './lib/merge-preview.js';
const j=async p=>JSON.parse(await readFile(p,'utf8'));
const l=await j('evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-latest.json'),o=await j('evaluation/'+l.files.analysis),s=await j('evaluation/'+l.files.status),m=await j('evaluation/'+l.files.metrics),a=await j('evaluation/'+l.files['alignment.template'].replace('-alignment.template.json','-alignment.json')),d=await sourceDataset();
if(s.scoring!=='scored'||a.reviewed!==true||a.analysisHash!==hash(o.result)||m.analysisHash!==a.analysisHash||d.sourceHash!==o.sourceHash)throw Error('Exact confirmed and scored baseline is required');
const current=await j(`tmp/${artifactPrefix(o.config)}-${hash({config:o.config,sourceHash:o.sourceHash})}-cache.json`),legacy=s.legacyCache?await j(s.legacyCache.file):{embeddings:{},llm:{}};
const embeddings={...legacy.embeddings,...current.embeddings};
const units=buildUnits(d.responses,o.config).units.map(u=>({...u,vector:normalize(embeddings[hash({provider:o.config.provider,model:o.config.embeddingModel,dimensions:o.config.dimensions,digest:hash(u.text)})],o.config.dimensions)}));
const clusters=(await discoverClusters(units,o.config)).clusters;
const labelled=Object.values({...legacy.llm,...current.llm}).filter(v=>Array.isArray(v?.themes)).find(v=>{try{validateLabels(v,clusters,{promptVersion:o.config.labelPromptVersion});return true;}catch{return false;}});
if(!labelled)throw Error('Verified baseline labels missing');
const config=labelMergeExperimentConfig(o.config),preview=mergePreview({clusters,labels:labelled.themes,sources:d.responses,config,sourceHash:d.sourceHash,baselineAnalysisHash:m.analysisHash});
preview.generatedAt=new Date().toISOString();preview.models=s.models;preview.hardware=s.hardware;
const dir='evaluation/experiments/C01-identical-label-merge';await mkdir(dir,{recursive:true});
const file=`${dir}/${artifactPrefix(config)}-preview.json`;await writeFile(file,JSON.stringify(preview,null,2)+'\n');
let log={};try{log=await j('evaluation/discovery-experiments.json');}catch(e){if(e.code!=='ENOENT')throw e;}
log.baseline={analysisFile:l.files.analysis,metricsFile:l.files.metrics,config:o.config,micro:m.micro,sentimentAccuracy:m.sentimentAccuracy,categories:m.categories};
log=registerDiscoveryExperiment(log,{id:'C01',change:'Merge retained clusters with exactly identical label AND description; excluded clusters stay separate.',config,baselineAnalysisHash:m.analysisHash,previewFile:file,
  status:'awaiting-new-alignment',classificationExecuted:false,qualityMetrics:null,promoted:false,
  retainCriteria:'After a full live run and confirmed alignment: improve micro F1 without reducing any category precision/recall or overall sentiment accuracy; otherwise revert the active experimental change. No threshold tuning.'});
await writeFile('evaluation/discovery-experiments.json',JSON.stringify(log,null,2)+'\n');
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('|','&#124;').replaceAll('\n',' ');
const markdown=`# C01 new-cluster review - preview only\n\n**Not a live experiment result.** No new model call/classification or quality score. Inputs are saved live baseline embeddings/labels. Assigned counts are unknown until the next full run.\n\nTarget model ${config.model}; embeddings ${config.embeddingModel} (${config.dimensions}d); algorithm ${config.algorithm}; intended classification contract ${config.promptVersion}; actual reused label prompt ${config.labelPromptVersion}.\n\nExact intended parameters: \`${JSON.stringify(config)}\`\n\nCandidate categories: ui_clutter, personalisation, pricing, trust, support_delay, or unmatched. Every new mapping is unset and reviewed=false.\n\n`+preview.clusters.map(c=>`## ${c.id}: ${esc(c.label)}\n\nCandidates: ${c.candidateSize}; assigned: not evaluated; ${c.keep?'retained candidate':'excluded'}. Origin clusters: ${c.sourceClusterIds.join(', ')}.\n\n${c.samples.map((v,i)=>`${i+1}. **${v.responseId}**: ${esc(v.text)}`).join('\n')}\n\n${c.samples.length<5?`Only ${c.samples.length} distinct exact-source samples available.\n\n`:''}Mapping: **unset**.\n`).join('\n');
await writeFile(file.replace('-preview.json','-review.md'),markdown);
console.log(JSON.stringify({file,requiresNewAlignment:preview.requiresNewAlignment,merges:preview.merges,clusters:preview.clusters.map(c=>({id:c.id,label:c.label,candidateSize:c.candidateSize,assignedSize:c.assignedSize,samples:c.samples})),reviewed:preview.reviewed,mappings:preview.mappings},null,2));
