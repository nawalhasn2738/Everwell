import { contextFor } from './gaps.js';
import { templateWording } from './wording.js';

export function recommend(input, playbook, evaluations, gaps) {
  const candidates = evaluations.filter(e => e.triggered).map(evaluation => {
    const rule = playbook.rules.find(r => r.id === evaluation.ruleId);
    const context = contextFor(rule, input.analysis.questionnaire || {});
    const components = { ruleWeight: rule.priorityWeight, sharePoints: Math.round(evaluation.share * 100), supportPoints: Math.min(evaluation.count, 50), contextPoints: context.expectation || context.target !== null ? 10 : 0 };
    return { rule, evaluation, components, score: Object.values(components).reduce((a, b) => a + b, 0) };
  }).sort((a, b) => b.score - a.score || a.rule.id.localeCompare(b.rule.id) || a.evaluation.scope.localeCompare(b.evaluation.scope));
  const selected = [], suppressed = [];
  for (const candidate of candidates) {
    const conflict = selected.find(s => [s.rule.id, ...s.contributors.map(e => e.ruleId)].some(id =>
      candidate.rule.conflictsWith.includes(id) || playbook.rules.find(r => r.id === id).conflictsWith.includes(candidate.rule.id)));
    if (conflict) { suppressed.push({ triggerId: candidate.evaluation.id, reason: 'configured_conflict', retainedRuleId: conflict.rule.id }); continue; }
    let group = selected.find(s => s.rule.actionGroup === candidate.rule.actionGroup);
    if (!group) { group = { ...candidate, contributors: [] }; selected.push(group); }
    group.contributors.push(candidate.evaluation);
  }
  const recommendations = selected.map(group => {
    const triggerIds = group.contributors.map(e => e.id).sort();
    const gapIds = gaps.filter(g => triggerIds.includes(g.triggerId)).map(g => g.id).sort();
    const evidence = [...new Map(group.contributors.flatMap(e => e.evidence).map(e => [`${e.themeId}:${e.responseId}:${e.quote}`, e])).values()];
    const quotes = [...new Map(evidence.map(e => [e.responseId, { responseId: e.responseId, themeId: e.themeId, text: e.quote }])).values()].slice(0, 5);
    return { id: `rec:${group.rule.actionGroup}`, ...templateWording(group.rule), actionGroup: group.rule.actionGroup,
      ruleIds: [...new Set(group.contributors.map(e => e.ruleId))].sort(), triggerIds, gapIds,
      priorityScore: group.score, priorityComponents: group.components,
      rationale: 'Priority = rule weight + rounded respondent-share points + distinct support capped at fifty + explicit-context points. This is a transparent MVP ordering, not a validated business-impact estimate.',
      primaryScope: group.evaluation.scope,
      statistics: group.contributors.map(e => ({ triggerId: e.id, scope: e.scope, sampleSize: e.sampleSize, count: e.count, share: e.share, lowSample: e.lowSample })),
      themeIds: [...new Set(evidence.map(e => e.themeId))].sort(), responseIds: [...new Set(evidence.map(e => e.responseId))].sort(), evidence, quotes,
    };
  });
  return { recommendations, suppressed };
}
