import 'dotenv/config';
import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {resolve} from 'node:path';
import {analysisConfig} from '../src/analysis/config.js';
import {artifactPrefix} from './lib/live-local-evaluation.js';
import {convertUciAmazon,syntheticPublicQuestionnaire} from './lib/uci-amazon-import.js';
const args=process.argv.slice(2),option=name=>args.find(a=>a.startsWith(`--${name}=`))?.slice(name.length+3);
const input=option('input')||'examples/public/amazon_cells_labelled.txt',output=option('output')||'examples/public-amazon.csv';
const statusFile=`evaluation/${artifactPrefix(analysisConfig({...process.env,LLM_PROVIDER:'ollama'}))}-public-amazon-status.json`;
await mkdir('evaluation',{recursive:true});let bytes;
try{bytes=await readFile(input);}catch(e){if(e.code!=='ENOENT')throw e;await writeFile(statusFile,JSON.stringify({status:'waiting for dataset',checkedAt:new Date().toISOString(),sourceFile:input,expectedRows:1000,questionnaire:syntheticPublicQuestionnaire,sentimentAccuracy:null,quoteVerificationPassRate:null,numberMatchPassRate:null,segmentViewStatus:'not live-tested; all-Unknown segment display issue identified in software inspection',note:'No live model call, no conversion or fixture quality substituted.'},null,2)+'\n');console.log(JSON.stringify({status:'waiting for dataset',input,statusFile}));process.exit(0);}
const outputs=[output,output+'.labels.json',output+'.import.json'];
if(outputs.some(path=>resolve(path)===resolve(input)))throw Error('Outputs must not overwrite original TSV');
for(const path of outputs){try{await access(path);throw Error('Output already exists: '+path);}catch(e){if(e.code!=='ENOENT')throw e;}}
const converted=convertUciAmazon(bytes);
await writeFile(output,converted.csv,{flag:'wx'});await writeFile(output+'.labels.json',JSON.stringify({sourceHash:converted.report.sourceHash,responses:converted.truth},null,2)+'\n',{flag:'wx'});await writeFile(output+'.import.json',JSON.stringify(converted.report,null,2)+'\n',{flag:'wx'});
await writeFile(statusFile,JSON.stringify({status:'imported; live evaluation not run',sourceFile:input,output,report:converted.report,sentimentAccuracy:null,quoteVerificationPassRate:null,numberMatchPassRate:null},null,2)+'\n');console.log(JSON.stringify({output,statusFile,...converted.report}));
