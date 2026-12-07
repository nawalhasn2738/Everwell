import { hash, analysisError } from '../analysis/util.js';
import { validatePlaybook, ENGINE_VERSION } from './playbook.js';
import { verifySource } from './evidence.js';
import { evaluateRules } from './rules.js';
import { detectGaps } from './gaps.js';
import { recommend } from './recommend.js';
import { countNumericClaims } from '../verification/numbers.js';

export function runRecommendations(input) {
  const playbook = validatePlaybook(input.playbook);
  verifySource(input);
  const evaluations = evaluateRules(input, playbook);
  const gaps = detectGaps(input, playbook, evaluations);
  const { recommendations, suppressed } = recommend(input, playbook, evaluations, gaps);
  return {
    engineVersion: ENGINE_VERSION, playbookVersion: playbook.version,
    analysisId: input.analysis.id, questionnaireVersion: input.analysis.questionnaire_version ?? null,
    analysisPromptVersion: input.analysis.prompt_version, sampleSize: input.responses.length,
    evaluations, gaps, recommendations, suppressed,
    limitations: ['Playbook thresholds and priorities are unvalidated MVP policies.', 'Literal topic/quote matching is conservative and can miss paraphrases or negation.', 'Upstream missed or merged themes and incorrect sentiment constrain these findings; no theme is inferred from ground truth.', 'All recommendations are hypotheses; no commercial or causal impact is established.', 'Missing context or missing evidence is never proof of a missing company capability.'],
  };
}
export function verifyPublication(result, input) {
  countNumericClaims(result);
  // Canonical recomputation forbids invented counts, context references, wording,
  // priorities, extra hypotheses and evidence links at the publication boundary.
  if (hash(result) !== hash(runRecommendations(input))) throw analysisError('Recommendation publication failed evidence/statistics verification');
}
