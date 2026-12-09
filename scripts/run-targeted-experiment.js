import 'dotenv/config';
import { analysisConfig } from '../src/analysis/config.js';
import { runTargetedExperiment } from './lib/targeted-experiments.js';
if (analysisConfig().provider !== 'ollama') throw Error('LLM_PROVIDER=ollama required; no fallback');
await runTargetedExperiment(process.argv[2]);
