import { test } from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import { analysisConfig } from '../src/analysis/config.js';
import { classificationRequestSchema, uniqueThemeInstructions, candidateRelevanceInstructions } from '../src/analysis/classification.js';
import { validateClassifications } from '../src/analysis/schemas.js';

test('candidate cardinality prevents the observed opposing-clause duplicate without repairing model output', () => {
  const config = analysisConfig({ LLM_PROVIDER: 'ollama' });
  const text = 'The tailored suggestions are useful, but the dashboard cannot remember my preferences.';
  const inputs = [{ id: 'D04', text, candidates: ['t5'] }];
  const duplicated = { responses: [{ id: 'D04', relevant: true, sentiment: 'neutral', mixed: true, themes: [
    { id: 't5', sentiment: 'negative', mixed: false, evidence: 'but the dashboard cannot remember my preferences.' },
    { id: 't5', sentiment: 'positive', mixed: false, evidence: 'The tailored suggestions are useful' },
  ] }] };
  const ajv = new Ajv();
  assert.equal(ajv.compile(classificationRequestSchema(inputs, { ...config, classificationSchemaVersion: 'candidate-ids-v1' }))(duplicated), true);
  assert.throws(() => validateClassifications(duplicated, inputs), /duplicate theme membership/);
  assert.equal(ajv.compile(classificationRequestSchema(inputs, config))(duplicated), false);
  assert.equal(classificationRequestSchema(inputs, config).properties.responses.items.properties.themes.maxItems, 1);
  const other = { id: 'other', text, candidates: ['t6'] };
  assert.equal(ajv.compile(classificationRequestSchema([...inputs, other], config))({ responses: [...duplicated.responses, { id: 'other', relevant: false, sentiment: 'neutral', mixed: false, themes: [] }] }), false);
  assert.match(uniqueThemeInstructions, /AT MOST ONE membership/);
  assert.match(uniqueThemeInstructions, /Overall mixed sentiment and theme-specific mixed sentiment remain separate/);
  assert.match(candidateRelevanceInstructions, /CANDIDATES ARE PROPOSALS, NOT EVIDENCE/);
  assert.match(candidateRelevanceInstructions, /synonyms do not require exact label-word overlap/);
});

test('new request bound preserves multiple distinct theme memberships and unchanged candidate/source validators', () => {
  const config = analysisConfig({}), text = 'Support was helpful but the interface is cluttered.';
  const input = [{ id: 'x', text, candidates: ['t1', 't2'] }];
  const response = { responses: [{ id: 'x', relevant: true, sentiment: 'neutral', mixed: true, themes: [
    { id: 't1', sentiment: 'positive', mixed: false, evidence: 'Support was helpful' },
    { id: 't2', sentiment: 'negative', mixed: false, evidence: 'the interface is cluttered.' },
  ] }] };
  assert.equal(new Ajv().compile(classificationRequestSchema(input, config))(response), true);
  validateClassifications(response, input);
  const invented = structuredClone(response); invented.responses[0].themes[0].evidence = 'Invented respondent quotation';
  assert.throws(() => validateClassifications(invented, input), /evidence/);
  assert.equal(classificationRequestSchema([{ ...input[0], candidates: [] }], config).properties.responses.items.properties.themes.maxItems, 0);
});
