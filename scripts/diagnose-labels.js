import 'dotenv/config';
import {analysisConfig} from '../src/analysis/config.js';
import {runLabelDiagnostic} from './lib/label-diagnostic.js';

const result=await runLabelDiagnostic(analysisConfig({...process.env,LLM_PROVIDER:'ollama'}));
// Raw content must stay in the ignored private diagnostic file, not stdout.
console.log(JSON.stringify({mode:result.report.mode,file:result.file,status:result.report.status,elapsedSeconds:result.report.elapsedSeconds,
  attempts:result.report.attempts.map(a=>({attempt:a.attempt,labelsAccepted:a.labelBatchAccepted,rejection:a.rejection}))},null,2));
if(result.report.status!=='diagnostic-completed')process.exitCode=1;
