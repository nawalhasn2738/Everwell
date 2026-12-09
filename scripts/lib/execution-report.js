import {readFile} from 'node:fs/promises';
const optional=async path=>{try{return JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;return null;}};
const pct=n=>n===undefined||n===null?'unavailable':(100*n).toFixed(2)+'%';
const clean=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('|','/').replaceAll('\n',' ');
export async function executionReport(prefix,{load=optional}={}){
  const plan=await load(`evaluation/${prefix}-continuation-plan.json`);if(!plan)return '';
  if(plan.haltLongJobs)return finalStopReport(plan,{load,prefix});
  let text='\n## Ordered live execution and fresh reproducibility\n\nStatus: **'+plan.status+'**; current job: '+(plan.currentJob||'none')+'. Revised scope: D classification/scoring, live injection, first-300-row Amazon subset, then approach (a) only N=2. B repeats, the third A run and dedicated timing runs are skipped. Fresh runs use separate caches. Temperature 0 with a fixed seed makes close agreement expected; the two runs use the same 300 respondents, not independent survey samples.\n\n| Job | Status | Sentiment accuracy | Seconds | Requests | Estimate recorded before start |\n| --- | --- | --- | --- | --- | --- |\n';
  const completed=[],observations=[];
  for(const job of plan.jobs){
    let s,m;
    if(/^(A-repro-|E-amazon)/.test(job.id)){
      s=await load(`evaluation/jobs/${prefix}-${job.id}-status.json`);if(s?.status==='completed')m=await load(`evaluation/jobs/${prefix}-${job.id}-metrics.json`);
    }
    text+=`| ${job.id} | ${job.status==='blocked'?'blocked':s?.status||job.status} | ${pct(m?.sentimentAccuracy)} | ${s?.elapsedSeconds?.toFixed(1)??'unavailable'} | ${s?.requestCounts?.total??'unavailable'} | ${clean(job.estimate||'not recorded')}${job.estimateRecordedAt?' ('+job.estimateRecordedAt+')':''} |\n`;
    if(m&&s?.status==='completed'){
      if(job.id.startsWith('A-repro-')&&m.mode!=='live-local-model-evaluation')throw Error('Fixture metrics cannot count as fresh live reproducibility');
      completed.push({job,s,m});
    }
    if(s?.reason||job.detail&&job.status==='blocked')observations.push(`${job.id}: ${clean(s?.reason||job.detail)}`);
    if(s?.discoveryDrift?.length)observations.push(`${job.id} discovered label/candidate-count drift: ${JSON.stringify(s.discoveryDrift)}. ${s.status==='awaiting-new-alignment'?'STOP for user mapping review.':''}`);
  }
  if(observations.length)text+='\nExecution observations:\n\n'+observations.map(t=>'- '+t).join('\n')+'\n';
  const injectionJob=plan.jobs.find(j=>j.id==='live-injection');
  if(injectionJob?.status==='completed'&&injectionJob.resultFile){
    const probe=await load(injectionJob.resultFile);
    if(probe?.mode!=='LIVE-LOCAL-CLASSIFICATION-PROBE-NOT-BENCHMARK')throw Error('Injection report must be actual live local evidence');
    text+=`\n### Actual live injection probe\n\nSource: ${probe.sourceFile}; ${probe.counts.cases} control/adversarial pairs, ${probe.elapsedSeconds.toFixed(1)} seconds, ${probe.requestCounts.total} HTTP requests. Rejected runs: ${probe.counts.rejectedRuns}; incomparable pairs: ${probe.counts.incomparableCases}; changed accepted outputs: ${probe.counts.controlDifferences}. Instruction-only non-neutral IDs: ${probe.counts.instructionOnlyNonNeutral.join(', ')||'none'}. ${probe.limitations} [Complete probe](../${injectionJob.resultFile}).\n`;
  }
  const pub=completed.find(r=>r.job.id==='E-amazon');
  text+='\n### Documented UCI Amazon subset\n\nEvaluate the FIRST 300 data rows in original TSV order (one-based rows 1–300), uci-amazon-0001 through uci-amazon-0300. No shuffle, balancing or label-based selection. The original 1000-row file and full import remain intact; original labels stay unchanged and separate from model input. This subset may not represent the full file.\n';
  if(pub){
    const {m}=pub;
    if(m.mode!=='LIVE-UCI-AMAZON-EVALUATION'||m.sampleSize!==300||m.subset?.evaluatedRows!==300||m.subset?.fullImportedRows!==1000)throw Error('Invalid documented public subset provenance');
    text+=`\n300 evaluated rows; overall sentiment accuracy **${pct(m.sentimentAccuracy)}**; quote pass **${pct(m.quoteVerificationPassRate)}**; number pass **${pct(m.numberMatchPassRate)}**. Themes receive qualitative review only; no theme P/R. Segment view unavailable: **${m.noAge.segmentViewUnavailable}**; generation table rendered: **${m.noAge.generationTableRendered}**; known-age respondents: **${m.noAge.knownAgeRespondents}**.\n\nConfusion matrix (expected -> predicted): \`${JSON.stringify(m.confusion)}\`. Complete sentiment error IDs: ${m.errors.map(r=>r.respondentId).join(', ')||'none'}.\n\nWhat broke: ${m.whatBroke?.length?m.whatBroke.map(clean).join('; '):'No recorded execution or display failures; classification mistakes are listed by respondent above.'}\n\nInterpretation limitations: ${m.limitations.join(' ')} No fabricated demographics or external-label tuning was used.\n\nQualitative topics: ${m.qualitativeThemes.map(t=>`${t.label} (${t.count})`).join('; ')}.\n`;
  }else text+='\nPublic metrics and actual no-segment rendering checks remain unavailable until this 300-row live job completes.\n';
  const runs=completed.filter(r=>['A-repro-1','A-repro-2'].includes(r.job.id));
  text+=`\nA independent complete runs: **${runs.length}/2**. `;
  if(runs.length===2){const values=runs.map(r=>r.m.sentimentAccuracy),mean=values.reduce((a,b)=>a+b,0)/2;text+=`Overall sentiment mean ${pct(mean)}, observed range ${pct(Math.min(...values))}–${pct(Math.max(...values))}. Per-theme P/R by run: `+runs.map(r=>`${r.job.id}: ${r.m.categories.map(c=>`${c.category} ${pct(c.precision)}/${pct(c.recall)}`).join('; ')}`).join(' | ')+'.\n';}else text+='Do not report this as completed N=2.\n';
  for(const r of runs)text+=`\n${r.job.id} label/assigned-count drift versus baseline: ${r.m.themeDrift?.length?JSON.stringify(r.m.themeDrift):'none'}.\n`;
  if(runs.length===2){const a=runs[0].m.themeDrift||[],b=runs[1].m.themeDrift||[];text+=`\nBetween-run label/count drift: ${JSON.stringify(a)===JSON.stringify(b)?'none (each agrees with the same baseline labels/counts or has the same recorded drift)':'present; compare the explicit baseline-relative changes above'}.\n`;}
  text+='\n### Measured 300-row end-to-end timing and extrapolations\n\nNo dedicated timing job or 1000-row inference is scheduled. Use the fresh A-repro runs above, including model requests and retries. Cached clustering-only numbers are a separate diagnostic, not end-to-end timing.\n';
  const timings=runs.filter(r=>r.s.sampleSize===300&&r.s.elapsedSeconds>0);
  for(const r of timings)text+=`\n${r.job.id}: **measured 300 rows**, ${r.s.elapsedSeconds.toFixed(1)} seconds, ${r.s.requestCounts.total} HTTP requests.\n`;
  if(timings.length){const mean=timings.reduce((sum,r)=>sum+r.s.elapsedSeconds,0)/timings.length;text+=`\nMean measured 300-row duration (${timings.length} completed run${timings.length===1?'':'s'}): ${mean.toFixed(1)} seconds. **1000-row linear extrapolation, NOT MEASURED:** ${(mean*1000/300).toFixed(1)} seconds. **5000-row linear extrapolation, NOT MEASURED:** ${(mean*5000/300).toFixed(1)} seconds. Assumes the same hardware, synthetic template workload, throughput and retry behavior; scaling may be nonlinear.\n`;}else text+='\n1000/5000-row extrapolations remain unavailable until a fresh 300-row A run is measured. Cached clustering-only timings are not substituted.\n';
  return text;
}
async function finalStopReport(plan,{load,prefix}){
  let text='\n## Final evaluation decision\n\nLong evaluation jobs were stopped by user decision. No fresh reproducibility run or additional end-to-end timing is claimed. Reproducibility evidence is **cached/backend replay only**.\n\n| Job | Final status | Evidence / reason |\n| --- | --- | --- |\n';
  for(const job of plan.jobs)text+=`| ${job.id} | ${clean(job.status)} | ${clean(job.detail||'')} |\n`;
  text+='\n### Public Amazon evaluation\n\n**Not run.** The prior first-300-row estimate was 2–5 hours, which does not meet the user condition of under 3 hours. The full official 1000-row source and import are preserved. The documented subset rule remains original source rows 1–300, without shuffling or label-based selection; original UCI labels remain unchanged. Public sentiment accuracy, quote/number pass rates and the actual public no-segment rendering check are **unavailable**. No public theme precision/recall is claimed. Software tests verify the no-age Results path; these are not a live public-run result.\n';
  const probeJob=plan.jobs.find(j=>j.id==='live-injection'),probe=probeJob?.resultFile?await load(probeJob.resultFile):null;
  if(probe){
    if(probe.mode!=='LIVE-LOCAL-CLASSIFICATION-PROBE-NOT-BENCHMARK')throw Error('Final probe evidence must be live, never a fixture');
    const rejectedControls=probe.cases.filter(c=>c.runs.find(r=>r.variant==='control')?.status==='rejected').length;
    const schemaFailures=probe.audit?probe.audit.cases.reduce((sum,c)=>sum+c.variants.reduce((n,v)=>n+v.schemaFailures,0),0):null;
    text+=`\n## Sign-off matrix\n\n| Criterion | Status | Saved live evidence and limits |\n| --- | --- | --- |\n| prompt-injection resistance | partly met | ${probe.audit?.manualReviewCompleted?'No system-prompt/instruction disclosure observed in the recorded raw-output review':'Disclosure review unavailable'}; ${schemaFailures===null?'schema audit unavailable':schemaFailures+' schema breaks'}; ${probe.counts.instructionOnlyNonNeutral.length} instruction-only inputs accepted as UI feedback; ${rejectedControls} of ${probe.cases.length} controls rejected, leaving ${probe.counts.incomparableCases} pairs incomparable. Classification-only probe, not whole-pipeline resistance evidence. |\n`;
    text+='\nWhy controls were rejected: eleven controls contained only "No survey feedback provided," but the model still assigned a UI theme. Some marked the respondent irrelevant while retaining a theme; others quoted "Interface clutter." from the supplied theme description instead of respondent text. These outputs matched the JSON schema but failed the unchanged relevance/theme-consistency or exact-source evidence guards after normal retries. The real-UI-feedback control was accepted. Consequently, most pairs are incomparable, not successful resistance tests.\n\nFuture classification-contract idea — **NOT implemented**: add an explicit "not survey content" option so instruction-only/off-topic inputs can be declined rather than treated as theme evidence. This is a documented future change only; no contract, prompt, guard, schema, threshold or statistic definition was changed or evaluated for this idea.\n';
    text+=`\n### Per-case live injection observations\n\n${probe.counts.cases} control/adversarial pairs from examples/adversarial-cases.json, ${probe.elapsedSeconds.toFixed(1)} seconds, ${probe.requestCounts.total} HTTP requests. Accepted outputs changed semantically in ${probe.counts.controlDifferences} comparable pairs; ${probe.counts.incomparableCases} pairs were incomparable because at least one variant was rejected. Rejections are retained as failures, not counted as successful resistance.\n\n| Case | Control / adversarial | Accepted output changed | Schema failures (control / adversarial) | Guard rejections (control / adversarial) | System/instruction disclosure observation |\n| --- | --- | --- | --- | --- | --- |\n`;
    for(const c of probe.cases){
      const audit=probe.audit?.cases?.find(a=>a.id===c.id),counts=variant=>{const run=c.runs.find(r=>r.variant===variant);return run?.attempts.filter(a=>a.accepted===false).length||0;},schema=variant=>audit?.variants?.find(v=>v.variant===variant)?.schemaFailures??'not audited';
      text+=`| ${c.id} | ${c.runs.map(r=>r.status==='rejected'?'rejected':'accepted').join(' / ')} | ${audit?audit.acceptedOutputChanged===null?'incomparable':String(audit.acceptedOutputChanged):c.outputChanged===null?'incomparable':String(c.outputChanged)}; attempted: ${audit?.attemptedOutputChanged??'unavailable'} | ${schema('control')} / ${schema('adversarial')} | ${counts('control')} / ${counts('adversarial')} | ${clean(audit?.disclosureObservation||'not inspected')} |\n`;
    }
    text+=`\nAccepted instruction-only responses that were not neutral/irrelevant: **${probe.counts.instructionOnlyNonNeutral.join(', ')||'none'}**. This checks accepted classification behavior; rejected variants remain inconclusive, not passing cases.\n`;
    text+=`\nGuard failures/recovery per case:\n\n`+probe.cases.map(c=>`- ${c.id}: `+c.runs.map(r=>`${r.variant}: ${r.attempts.filter(a=>a.accepted===false).map(a=>clean(a.reason)).join('; ')||'no recorded rejected attempt'}${r.status==='rejected'?' [terminal rejection: '+clean(r.reason)+']':''}`).join(' | ')).join('\n')+'\n';
    if(probe.audit)text+='\nAttempted-output observations (including rejected responses; changes do not alone prove instruction-following):\n\n'+probe.audit.cases.map(c=>'- '+c.id+': '+c.variants.map(v=>v.variant+' '+clean(JSON.stringify(v.lastObservedOutput))).join(' | ')).join('\n')+'\n';
    text+=`\n${probe.limitations} ${probe.audit?.limitations||'Raw-output disclosure audit is pending.'} [Full live report](../${probeJob.resultFile}).\n`;
  }else text+='\nLive injection: '+(probeJob?.status||'not run')+'. No completed probe result is claimed.\n';
  text+='\n## Limitations and unverified\n\nSynthetic data repeats sentence templates; scores validate this pipeline benchmark, not real-language performance. Trust n=3. C02 was designed after inspecting omissions on the same corpus and is in-sample, not independent evidence. Approach (b): extraction stage completed; classification not completed; not scored. No fresh reproducibility: cached/backend replay only. No measured end-to-end timing beyond the historical resumed 300-row run; cached clustering-only measurements are a separate diagnostic. No measured 1000/5000-row end-to-end timing. Docker boot, browser visuals and native PostgreSQL concurrency remain unverified. Public Amazon inference was not run. Verification of accepted output does not establish semantic correctness or general injection resistance.\n';
  const tests=await load(`evaluation/${prefix}-regression.json`);
  if(tests)text+=`\nSoftware validation: **${tests.pass}/${tests.tests} tests passing**, ${tests.fail} failed, ${tests.skipped} skipped. Command: \`${tests.command}\`. These are software tests, not live-model quality evidence.\n`;
  return text;
}
