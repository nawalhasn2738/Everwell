export function computeStatistics(responses, settings, inputRows, duplicateRows) {
  const total = responses.length;
  const segment = (name, count) => ({ name, count, share: total ? count / total : 0, sampleSize: count, lowSample: count < settings.lowSampleThreshold });
  const generations = [...settings.generationBands.map(b => b.name), 'Unknown'].map(name => segment(name, responses.filter(r => r.generation === name).length));
  const regionCounts = new Map();
  for (const response of responses) regionCounts.set(response.region, (regionCounts.get(response.region) || 0) + 1);
  return {
    inputRows, duplicateRows, respondents: total, sampleSize: total,
    lowSampleThreshold: settings.lowSampleThreshold,
    lowSample: total < settings.lowSampleThreshold,
    generations,
    regions: [...regionCounts].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([name, count]) => segment(name, count)),
    ratings: { present: responses.filter(r => r.rating !== null).length, missing: responses.filter(r => r.rating === null).length },
  };
}
