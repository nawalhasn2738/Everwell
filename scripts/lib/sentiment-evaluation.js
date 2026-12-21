import { hash } from '../../src/analysis/util.js';

export const SENTIMENTS = ['positive', 'negative', 'neutral'];
const interval = (correct, n) => {
  if (!n) return null;
  const z = 1.959963984540054, p = correct / n, d = 1 + z * z / n;
  const middle = (p + z * z / (2 * n)) / d;
  const radius = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return { method: 'Wilson binomial 95%', lower: Math.max(0, middle - radius), upper: Math.min(1, middle + radius) };
};
// Explicit protocol, not a change to the approved accuracy targets. Thirty is
// a disclosed provisional minimum, not a stakeholder-approved power analysis.
export function scoreSentiment(truth, predictions, { minimumCategorySample = 30 } = {}) {
  if (!Number.isSafeInteger(minimumCategorySample) || minimumCategorySample < 1) throw Error('Invalid sample minimum');
  const ids = new Set(truth.map(r => r.id)), predicted = new Map(predictions.map(r => [r.id, r]));
  if (!truth.length || ids.size !== truth.length || predicted.size !== predictions.length || ids.size !== predicted.size || truth.some(r => !predicted.has(r.id) || !SENTIMENTS.includes(r.sentiment)) || predictions.some(r => !ids.has(r.id) || !SENTIMENTS.includes(r.sentiment))) throw Error('Sentiment evaluation coverage/label mismatch');
  const matrix = Object.fromEntries(SENTIMENTS.map(a => [a, Object.fromEntries(SENTIMENTS.map(b => [b, 0]))]));
  for (const row of truth) matrix[row.sentiment][predicted.get(row.id).sentiment]++;
  const metric = rows => {
    const correct = rows.filter(r => predicted.get(r.id).sentiment === r.sentiment).length;
    return { support: rows.length, correct, accuracy: rows.length ? correct / rows.length : null, accuracyInterval: interval(correct, rows.length),
      adequatelySampled: rows.length >= minimumCategorySample,
      status: rows.length < minimumCategorySample ? 'insufficient-sample' : correct / rows.length >= 0.8 ? 'passed' : 'failed' };
  };
  const bySentiment = Object.fromEntries(SENTIMENTS.map(label => [label, metric(truth.filter(r => r.sentiment === label))]));
  for (const label of SENTIMENTS) {
    const tp = matrix[label][label], predictedCount = predictions.filter(r => r.sentiment === label).length;
    const item = bySentiment[label]; item.precision = predictedCount ? tp / predictedCount : null; item.recall = item.accuracy;
    item.f1 = item.precision !== null && item.recall !== null && item.precision + item.recall ? 2 * item.precision * item.recall / (item.precision + item.recall) : null;
  }
  const byCategory = Object.fromEntries([...new Set(truth.flatMap(r => r.categories || []))].sort().map(label => [label, metric(truth.filter(r => r.categories?.includes(label)))]));
  const correct = truth.filter(r => predicted.get(r.id).sentiment === r.sentiment).length;
  const categories = [...Object.values(bySentiment), ...Object.values(byCategory)];
  return { sampleSize: truth.length, correct, overallAccuracy: correct / truth.length, overallAccuracyInterval: interval(correct, truth.length), confusionMatrix: matrix,
    confusionMatrixAxes: { rows: 'expected', columns: 'predicted' }, bySentiment, byCategory,
    errors: truth.filter(r => predicted.get(r.id).sentiment !== r.sentiment).map(r => ({ id: r.id, expected: r.sentiment, predicted: predicted.get(r.id).sentiment })),
    targets: { overall: 0.85, category: 0.8, minimumCategorySample, sampleMinimumApproved: false },
    overallStatus: correct / truth.length >= 0.85 ? 'passed' : 'failed',
    categoryStatus: categories.some(r => r.status === 'failed') ? 'failed' : categories.some(r => !r.adequatelySampled) ? 'insufficient-sample' : 'passed',
    predictionsSha256: hash(predictions),
  };
}
