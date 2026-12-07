import { cosine, normalize } from './util.js';

export async function discoverClusters(units, config, checkpoint = async () => {}) {
  const clusters = [];
  let overflowUnits = 0;
  // Stable input order and first-match tie breaks make this reproducible for
  // fixed vectors. Sentence units naturally permit overlapping memberships.
  for (const [index, unit] of units.entries()) {
    if (index % 128 === 0) await checkpoint();
    let best = null, score = config.similarityThreshold;
    for (const cluster of clusters) {
      const similarity = cosine(unit.vector, cluster.centroid);
      if (similarity >= score) { score = similarity; best = cluster; }
    }
    if (!best) {
      if (clusters.length >= config.maxDiscoveryClusters) { overflowUnits++; continue; }
      best = { units: [], sum: Array(unit.vector.length).fill(0), centroid: unit.vector };
      clusters.push(best);
    }
    best.units.push(unit);
    best.sum = best.sum.map((v, i) => v + unit.vector[i]);
    best.centroid = normalize(best.sum, unit.vector.length);
  }
  const candidates = clusters.filter(c => new Set(c.units.map(u => u.responseId)).size >= config.minClusterRespondents)
    .sort((a, b) => new Set(b.units.map(u => u.responseId)).size - new Set(a.units.map(u => u.responseId)).size)
    .slice(0, config.maxThemes)
    .map((c, i) => ({ id: `t${i + 1}`, units: c.units, centroid: c.centroid }));
  return { clusters: candidates, overflowUnits, discardedClusters: clusters.length - candidates.length };
}
