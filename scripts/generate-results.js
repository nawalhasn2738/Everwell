import {readFile,writeFile,readdir} from 'node:fs/promises';
import {sourceDataset} from './lib/live-local-evaluation.js';
import {resultsReport} from './lib/results-report.js';
import {hash} from '../src/analysis/util.js';
import {discoveryExperimentReport} from './lib/experiment-report.js';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const latest=await json('evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-latest.json');
const status=await json(`evaluation/${latest.files.status}`),example=await json('evaluation/quote-guard-r117-example.json');
let metrics=null;
if(status.scoring==='scored')metrics=await json(`evaluation/${latest.files.metrics}`);
let diagnosis=null;
if(metrics){try{diagnosis=await json(`evaluation/${latest.files.metrics.replace('-metrics.json','-error-analysis.json')}`);}catch(e){if(e.code!=='ENOENT')throw e;}}
// A reviewed score file is only used when it matches the exact saved analysis.
// Until then, reporting remains explicitly unscored, even after HTTP success.
const experiments=(await json('evaluation/diagnostic-summary-ollama-qwen2.5_7b-instruct-classification.json')).records;
const probeFiles=(await readdir('evaluation')).filter(f=>f.startsWith('live-local-ollama-qwen2.5_7b-instruct-')&&f.endsWith('-adversarial-probe.json')).sort();
const injection=probeFiles.length?await json(`evaluation/${probeFiles.at(-1)}`):null;
if(injection&&injection.sourceHash!==hash(await readFile('examples/adversarial-cases.json','utf8')))throw Error('Adversarial report source mismatch');
let discoveryReport='';try{discoveryReport=discoveryExperimentReport(await json('evaluation/discovery-experiments.json'));}catch(e){if(e.code!=='ENOENT')throw e;}
await writeFile('docs/RESULTS.md',resultsReport({status,example,experiments,metrics,injection,diagnosis,source:await sourceDataset()})+(discoveryReport?'\n'+discoveryReport:''));
console.log(JSON.stringify({file:'docs/RESULTS.md',run:latest.files.status,status:status.status,scoring:status.scoring}));
