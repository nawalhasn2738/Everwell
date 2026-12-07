import Ajv from 'ajv';
import { analysisError } from './util.js';
import { safeThemeText } from '../security/prompts.js';
import { quoteExists } from '../verification/quotes.js';

const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const text = maxLength => ({ type: 'string', minLength: 1, maxLength });
const sentiment = { type: 'string', enum: ['positive', 'negative', 'neutral'] };
export const labelSchema = object({ themes: { type: 'array', maxItems: 40, items: object({ id: text(40), label: text(80), description: text(400), keep: { type: 'boolean' } }) } });
export const classificationSchema = object({ responses: { type: 'array', maxItems: 20, items: object({
  id: text(80), relevant: { type: 'boolean' }, sentiment, mixed: { type: 'boolean' },
  themes: { type: 'array', maxItems: 40, items: object({ id: text(40), sentiment, mixed: { type: 'boolean' }, evidence: text(500) }) },
}) } });
const ajv = new Ajv({ allErrors: true });
const labelValidator = ajv.compile(labelSchema), classificationValidator = ajv.compile(classificationSchema);
const fail = message => { throw analysisError(`Invalid model output: ${message}`, { retryable: true }); };
export function validateLabels(value, clusters) {
  if (!labelValidator(value)) fail('label schema mismatch');
  const ids = new Set(clusters.map(c => c.id));
  if (value.themes.length !== ids.size || new Set(value.themes.map(t => t.id)).size !== ids.size || value.themes.some(t => !ids.has(t.id))) fail('cluster IDs missing, duplicated or invented');
  if (value.themes.some(t => /\d|%/.test(t.label + t.description))) fail('labels/descriptions must not contain numerical claims');
  if (value.themes.some(t => !safeThemeText(t.label) || !safeThemeText(t.description))) fail('unsupported conclusion or instruction in theme text');
  return value;
}
export function validateClassifications(value, inputs) {
  if (!classificationValidator(value)) fail('classification schema mismatch');
  if (value.responses.length !== inputs.length || new Set(value.responses.map(r => r.id)).size !== inputs.length) fail('response coverage mismatch');
  for (const response of value.responses) {
    const input = inputs.find(r => r.id === response.id);
    if (!input) fail('invented response ID');
    if (!response.relevant && response.themes.length) fail('irrelevant response has themes');
    if (new Set(response.themes.map(t => t.id)).size !== response.themes.length) fail('duplicate theme membership');
    for (const theme of response.themes) {
      if (!input.candidates.includes(theme.id)) fail('theme was not a response candidate');
      if (!input.text.includes(theme.evidence) || !quoteExists(theme.evidence, input.source || input)) fail('evidence is not an exact source substring');
    }
  }
  return value;
}
