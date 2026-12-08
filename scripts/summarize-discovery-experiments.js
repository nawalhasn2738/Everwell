import {readFile,writeFile} from 'node:fs/promises';
import {discoveryExperimentReport} from './lib/experiment-report.js';
const log=JSON.parse(await readFile('evaluation/discovery-experiments.json','utf8'));
await writeFile('docs/DISCOVERY_EXPERIMENTS.md',discoveryExperimentReport(log));
console.log(JSON.stringify({file:'docs/DISCOVERY_EXPERIMENTS.md',experiments:log.experiments.length,measured:log.experiments.filter(r=>r.classificationExecuted).length}));
