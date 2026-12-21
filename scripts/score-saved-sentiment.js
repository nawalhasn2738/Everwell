import { readFile, writeFile } from 'node:fs/promises';
import { scoreSentiment } from './lib/sentiment-evaluation.js';
import { hash } from '../src/analysis/util.js';

const prefix = 'evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-20261208T150653600Z';
const analysis = JSON.parse(await readFile(`${prefix}-analysis.json`, 'utf8'));
const alignment = JSON.parse(await readFile(`${prefix}-alignment.json`, 'utf8'));
const truth = JSON.parse(await readFile('examples/synthetic-truth.json', 'utf8'));
if (!alignment.reviewed || alignment.analysisHash !== hash(analysis.result)) throw Error('Historical analysis no longer matches its reviewed snapshot');
const scores = scoreSentiment(truth.responses.map(r => ({ id: r.respondentId, sentiment: r.sentiment, categories: r.themes })), analysis.result.responses);
const report = { scope: 'Historical reviewed 300-row evaluation; no new inference or held-out claim', analysisHash: hash(analysis.result), configuration: analysis.config, ...scores };
await writeFile('evaluation/historical-sentiment-breakdown.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
