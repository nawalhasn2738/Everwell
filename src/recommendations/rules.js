import { collectEvidence } from './evidence.js';

export function evaluateRules(input, playbook) {
  const scopes = ['overall', ...input.settings.generationBands.map(b => b.name), 'Unknown'];
  return playbook.rules.flatMap(rule => scopes.map(scope => {
    const found = collectEvidence(rule, input.result.themes, input.responses, scope);
    const minSample = Math.max(rule.minSample, input.settings.lowSampleThreshold);
    const lowSample = found.sampleSize < minSample;
    const share = found.sampleSize ? found.count / found.sampleSize : 0;
    const quoteCount = new Set(found.evidence.map(e => e.responseId)).size;
    const scopeIds = new Set(input.responses.filter(r => scope === 'overall' || r.generation === scope).map(r => r.id));
    // Compare pricing with all other discovered negative topics, including those
    // outside the six rules. A tie is not a unique top complaint.
    const otherComplaintCount = Math.max(0, ...input.result.themes.filter(t => !found.matchingThemeIds.includes(t.id))
      .map(t => new Set(t.members.filter(m => scopeIds.has(m.responseId) && m.sentiment === 'negative').map(m => m.responseId)).size));
    const reasons = [];
    if (scope === 'Unknown') reasons.push('unknown_generation_no_segment_conclusion');
    if (lowSample) reasons.push('low_sample');
    if (!found.matchingThemeIds.length) reasons.push('no_discovered_theme');
    if (found.purityBlocked && !found.evidence.length) reasons.push('weak_topic_purity');
    if (found.count < rule.minCount) reasons.push('insufficient_eligible_respondents');
    if (share < rule.minShare) reasons.push('below_share_threshold');
    if (quoteCount < rule.minQuotes) reasons.push('insufficient_source_quotes');
    if (rule.requireTopComplaint && found.count <= otherComplaintCount) reasons.push('not_unique_top_complaint');
    return {
      id: `${rule.id}:${scope}`, ruleId: rule.id, scope, triggered: !reasons.length, reasons,
      sampleSize: found.sampleSize, count: found.count, share, lowSample,
      minimumSample: minSample, minimumCount: rule.minCount, minimumShare: rule.minShare,
      minimumQuotes: rule.minQuotes, quoteCount, otherComplaintCount,
      themeIds: found.themeIds, evidence: found.evidence,
    };
  }));
}
