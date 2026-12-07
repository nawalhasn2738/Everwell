export function evaluateAnalysis(result, truth, alignment) {
  const known = new Set(truth.responses.map(r => r.respondentId));
  if (result.responses.length !== known.size || new Set(result.responses.map(r => r.id)).size !== known.size || result.responses.some(r => !known.has(r.id))) throw new Error('Evaluation response coverage does not match ground truth');
  const categories = [...new Set(truth.responses.flatMap(r => r.themes))].sort();
  const themeIds = new Set(result.themes.map(t => t.id));
  if (Object.entries(alignment).some(([id, category]) => !themeIds.has(id) || (category !== null && !categories.includes(category)))) throw new Error('Invalid theme alignment');
  const predictions = new Map(categories.map(c => [c, new Set()]));
  for (const theme of result.themes) if (alignment[theme.id]) for (const member of theme.members) predictions.get(alignment[theme.id]).add(member.responseId);
  const scores = categories.map(category => {
    const expected = new Set(truth.responses.filter(r => r.themes.includes(category)).map(r => r.respondentId));
    const predicted = predictions.get(category);
    const tp = [...predicted].filter(id => expected.has(id)).length;
    const fp = [...predicted].filter(id => !expected.has(id)).length;
    const fn = [...expected].filter(id => !predicted.has(id)).length;
    return { category, support: expected.size, tp, fp, fn, precision: predicted.size ? tp / predicted.size : null, recall: expected.size ? tp / expected.size : null,
      falsePositiveIds: [...predicted].filter(id => !expected.has(id)).slice(0, 20), falseNegativeIds: [...expected].filter(id => !predicted.has(id)).slice(0, 20) };
  });
  const totals = scores.reduce((a, s) => ({ tp: a.tp + s.tp, fp: a.fp + s.fp, fn: a.fn + s.fn }), { tp: 0, fp: 0, fn: 0 });
  const correctSentiment = result.responses.filter(r => truth.responses.find(t => t.respondentId === r.id).sentiment === r.sentiment).length;
  return {
    mode: 'scored-supplied-memberships-against-planted-truth', sampleSize: known.size,
    alignment, categories: scores, micro: { ...totals, precision: totals.tp + totals.fp ? totals.tp / (totals.tp + totals.fp) : null, recall: totals.tp + totals.fn ? totals.tp / (totals.tp + totals.fn) : null },
    sentimentAccuracy: correctSentiment / known.size,
    unmatchedThemes: result.themes.filter(t => !alignment[t.id]).map(t => ({ id: t.id, label: t.label, count: t.count })),
    weakCases: scores.filter(s => s.recall < 0.8 || s.precision === null || s.precision < 0.8 || s.support < 10).map(s => ({ category: s.category, support: s.support, reason: s.support < 10 ? 'Tiny planted sample; interpret cautiously' : 'Discovery or classification errors; inspect FP/FN IDs' })),
    notes: ['Alignment is external to the pipeline and must be reviewed; several discovered clusters may map to one planted category.', 'Unmapped categories receive zero recall; unmapped discovered themes are reported separately.', 'Synthetic lexical repetition is much easier than real survey data; these are not generalization estimates.'],
  };
}
