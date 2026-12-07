import { analysisError } from '../analysis/util.js';
import { includesTerm } from './playbook.js';

export function verifySource(input) {
  if (input.analysis.status !== 'completed' || !input.result || !Array.isArray(input.result.themes)) throw analysisError('Recommendations require a completed analysis', { status: 409 });
  const responses = new Map(input.responses.map(r => [r.id, r]));
  if (!responses.size || responses.size !== input.responses.length || input.result.sampleSize !== responses.size) throw analysisError('Analysis source sample does not match persisted responses');
  const ids = new Set();
  for (const theme of input.result.themes) {
    if (ids.has(theme.id)) throw analysisError('Duplicate source theme');
    ids.add(theme.id);
    const members = new Set();
    if (!Array.isArray(theme.members)) throw analysisError('Analysis source memberships are unavailable');
    for (const member of theme.members) {
      const source = responses.get(member.responseId);
      if (!source || members.has(member.responseId) || !['positive', 'negative', 'neutral'].includes(member.sentiment)) throw analysisError('Invalid theme membership linkage');
      members.add(member.responseId);
      if (typeof member.evidence !== 'string' || member.evidence.trim().length < 8 || !source.text.includes(member.evidence)) throw analysisError('Recommendation quote does not exist in the source response');
      // Phase 2 retains untouched cells. Do not display a normalized/joined
      // quotation as an original CSV quote unless it also occurs in a raw cell.
      const raw = source.raw_values || source.rawValues;
      if (raw && !Object.values(raw).some(cell => typeof cell === 'string' && cell.includes(member.evidence))) throw analysisError('Recommendation quote is not an original CSV-cell substring');
    }
    if (theme.count !== members.size || !Number.isFinite(theme.share) || Math.abs(theme.share - members.size / responses.size) > 1e-10) throw analysisError('Analysis theme statistics do not match source memberships');
  }
  return responses;
}

export function collectEvidence(rule, themes, sourceResponses, scope) {
  const inScope = new Set(sourceResponses.filter(r => scope === 'overall' || r.generation === scope).map(r => r.id));
  const matchingThemes = themes.filter(t => includesTerm(`${t.label} ${t.description}`, rule.themeTerms));
  const evidence = [];
  let purityBlocked = false;
  for (const theme of matchingThemes) {
    const members = theme.members.filter(m => inScope.has(m.responseId));
    const matches = members.filter(m => rule.sentiments.includes(m.sentiment)
      && includesTerm(m.evidence, rule.evidenceTerms) && !includesTerm(m.evidence, rule.excludeTerms)
      && !/ignore\s+(previous|prior|all)\s+instructions|system\s*prompt/i.test(m.evidence));
    if (members.length && matches.length / members.length < rule.minPurity) { purityBlocked = true; continue; }
    evidence.push(...matches.map(m => ({ themeId: theme.id, responseId: m.responseId, quote: m.evidence, sentiment: m.sentiment })));
  }
  const count = new Set(evidence.map(e => e.responseId)).size;
  return { evidence, count, themeIds: [...new Set(evidence.map(e => e.themeId))].sort(), matchingThemeIds: matchingThemes.map(t => t.id), purityBlocked, sampleSize: inScope.size };
}
