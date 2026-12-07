import { includesTerm } from './playbook.js';
const categoryMap = { ui_clutter: 'ui_clutter', personalisation: 'personalisation', usability_difficulty: null, trust_service: 'trust', pricing_complaints: 'pricing', support_response_time: 'support_delay' };
export function evaluateRecommendations(input, result, truth) {
  const groundTruth = new Map(truth.responses.map(r => [r.respondentId, r]));
  if (input.responses.length !== groundTruth.size || input.responses.some(r => !groundTruth.has(r.id))) throw new Error('Recommendation evaluation truth coverage mismatch');
  const complaintCategories = ['ui_clutter', 'pricing', 'support_delay'];
  const sourceIds = new Set(input.responses.map(r => r.id));
  const ruleResults = input.playbook.rules.map(rule => {
    const category = categoryMap[rule.id];
    const evaluations = result.evaluations.filter(e => e.ruleId === rule.id);
    const checks = evaluations.map(e => {
      const group = input.responses.filter(r => e.scope === 'overall' || r.generation === e.scope);
      const expectedIds = group.filter(r => category && groundTruth.get(r.id).themes.includes(category)).map(r => r.id);
      const otherTop = Math.max(0, ...complaintCategories.filter(c => c !== category).map(c => group.filter(r => groundTruth.get(r.id).themes.includes(c)).length));
      const expected = e.scope !== 'Unknown' && group.length >= Math.max(rule.minSample, input.settings.lowSampleThreshold)
        && expectedIds.length >= Math.max(rule.minCount, rule.minQuotes) && expectedIds.length / group.length >= rule.minShare
        && (!rule.requireTopComplaint || expectedIds.length > otherTop);
      return { scope: e.scope, actualTriggered: e.triggered, expectedTriggered: expected, actualCount: e.count, plantedCount: expectedIds.length, reasons: e.reasons };
    });
    const evidenceIds = new Set(evaluations.filter(e => e.triggered).flatMap(e => e.evidence.map(x => x.responseId)));
    const fpIds = [...evidenceIds].filter(id => !category || !groundTruth.get(id)?.themes.includes(category));
    const rejectedUpstream = [...new Set(input.result.themes.filter(t => includesTerm(`${t.label} ${t.description}`, rule.themeTerms))
      .flatMap(t => t.members.map(m => m.responseId)))].filter(id => category && !groundTruth.get(id)?.themes.includes(category) && !evidenceIds.has(id));
    return {
      ruleId: rule.id, category, plantedSupport: truth.responses.filter(r => category && r.themes.includes(category)).length,
      triggerCount: checks.filter(c => c.actualTriggered).length,
      expectedTriggerCount: checks.filter(c => c.expectedTriggered).length,
      falsePositiveScopes: checks.filter(c => c.actualTriggered && !c.expectedTriggered).map(c => c.scope),
      falseNegativeScopes: checks.filter(c => !c.actualTriggered && c.expectedTriggered).map(c => c.scope),
      evidenceRespondents: evidenceIds.size, falsePositiveEvidenceIds: fpIds,
      evidencePrecision: evidenceIds.size ? (evidenceIds.size - fpIds.length) / evidenceIds.size : null,
      rejectedUpstreamFalsePositiveCount: rejectedUpstream.length,
      rejectedUpstreamFalsePositiveExamples: rejectedUpstream.slice(0, 10),
      scopeChecks: checks,
      limitation: rule.id === 'usability_difficulty' ? 'No planted positive usability-difficulty cases in this dataset; positive coverage comes from isolated rule tests.'
        : rule.id === 'trust_service' ? 'Only three planted trust responses; none can pass the default sample/share gates even with perfect discovery. Phase 3 also missed trust.'
          : rule.id === 'personalisation' ? 'Phase 3 missed the category; ground truth is never used to create a trigger.'
            : 'Eligible evidence is narrowed within Phase 3 clusters; this does not improve or replace Phase 3 theme metrics.',
    };
  });
  const quotes = result.recommendations.flatMap(r => r.quotes);
  const verifiedQuotes = quotes.filter(q => sourceIds.has(q.responseId) && input.responses.find(r => r.id === q.responseId).text.includes(q.text)
    && Object.values(input.responses.find(r => r.id === q.responseId).raw_values || {}).some(cell => cell.includes(q.text)));
  const fullyLinked = result.recommendations.filter(r => r.triggerIds.length && r.themeIds.length && r.responseIds.length >= 2 && r.quotes.length >= 2 && r.status === 'hypothesis');
  return {
    mode: 'deterministic-fixture-recommendation-evaluation-NOT-live-AI', sampleSize: input.responses.length,
    ruleResults, recommendationCount: result.recommendations.length, triggeredScopes: ruleResults.reduce((sum, r) => sum + r.triggerCount, 0),
    falsePositiveTriggerCount: ruleResults.reduce((sum, r) => sum + r.falsePositiveScopes.length, 0),
    missedExpectedTriggerCount: ruleResults.reduce((sum, r) => sum + r.falseNegativeScopes.length, 0),
    evidence: { recommendationsWithFullLinks: fullyLinked.length, totalRecommendations: result.recommendations.length, coverage: result.recommendations.length ? fullyLinked.length / result.recommendations.length : null,
      verifiedDisplayedQuotes: verifiedQuotes.length, displayedQuotes: quotes.length, quotePassRate: quotes.length ? verifiedQuotes.length / quotes.length : null,
      falsePositiveRespondentAssignments: ruleResults.reduce((sum, r) => sum + r.falsePositiveEvidenceIds.length, 0) },
    gapKinds: Object.fromEntries([...new Set(result.gaps.map(g => g.kind))].map(kind => [kind, result.gaps.filter(g => g.kind === kind).length])),
    notes: ['Expected triggers are computed from planted theme memberships and the same declared numeric gates, not human-validated recommendation usefulness.', 'Zero false positives on repetitive synthetic text is not a real-world precision guarantee.', 'Synthetic questionnaire declarations are fixtures, not real company facts.', 'Upstream missed personalisation/trust and merged UI clusters are retained; ground truth is used only after the engine returns.'],
  };
}
