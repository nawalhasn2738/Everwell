import {readFile,writeFile,readdir} from 'node:fs/promises';
import {sourceDataset} from './lib/live-local-evaluation.js';
import {resultsReport} from './lib/results-report.js';
import {hash} from '../src/analysis/util.js';
import {discoveryExperimentReport} from './lib/experiment-report.js';
import {sentimentByCategory} from './lib/scored-errors.js';
import {followupReport} from './lib/followup-report.js';
import {executionReport} from './lib/execution-report.js';
import {resultsSummary} from './lib/results-summary.js';
import {requirementsSignoff} from './lib/requirements-signoff.js';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
let stopPlan=null;try{stopPlan=await json('evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-continuation-plan.json');}catch(e){if(e.code!=='ENOENT')throw e;}
const latest=await json('evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-latest.json');
const status=await json(`evaluation/${latest.files.status}`),example=await json('evaluation/quote-guard-r117-example.json');
let metrics=null;
if(status.scoring==='scored'){
  metrics=await json(`evaluation/${latest.files.metrics}`);
  const saved=await json(`evaluation/${latest.files.analysis}`),truth=await json('examples/synthetic-truth.json');
  metrics.sentimentByCategory=sentimentByCategory(saved.result,truth);
  const secondary=truth.responses.filter(r=>!r.themes.includes('personalisation'));
  metrics.secondaryExcludingPersonalisation={support:secondary.length,correct:secondary.filter(r=>saved.result.responses.find(p=>p.id===r.respondentId).sentiment===r.sentiment).length};
}
let diagnosis=null;
if(metrics){try{diagnosis=await json(`evaluation/${latest.files.metrics.replace('-metrics.json','-error-analysis.json')}`);}catch(e){if(e.code!=='ENOENT')throw e;}}
// A reviewed score file is only used when it matches the exact saved analysis.
// Until then, reporting remains explicitly unscored, even after HTTP success.
const experiments=(await json('evaluation/diagnostic-summary-ollama-qwen2.5_7b-instruct-classification.json')).records;
const probeFiles=(await readdir('evaluation')).filter(f=>f.startsWith('live-local-ollama-qwen2.5_7b-instruct-')&&f.endsWith('-adversarial-probe.json')).sort();
const injection=probeFiles.length?await json(`evaluation/${probeFiles.at(-1)}`):null;
if(injection&&injection.sourceHash!==hash(await readFile('examples/adversarial-cases.json','utf8')))throw Error('Adversarial report source mismatch');
let discoveryReport='';try{
  const log=await json('evaluation/discovery-experiments.json');
  discoveryReport=discoveryExperimentReport(log)+log.experiments.filter(r=>r.observedFindings).map(r=>`\n### ${r.id} observed limitation\n\n${r.observedFindings}\n`).join('');
}catch(e){if(e.code!=='ENOENT')throw e;}
let followup='',replay=null;
try{
  const log=await json('evaluation/discovery-experiments.json');
  const optional=async path=>{try{return await json(path);}catch(e){if(e.code!=='ENOENT')throw e;return null;}};
  replay=await optional('evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-cached-replay-and-scale.json');
  const discoveryManifest=await optional('evaluation/comparison-batched-llm/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-latest.json');
  let discovery=discoveryManifest?await json(discoveryManifest.statusFile):null;
  const alternativeStatus=discoveryManifest?.classificationStatusFile?await optional(discoveryManifest.classificationStatusFile):null;
  const alternativeMetrics=alternativeStatus?.status==='completed'?await json(discoveryManifest.classifiedMetricsFile):null;
  const confirmedReview=discoveryManifest?await optional(discoveryManifest.alignmentFile.replace('-alignment.template.json','-alignment.confirmed.json')):null;
  if(alternativeStatus)discovery={...discovery,status:alternativeStatus.status==='stopped-by-decision'?'extraction stage completed; classification not completed; not scored':alternativeStatus.status==='completed'?'classified-and-scored':`classification-${alternativeStatus.status}`};
  const discoveryReview=discovery?.status==='awaiting-new-alignment'?await json(discovery.alignmentFile):null;
  const amazon=await optional('evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-public-amazon-status.json');
  followup=followupReport({log,replay,baseline:metrics,baselineStatus:status,discovery,discoveryReview,confirmedReview,alternativeStatus,alternativeMetrics,amazon,stopped:stopPlan?.haltLongJobs===true});
}catch(e){if(e.code!=='ENOENT')throw e;}
let testing=null;try{testing=await json('evaluation/testing/status.json');}catch(e){if(e.code!=='ENOENT')throw e;}
const detailed=resultsReport({status,example,experiments,metrics,injection,diagnosis,source:await sourceDataset()})+(discoveryReport?'\n'+discoveryReport:'')+followup+await executionReport('live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d');
await writeFile('docs/RESULTS_APPENDIX.md','# Results appendix\n\nGenerated detailed evidence, raw parameter dumps and complete respondent error ID lists. [Readable summary](RESULTS.md).\n\n'+detailed);
await writeFile('docs/RESULTS.md',resultsSummary({metrics,status,injection,testing,replay}));
await writeFile('docs/REQUIREMENTS_SIGNOFF.md','# Requirement sign-off matrix\n\nGenerated by `node scripts/generate-results.js`.\n\n'+requirementsSignoff());
console.log(JSON.stringify({file:'docs/RESULTS.md',run:latest.files.status,status:status.status,scoring:status.scoring}));
