import { readFileSync } from 'node:fs';
import Ajv from 'ajv';

export const RULE_IDS = ['ui_clutter', 'personalisation', 'usability_difficulty', 'trust_service', 'pricing_complaints', 'support_response_time'];
export const ENGINE_VERSION = 'everwell-recommendations-v1';
const strings = { type: 'array', minItems: 1, maxItems: 40, uniqueItems: true, items: { type: 'string', minLength: 1, maxLength: 120 } };
const properties = {
  id: { enum: RULE_IDS }, name: { type: 'string', minLength: 1, maxLength: 120 }, kind: { enum: ['complaint', 'need', 'value'] },
  themeTerms: strings, evidenceTerms: strings, excludeTerms: strings, sentiments: { type: 'array', minItems: 1, uniqueItems: true, items: { enum: ['positive', 'negative', 'neutral'] } },
  minSample: { type: 'integer', minimum: 1, maximum: 10000 }, minCount: { type: 'integer', minimum: 2, maximum: 10000 },
  minShare: { type: 'number', minimum: 0, maximum: 1 }, minQuotes: { type: 'integer', minimum: 2, maximum: 5 }, minPurity: { type: 'number', minimum: 0, maximum: 1 },
  requireTopComplaint: { type: 'boolean' }, priorityWeight: { type: 'integer', minimum: 0, maximum: 100 },
  actionGroup: { type: 'string', pattern: '^[a-z_]+$', maxLength: 80 }, conflictsWith: { type: 'array', uniqueItems: true, items: { enum: RULE_IDS } },
  title: { type: 'string', minLength: 10, maxLength: 200 }, suggestion: { type: 'string', minLength: 40, maxLength: 1000 },
};
const validate = new Ajv().compile({ type: 'object', required: ['version', 'validatedBusinessRules', 'rules'], additionalProperties: false, properties: {
  version: { type: 'string', minLength: 1, maxLength: 100 }, validatedBusinessRules: { const: false },
  rules: { type: 'array', minItems: 6, maxItems: 6, items: { type: 'object', additionalProperties: false, properties, required: Object.keys(properties) } },
} });
export function validatePlaybook(value) {
  if (!validate(value) || new Set(value.rules.map(r => r.id)).size !== 6 || value.rules.some(r => r.conflictsWith.includes(r.id))) throw new Error('Invalid six-rule playbook configuration');
  return value;
}
export function loadPlaybook(env = process.env) {
  return validatePlaybook(JSON.parse(readFileSync(env.PLAYBOOK_PATH || new URL('../../config/playbook.v1.json', import.meta.url), 'utf8')));
}
// Literal, bounded phrase matching; configuration never becomes executable regex.
export const includesTerm = (text, terms) => terms.some(term => {
  const source = String(text).toLowerCase(), needle = term.toLowerCase();
  let index = source.indexOf(needle);
  while (index !== -1) {
    const left = index ? source[index - 1] : '', right = source[index + needle.length] || '';
    if (!/[a-z0-9]/.test(left) && !/[a-z0-9]/.test(right)) return true;
    index = source.indexOf(needle, index + 1);
  }
  return false;
});
