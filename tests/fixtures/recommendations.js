import { loadPlaybook } from '../../src/recommendations/playbook.js';
import { ingestionConfig } from '../../src/ingestion/config.js';
export const cases = {
  ui_clutter: { label: 'UI clutter', quote: 'The UI feels cluttered with too many steps.', sentiment: 'negative' },
  personalisation: { label: 'Personalisation and social proof', quote: 'I want tailored recommendations and customer reviews.', sentiment: 'neutral' },
  usability_difficulty: { label: 'Usability difficulty', quote: 'The app is hard to use with confusing navigation.', sentiment: 'negative' },
  trust_service: { label: 'Trust and service', quote: 'I value clear policies and helpful human support.', sentiment: 'positive' },
  pricing_complaints: { label: 'Pricing complaints', quote: 'The subscription is too expensive for the value offered.', sentiment: 'negative' },
  support_response_time: { label: 'Support response time', quote: 'Support takes several days to reply.', sentiment: 'negative' },
};
export function recommendationInput(ruleId = 'ui_clutter', { sampleSize = 20, count = 4, questionnaire, generation = 'Gen Z' } = {}) {
  const example = cases[ruleId];
  const responses = Array.from({ length: sampleSize }, (_, i) => ({ id: `r${i}`, generation, text: i < count ? example.quote : 'Other neutral feedback.', raw_values: { text: i < count ? example.quote : 'Other neutral feedback.' } }));
  return {
    analysis: { id: 'analysis-test', status: 'completed', questionnaire_version: questionnaire === null ? null : 1, prompt_version: 'everwell-analysis-v1', questionnaire: questionnaire === null ? {} : questionnaire || { areas: { [ruleId]: { expectation: 'improve', statement: `Improve ${example.label}` } } } },
    result: { sampleSize, themes: [{ id: 't1', label: example.label, description: 'A discovered source topic.', count, share: count / sampleSize,
      members: responses.slice(0, count).map(r => ({ responseId: r.id, sentiment: example.sentiment, mixed: false, evidence: example.quote })) }] },
    responses, settings: ingestionConfig({}), playbook: loadPlaybook({}),
  };
}
