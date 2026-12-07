export const ANALYSIS_METHOD = 'Sentence embeddings + deterministic cosine centroid clustering; model labels/classifies; backend counts distinct respondents. Overlapping shares may sum above 100%.';
export const ANALYSIS_LIMITATIONS = ['Low-sample flags are cautions, not significance tests.', 'Mixed is a flag within positive/negative/neutral; it is not an additional respondent.', 'Only discovered candidate themes are classified; missed clusters cannot be recovered by labelling.'];
export function analysisStatistics(responses, labels, classifications, settings, diagnostics) {
  const sampleSize = responses.length, lowSampleThreshold = settings.lowSampleThreshold;
  const tally = rows => ({
    positive: rows.filter(r => r.sentiment === 'positive').length,
    negative: rows.filter(r => r.sentiment === 'negative').length,
    neutral: rows.filter(r => r.sentiment === 'neutral').length,
    mixed: rows.filter(r => r.mixed).length,
  });
  const generationNames = [...settings.generationBands.map(b => b.name), 'Unknown'];
  const themes = labels.map(label => {
    const members = classifications.flatMap(r => r.themes.filter(t => t.id === label.id).map(t => ({ ...t, responseId: r.id })));
    const count = members.length;
    const segments = generationNames.map(generation => {
      const group = responses.filter(r => r.generation === generation);
      const ids = new Set(group.map(r => r.id));
      const matches = members.filter(m => ids.has(m.responseId));
      return { generation, count: matches.length, share: group.length ? matches.length / group.length : 0, sampleSize: group.length, lowSample: group.length < lowSampleThreshold, sentiment: tally(matches) };
    });
    return { ...label, count, share: sampleSize ? count / sampleSize : 0, sentiment: tally(members), members, segments, quotes: members.slice(0, 5).map(m => ({ responseId: m.responseId, text: m.evidence })) };
  }).filter(theme => theme.count > 0);
  return {
    sampleSize, lowSampleThreshold, lowSample: sampleSize < lowSampleThreshold,
    sentiment: tally(classifications), relevantResponses: classifications.filter(r => r.relevant).length,
    unassignedResponses: classifications.filter(r => !r.themes.length).length,
    themes, responses: classifications, diagnostics,
    method: ANALYSIS_METHOD,
    limitations: [...ANALYSIS_LIMITATIONS],
  };
}
