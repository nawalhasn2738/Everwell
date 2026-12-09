import {analysisStatistics} from './statistics.js';
export function finalizeClassifications({responses,labels,classifications,settings,diagnostics,config}) {
  const order = new Map(responses.map((r, i) => [r.id, i]));
  classifications.sort((a, b) => order.get(a.id) - order.get(b.id));
  const result = analysisStatistics(responses, labels, classifications, settings, diagnostics);
  // Candidate cluster support is not final support: classification may reject
  // members. Suppress under-supported themes instead of inventing extra quotes.
  const kept = new Set(result.themes.filter(t => t.count >= config.minClusterRespondents).map(t => t.id));
  result.diagnostics.suppressedThemes = result.themes.length - kept.size;
  result.themes = result.themes.filter(t => kept.has(t.id));
  result.responses = result.responses.map(r => ({ ...r, themes: r.themes.filter(t => kept.has(t.id)) }));
  result.unassignedResponses = result.responses.filter(r => !r.themes.length).length;
  return result;
}
