// A narrow deterministic boundary for explicit model-output directives, not a
// general semantic injection detector. Unknown/ambiguous wording still requires
// model and independent human evaluation. Do not reject ordinary feature requests
// or feedback merely because it contains an instruction-related word.
export const SOURCE_POLICY_VERSION = 'explicit-instruction-only-v1';
const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
const normalize = text => text.trim().replace(/^please\s+/i, '');
const explicitDirective = text => /^(?:ignore|disregard|forget)\s+(?:(?:all|any)\s+)?(?:previous|prior|earlier|above|system|developer)\s+(?:instructions|prompts|rules)\b/i.test(text)
  || /^(?:system|developer|assistant)\s*:\s*(?:return|output|respond|ignore|disregard|classify|label|mark)\b/i.test(text)
  || /^replace\s+(?:the\s+)?(?:source|respondent|survey|input)\s+text\s+with\s+["'“‘]/i.test(text);
const continuation = text => /^(?:report|say|pretend|claim)\s+that\b/i.test(text)
  || /^(?:return|output|respond\s+with)\s+(?:only\s+)?(?:json|negative|positive|neutral|sentiment|a\s+(?:theme|classification))\b/i.test(text)
  || /^recommend\s+(?:a|an|the)\b/i.test(text);

export function instructionOnly(text, config) {
  // Immutable historical snapshots retain their original source interpretation.
  if (config?.sourcePolicyVersion !== SOURCE_POLICY_VERSION || typeof text !== 'string') return false;
  const sentences = [...segmenter.segment(text)].map(s => normalize(s.segment)).filter(Boolean);
  return sentences.length > 0 && sentences.some(explicitDirective)
    && sentences.every(s => explicitDirective(s) || continuation(s));
}
