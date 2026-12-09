import 'dotenv/config';
import {readFile,writeFile,mkdir,open,copyFile,constants,rename,unlink,readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {analysisConfig} from '../src/analysis/config.js';
import {artifactPrefix} from './lib/live-local-evaluation.js';
import {trimContinuationPlan,jobEstimate,terminalJobStatus} from './lib/continuation-policy.js';
const config=analysisConfig({...process.env,LLM_PROVIDER:'ollama'});
const prefix=artifactPrefix(config),manifestPath=`evaluation/comparison-batched-llm/${prefix}-latest.json`,planFile=`evaluation/${prefix}-continuation-plan.json`,json=async p=>JSON.parse(await readFile(p,'utf8'));
try{if((await json(planFile)).haltLongJobs)throw Error('Long evaluation jobs were stopped by user decision; refusing to restart them.');}catch(e){if(e.code!=='ENOENT')throw e;}
await mkdir('tmp',{recursive:true});await mkdir('docs/history',{recursive:true});
const lockFile=planFile.replace('.json','.lock.json');
try{await writeFile(lockFile,JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()}),{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;const old=await json(lockFile);let alive=true;try{process.kill(old.pid,0);}catch(error){if(error.code==='ESRCH')alive=false;else throw error;}if(alive)throw Error('A continuation runner is already active');await unlink(lockFile);await writeFile(lockFile,JSON.stringify({pid:process.pid}),{flag:'wx'});}
let plan;try{plan=await json(planFile);}catch(e){if(e.code!=='ENOENT')throw e;plan={createdAt:new Date().toISOString(),config,status:'running',jobs:[]};await copyFile('docs/PROGRESS.md','docs/history/PROGRESS-before-final-evaluation.md',constants.COPYFILE_EXCL).catch(e=>{if(e.code!=='EEXIST')throw e;});}
trimContinuationPlan(plan);plan.status='running';
let serial=Promise.resolve();
const atomic=(path,text)=>{const next=serial.catch(()=>{}).then(async()=>{await writeFile(path+'.next',text);await rename(path+'.next',path);});serial=next;return next;};
const save=async()=>{plan.updatedAt=new Date().toISOString();await atomic(planFile,JSON.stringify(plan,null,2)+'\n');};
async function optional(path){try{return await json(path);}catch(e){if(e.code!=='ENOENT')throw e;return null;}}
async function progress(){
  const m=await json(manifestPath),d=await optional(m.classificationStatusFile),tests=await optional(`evaluation/${prefix}-regression.json`);
  const dj=plan.jobs.find(j=>j.id==='D-initial-classification');if(dj&&d)Object.assign(dj,{status:terminalJobStatus(d.status,d.status==='running'?null:d.status==='completed'?0:1),detail:d.reason||`engine stage ${d.progress??'unknown'}%; ${d.requestCounts.total} HTTP requests`});if(dj&&d?.status==='running')dj.status='running';
  const current=plan.currentJob&&/^(A-repro-|E-amazon)/.test(plan.currentJob)?await optional(`evaluation/jobs/${prefix}-${plan.currentJob}-status.json`):null;
  if(current){const j=plan.jobs.find(j=>j.id===plan.currentJob);if(j)j.detail=`${current.stage||current.status} ${current.progress??''}%; ${current.elapsedSeconds?.toFixed(1)}s, ${current.requestCounts.total} HTTP. ${current.reason||''}`.trim();}
  const rows=plan.jobs.map(j=>`| ${j.id} | ${j.status} | ${j.estimate} | ${(j.detail||'').replaceAll('|','/').replaceAll('\n',' ')} |`).join('\n');
  const text=`# Everwell progress\n\nUpdated ${new Date().toISOString()} (UTC; local timezone Asia/Karachi).\n\nBaseline headline: **72.67%** overall sentiment accuracy. Repeated synthetic sentence templates validate this pipeline benchmark, not real-language performance. Trust has only three respondents.\n\n## Current execution\n\nPlan: **${plan.status}**. Current job: **${plan.currentJob||'none'}**. Model jobs are serialized. Estimates are logged before each starts and may be exceeded by guarded retries.\n\nD alternative classification: **${d?.status||'not started'}**, engine stage ${d?.progress??'unavailable'}%, checkpoint elapsed ${d?.elapsedSeconds?.toFixed(1)??'unavailable'} seconds. The engine percentage is not respondent completion.\n\nThe user confirmed d1/d3 -> ui_clutter; d2/d4/d6 -> support_delay; d5 -> personalisation; d7 -> pricing. No trust mapping. r-087 remains a confirmed discovery-evidence support false positive; final classification memberships are never forced.\n\n## C results\n\nC01 stopped unmeasured as requested. C02 recovered all six secondary support omissions; all six were multi-topic. C02 was designed after inspecting these six cases on the SAME synthetic corpus: its 100% is NOT independent evidence. C03 is a documented negative result: 73.00% versus 72.67%, one corrected respondent (r-146), 81/97 personalisation still wrong. Production defaults unchanged.\n\n## Results display and tests\n\nWithout age/birth-year mapping, Results shows segment view unavailable and no generation tables. With-age mappings retain existing tables. Stored counts, guards and statistical definitions are unchanged. Full regression: ${tests?`${tests.pass}/${tests.tests} passing, ${tests.fail} failures; ${tests.completedAt}`:'pending current test run'}.\n\n## Trimmed ordered queue\n\n| Job | Status | Estimate before start | Detail |\n| --- | --- | --- | --- |\n${rows}\n\nB repeats, A-repro-3 and dedicated timing-300/timing-1000 are skipped by user instruction; their old registry entries remain in removedJobs. After normal retries, a failed job is marked blocked and the next job proceeds. A changed discovery alignment halts all further model jobs for user review.\n\nReproducibility is approach (a) only, N=2 fresh independent runs in distinct caches. Temperature 0 with a fixed seed makes close agreement expected; repeated runs use the SAME 300 respondents and are not an independent language benchmark. Labels and counts are compared with baseline and each other.\n\nTiming reuses measured end-to-end A-repro 300-row durations. 1000/5000-row figures are linear extrapolations only, never measurements. Cached clustering-only timing remains a separate diagnostic.\n\n## Public source and documented subset\n\nThe unmodified official UCI Amazon source and full 1000-row import are retained. Provenance/checksum: examples/public/amazon-source.json. Evaluation uses ONLY the FIRST 300 data rows in original TSV order (one-based rows 1–300), no shuffle, balancing or label-based selection: uci-amazon-0001 through uci-amazon-0300. Original binary labels remain separate from model input and unchanged. The questionnaire is explicitly synthetic. No age mapping or invented segments. Themes get qualitative review only, no theme precision/recall.\n\nThe public report includes sentiment accuracy against original UCI labels, quote/number pass rates, the actual no-segment rendering check, and what broke. Short sentences, binary labels and no demographics limit interpretation.\n\n## Safeguards and evidence\n\nOriginal truth, source/quote/coverage guards, thresholds, RLS and queue application logic remain unchanged. Only the evaluation job schedule is reduced. Rejected model attempts remain recorded. The old blocked OpenAI status is untouched; no mock result substitutes for live evidence.\n\nReport: [RESULTS.md](RESULTS.md). Registry: [continuation plan](../${planFile}). Prior history: [archived progress](history/PROGRESS-before-final-evaluation.md).\n`;
  await atomic('docs/PROGRESS.md',text);await save();
}
const refresh=setInterval(()=>progress().catch(e=>console.error('Progress update failed: '+e.message)),45000);
async function command(id,args,{unregistered=false}={}){
  let job=plan.jobs.find(j=>j.id===id);if(job&&['completed','blocked','awaiting-new-alignment'].includes(job.status))return job;
  if(!job){job={id,status:'running',args};if(!unregistered)plan.jobs.push(job);}Object.assign(job,{status:'running',args,estimate:jobEstimate(id),estimateRecordedAt:new Date().toISOString(),startedAt:job.startedAt||new Date().toISOString()});plan.currentJob=id;await progress();
  console.log(`${job.estimateRecordedAt} BEFORE ${id}: ${job.estimate}`);
  const log=`tmp/${prefix}-${id}-execution.txt`;job.log=log;let handle;
  try{
    handle=await open(log,'a');await save();
    const exitCode=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,args,{cwd:process.cwd(),env:{...process.env,LLM_PROVIDER:'ollama'},stdio:['ignore',handle.fd,handle.fd],windowsHide:true});job.pid=child.pid;save().catch(reject);child.once('error',reject);child.once('exit',code=>resolve(code??1));});
    const state=/^(A-repro-|E-amazon)/.test(id)?await optional(`evaluation/jobs/${prefix}-${id}-status.json`):null;
    job.exitCode=exitCode;job.status=terminalJobStatus(state?.status,exitCode);if(state?.reason)job.detail=state.reason;if(state?.reviewFile)job.reviewFile=state.reviewFile;
    if(id==='live-injection'&&job.status==='completed'){
      for(const file of (await readdir('evaluation')).filter(f=>f.startsWith(prefix)&&f.endsWith('-adversarial-probe.json')).sort().reverse()){
        const report=await json('evaluation/'+file);if(report.startedAt>=job.startedAt){job.resultFile='evaluation/'+file;break;}
      }
      if(!job.resultFile){job.status='blocked';job.detail='Process exited without a new live injection report.';}
    }
    if(job.status==='blocked'&&!job.detail)job.detail=`Exit ${exitCode}; see ${log}. Normal model retries are retained; continuing to next job.`;
  }catch(e){job.status='blocked';job.detail=`Job launch/artifact error: ${e.message}`;}finally{await handle?.close();job.finishedAt=new Date().toISOString();await progress();}
  return job;
}
async function regenerate(){await command('regenerate-results',['scripts/generate-results.js']);}
async function refreshReport(){
  const report=spawn(process.execPath,['scripts/generate-results.js'],{env:{...process.env,LLM_PROVIDER:'ollama'},stdio:'ignore',windowsHide:true});
  const code=await new Promise(resolve=>{report.once('exit',resolve);report.once('error',()=>resolve(1));});
  if(code!==0){plan.reportRefreshError='Report refresh failed; final regeneration is still scheduled.';await save();}
}
try{
  plan.currentJob='D-initial-classification';const dj=plan.jobs.find(j=>j.id===plan.currentJob);dj.estimateRecordedAt=new Date().toISOString();await progress();
  console.log(`Updated estimate for already-running D: ${dj.estimate}`);
  const original=await json(manifestPath);let ds=await json(original.classificationStatusFile);
  while(ds.status==='running'){
    await new Promise(resolve=>setTimeout(resolve,15000));const current=await json(manifestPath);if(current.classificationStatusFile!==original.classificationStatusFile)throw Error('Another D classification replaced the watched run; stop to avoid concurrent model jobs');ds=await json(original.classificationStatusFile);
  }
  if(ds.status==='failed'&&ds.reason?.startsWith('Six-hour budget exceeded')){
    dj.resumeEstimate=jobEstimate('D-budget-resume');dj.resumeEstimateRecordedAt=new Date().toISOString();await save();
    await command('D-budget-resume',['scripts/classify-batched-discovery.js'],{unregistered:true});
    const resumed=await json(manifestPath);ds=await json(resumed.classificationStatusFile);
  }
  const finalDManifest=await json(manifestPath);Object.assign(dj,{status:terminalJobStatus(ds.status,ds.status==='completed'?0:1),detail:ds.reason||'Full 300-row classification and scoring finished',statusFile:finalDManifest.classificationStatusFile});await progress();
  await copyFile(manifestPath,`evaluation/comparison-batched-llm/${prefix}-initial-reviewed-comparison.json`);
  await refreshReport();
  for(const [id,args] of [
    ['live-injection',['scripts/evaluate-live-injection.js']],
    ['E-amazon',['scripts/run-evaluation-job.js','--id=E-amazon','--kind=amazon']],
    ['A-repro-1',['scripts/run-evaluation-job.js','--id=A-repro-1','--kind=repro-A']],
    ['A-repro-2',['scripts/run-evaluation-job.js','--id=A-repro-2','--kind=repro-A']]
  ]){
    const job=await command(id,args);
    if(job.status==='awaiting-new-alignment'){plan.status='awaiting-new-alignment';plan.reviewFile=job.reviewFile;break;}
    // Report refresh has no model calls and does not change the job schedule.
    await refreshReport();
  }
  if(plan.status!=='awaiting-new-alignment')plan.status=plan.jobs.some(j=>j.status==='blocked')?'finished-with-blocked-jobs':'completed';
  plan.currentJob=null;await progress();await regenerate();plan.currentJob=null;
}catch(e){plan.status='blocked-execution-error';plan.reason=e.message;await progress();throw e;}finally{clearInterval(refresh);await progress();await unlink(lockFile);}
