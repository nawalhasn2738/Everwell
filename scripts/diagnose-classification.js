import 'dotenv/config';
import {analysisConfig} from '../src/analysis/config.js';
import {runClassificationDiagnostic} from './lib/classification-diagnostic.js';
import {artifactPrefix} from './lib/live-local-evaluation.js';
import {readFile} from 'node:fs/promises';
const batch=Number(process.argv.find(a=>a.startsWith('--batch='))?.split('=')[1]||'5');
if(![3,5,10].includes(batch))throw Error('Use --batch=5, --batch=3 or --batch=10');
const original=analysisConfig({...process.env,LLM_PROVIDER:'ollama',CLASSIFICATION_BATCH_SIZE:String(batch),OLLAMA_TIMEOUT_MS:'240000'});
let cacheConfig=original;
try{cacheConfig=JSON.parse(await readFile(`evaluation/${artifactPrefix(original)}-latest.json`,'utf8')).config;}catch(error){if(error.code!=='ENOENT')throw error;}
const variant=process.argv.find(a=>a.startsWith('--variant='))?.split('=')[1]||'baseline';
const limitArg=process.argv.find(a=>a.startsWith('--limit='));const batchLimit=limitArg?Number(limitArg.split('=')[1]):undefined;
const result=await runClassificationDiagnostic(original,{cacheConfig,variant,batchLimit});
console.log(JSON.stringify({file:result.file,status:result.report.status,config:result.report.config,elapsedSeconds:result.report.elapsedSeconds,
  calls:result.report.calls.map(c=>({accepted:c.accepted,rejection:c.rejection,coverage:c.coverage}))},null,2));
if(result.report.status!=='diagnostic-completed')process.exitCode=1;
