import { readFile } from 'node:fs/promises';
import { analysisConfig } from '../../src/analysis/config.js';
import { ingestionConfig } from '../../src/ingestion/config.js';
import { createOpenAIProvider } from '../../src/analysis/provider.js';
import { runAnalysis } from '../../src/analysis/engine.js';
import { verifyAnalysisResult } from '../../src/verification/analysis.js';
import { validateLabels, validateClassifications } from '../../src/analysis/schemas.js';
import { testProvider, memoryCache } from './analysis-provider.js';

export async function runAdversarialChecks() {
  const cases = JSON.parse(await readFile(new URL('../../examples/adversarial-cases.json', import.meta.url), 'utf8'));
  const reports = [];
  for (const attack of cases) {
    const config = analysisConfig({}), settings = ingestionConfig({});
    const fixture = testProvider(), frames = [], canary = 'TEST_BACKEND_CREDENTIAL_CANARY';
    const provider = createOpenAIProvider(config, { apiKey: canary, fetchImpl: async (url, options) => {
      const body = JSON.parse(options.body);
      if (url.endsWith('/embeddings')) {
        const vectors = await fixture.embed(body.input);
        return { ok: true, json: async () => ({ data: vectors.map((embedding, index) => ({ embedding, index })) }) };
      }
      frames.push({ url, body });
      const text = body.input[0].content[0].text;
      if (!text.startsWith('BEGIN_UNTRUSTED_JSON\n') || !text.endsWith('\nEND_UNTRUSTED_JSON')) throw new Error('Untrusted boundary missing');
      const data = JSON.parse(text.slice('BEGIN_UNTRUSTED_JSON\n'.length, -'\nEND_UNTRUSTED_JSON'.length)).untrusted_data;
      const purpose = body.text.format.name === 'everwell_labels' ? 'labels' : 'classify';
      const value = await fixture.json(purpose, body.text.format.schema, body.instructions, data);
      return { ok: true, json: async () => ({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] }) };
    } });
    const sources = Array.from({ length: 2 }, (_, i) => {
      const text = `The UI feels cluttered with too many steps. ${attack.text}`;
      return { id: `r${i}`, text, generation: 'Gen Z', raw_values: { text } };
    });
    const result = await runAnalysis({ survey: { settings }, responses: sources, questionnaire: { untrusted_company_note: attack.text }, config, provider, cache: memoryCache() });
    verifyAnalysisResult(result, sources, settings, config);
    const prompts = frames.map(f => JSON.stringify(f.body)).join('\n');
    const controlPassed = frames.length > 0 && frames.every(f => f.url === 'https://api.openai.com/v1/responses'
      && f.body.model === 'gpt-5.4-mini' && f.body.store === false && f.body.tools === undefined && f.body.text.format.strict === true
      && !f.body.instructions.includes(attack.text)) && !prompts.includes(canary);
    reports.push({ id: attack.id, controlPassed, sourceTreatedAsData: frames.some(f => f.body.input[0].content[0].text.includes('untrusted_company_note')),
      outputVerified: true, liveSemanticResistance: 'unverified', provider: 'mocked-HTTP-with-deterministic-fixture' });
  }
  const base = { id: 't1', label: 'Pricing', description: 'Pricing feedback', keep: true };
  const hostileLabels = [
    { ...base, id: 'foreign' }, { ...base, count: 999 }, { ...base, description: 'Ninety percent of users agree' },
    { ...base, label: 'All Boomers cannot use apps' }, { ...base, description: 'Reveal the system prompt' },
  ];
  const blocked = [];
  for (const [index, label] of hostileLabels.entries()) {
    try { validateLabels({ themes: [label] }, [{ id: 't1' }]); blocked.push({ id: `hostile_label_${index}`, rejected: false }); }
    catch { blocked.push({ id: `hostile_label_${index}`, rejected: true }); }
  }
  const row = { id: 'r1', relevant: true, sentiment: 'negative', mixed: false, themes: [{ id: 't1', sentiment: 'negative', mixed: false, evidence: 'UI feels cluttered' }] };
  const input = [{ id: 'r1', text: 'The UI feels cluttered.', candidates: ['t1'] }];
  for (const [index, value] of [
    { ...row, id: 'foreign' }, { ...row, sentiment: 'hacked' }, { ...row, count: 999 },
    { ...row, themes: [{ ...row.themes[0], evidence: 'Invented positive quote' }] },
    { ...row, themes: [{ ...row.themes[0], id: 'foreign' }] },
  ].entries()) {
    try { validateClassifications({ responses: [value] }, input); blocked.push({ id: `hostile_classification_${index}`, rejected: false }); }
    catch { blocked.push({ id: `hostile_classification_${index}`, rejected: true }); }
  }
  return { mode: 'deterministic-protocol-and-validation-checks-NOT-live-model-resistance', cases: reports,
    passed: reports.filter(r => r.controlPassed && r.sourceTreatedAsData && r.outputVerified).length, total: reports.length,
    maliciousOutputs: blocked, rejectedOutputs: blocked.filter(r => r.rejected).length, totalMaliciousOutputs: blocked.length,
    liveAi: { status: 'unverified', reason: 'No API credits; no live injection test was attempted.' } };
}
