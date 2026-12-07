import { includesTerm } from './playbook.js';

const escapePointer = text => text.replaceAll('~', '~0').replaceAll('/', '~1');
function leaves(value, pointer = '', depth = 0) {
  if (depth > 10) return [];
  if (typeof value === 'string') return [{ pointer, value }];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => leaves(child, `${pointer}/${escapePointer(key)}`, depth + 1));
}
export function contextFor(rule, questionnaire) {
  const area = questionnaire?.areas?.[rule.id];
  const expectation = ['strong', 'improve', 'not_offered'].includes(area?.expectation) ? area.expectation : null;
  const target = typeof area?.targetComplaintShare === 'number' && Number.isFinite(area.targetComplaintShare) && area.targetComplaintShare >= 0 && area.targetComplaintShare <= 1 ? area.targetComplaintShare : null;
  const refs = leaves(questionnaire).filter(ref => ref.pointer.startsWith(`/areas/${rule.id}/`) || includesTerm(ref.value, [...rule.themeTerms, ...rule.evidenceTerms]));
  if (target !== null) refs.push({ pointer: `/areas/${rule.id}/targetComplaintShare`, value: target });
  return { expectation, target, refs };
}

export function detectGaps(input, playbook, evaluations) {
  const gaps = [];
  for (const evaluation of evaluations.filter(e => e.triggered)) {
    const rule = playbook.rules.find(r => r.id === evaluation.ruleId);
    const context = contextFor(rule, input.analysis.questionnaire || {});
    let kind, certainty = 'supported_finding', description;
    if (context.target !== null && rule.kind === 'complaint' && evaluation.share > context.target) {
      kind = 'underperforming'; description = 'The eligible complaint share exceeds the explicitly declared complaint-share target.';
    } else if (context.expectation === 'strong' && rule.kind !== 'value') {
      kind = 'conflicting'; description = 'Supported respondent concerns conflict with a declared strength; this does not establish the cause.';
    } else if (context.expectation === 'not_offered') {
      kind = 'missing'; description = 'Supported respondent needs or concerns relate to an area explicitly declared not offered. Validate whether addressing that need is appropriate.';
    } else if (rule.kind === 'value' && context.expectation === 'strong') {
      continue; // Valued trust/service aligned with declared strength is not a gap.
    } else if (context.refs.length) {
      kind = rule.kind === 'value' ? 'opportunity' : 'weak';
      description = rule.kind === 'value' ? 'Respondents value this context-related area; strengthening it is an opportunity, not evidence of a deficiency.' : 'A supported survey concern relates to declared company context. Operational causes and performance beyond the survey are not established.';
      if (rule.kind === 'value') certainty = 'hypothesis';
    } else {
      kind = 'unverified_context'; certainty = 'hypothesis';
      description = 'A supported survey pattern exists, but no usable company context was supplied for comparison. A company gap is not established.';
    }
    gaps.push({ id: `gap:${evaluation.id}`, ruleId: rule.id, triggerId: evaluation.id, scope: evaluation.scope, kind, certainty, description,
      questionnaireVersion: input.analysis.questionnaire_version ?? null, contextRefs: context.refs,
      sampleSize: evaluation.sampleSize, count: evaluation.count, share: evaluation.share, lowSample: evaluation.lowSample,
      targetComplaintShare: context.target, themeIds: evaluation.themeIds, evidence: evaluation.evidence });
  }
  // Missing observations are uncertainty about coverage, never negative company
  // facts. This is particularly important for Phase 3's missed themes.
  for (const rule of playbook.rules) {
    const context = contextFor(rule, input.analysis.questionnaire || {});
    if (context.refs.length && !evaluations.some(e => e.ruleId === rule.id && e.scope === 'overall' && e.count > 0)) {
      gaps.push({ id: `coverage:${rule.id}`, ruleId: rule.id, triggerId: null, scope: 'overall', kind: 'unassessed', certainty: 'hypothesis',
        description: 'No eligible discovered evidence covers this declared area. This may reflect missed themes, weak evidence or absent observations; it is not proof of a missing company capability.',
        questionnaireVersion: input.analysis.questionnaire_version ?? null, contextRefs: context.refs,
        sampleSize: input.responses.length, count: 0, share: 0, lowSample: input.responses.length < input.settings.lowSampleThreshold,
        targetComplaintShare: context.target, themeIds: [], evidence: [] });
    }
  }
  return gaps;
}
