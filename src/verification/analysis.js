import { analysisError, hash } from '../analysis/util.js';
import { safeThemeText } from '../security/prompts.js';
import { quoteExists } from './quotes.js';
import { buildUnits } from '../analysis/units.js';
import { ANALYSIS_METHOD, ANALYSIS_LIMITATIONS } from '../analysis/statistics.js';
import { instructionOnly } from '../analysis/source-policy.js';
import { MEMBERSHIP_REVIEW_VERSION } from '../analysis/membership-review.js';

const fail = () => { throw analysisError('Analysis verification failed: source, statistics or evidence mismatch', { status: 409 }); };
const tally = rows => {
  const out = { positive: 0, negative: 0, neutral: 0, mixed: 0 };
  for (const row of rows) {
    if (!['positive', 'negative', 'neutral'].includes(row.sentiment) || typeof row.mixed !== 'boolean') fail();
    out[row.sentiment]++; if (row.mixed) out.mixed++;
  }
  return out;
};
export function verifyAnalysisResult(result, sources, settings, config) {
  let numericalChecks = 0, quotesChecked = 0;
  const equal = (actual, expected) => { if (actual === undefined || hash(actual) !== hash(expected)) fail(); };
  const number = (actual, expected) => { numericalChecks++; if (typeof actual !== 'number' || !Number.isFinite(actual) || Math.abs(actual - expected) > 1e-12) fail(); };
  if (!result || !Array.isArray(result.responses) || !Array.isArray(result.themes) || !sources.length) fail();
  const byId = new Map(sources.map(r => [r.id, r]));
  if(config?.membershipReviewVersion) {
    if(config.membershipReviewVersion!==MEMBERSHIP_REVIEW_VERSION || result.membershipReview?.version!==config.membershipReviewVersion || !Array.isArray(result.membershipReview.decisions)) fail();
    const decisions=new Map();
    for(const decision of result.membershipReview.decisions) {
      if(!decision||typeof decision.themeId!=='string'||typeof decision.reason!=='string'||!decision.reason.trim()||decision.reason.length>240)fail();
      const key=JSON.stringify([decision.responseId,decision.themeId]);
      if(decisions.has(key)||!byId.has(decision.responseId)||typeof decision.supported!=='boolean'||!quoteExists(decision.evidence,byId.get(decision.responseId)))fail();
      decisions.set(key,decision);
    }
    for(const row of result.responses) {
      if(!row||!Array.isArray(row.themes))fail();
      for(const theme of row.themes) {
        const decision=decisions.get(JSON.stringify([row.id,theme.id]));
        if(!decision?.supported||decision.evidence!==theme.evidence)fail();
      }
    }
    number(result.diagnostics?.membershipsReviewed,result.membershipReview.decisions.length);
    number(result.diagnostics?.membershipsRejected,result.membershipReview.decisions.filter(d=>!d.supported).length);
  }
  equal(result.method, ANALYSIS_METHOD); equal(result.limitations, ANALYSIS_LIMITATIONS);
  if (byId.size !== sources.length || result.responses.length !== sources.length) fail();
  const classified = new Map();
  for (const row of result.responses) {
    if (!byId.has(row.id) || classified.has(row.id) || typeof row.relevant !== 'boolean' || !Array.isArray(row.themes) || (!row.relevant && row.themes.length)) fail();
    if (instructionOnly(byId.get(row.id).text, config) && (row.relevant || row.sentiment !== 'neutral' || row.mixed || row.themes.length)) fail();
    if (new Set(row.themes.map(t => t.id)).size !== row.themes.length) fail();
    classified.set(row.id, row);
  }
  number(result.sampleSize, sources.length);
  number(result.lowSampleThreshold, settings.lowSampleThreshold);
  equal(result.lowSample, sources.length < settings.lowSampleThreshold);
  number(result.relevantResponses, result.responses.filter(r => r.relevant).length);
  number(result.unassignedResponses, result.responses.filter(r => !r.themes.length).length);
  const overall = tally(result.responses);
  for (const key of Object.keys(overall)) number(result.sentiment?.[key], overall[key]);
  const ids = new Set();
  for (const theme of result.themes) {
    if (ids.has(theme.id) || !safeThemeText(theme.label) || !safeThemeText(theme.description) || !Array.isArray(theme.members) || !Array.isArray(theme.quotes) || !Array.isArray(theme.segments)) fail();
    ids.add(theme.id);
    const seen = new Set();
    for (const member of theme.members) {
      if (seen.has(member.responseId) || !byId.has(member.responseId) || !quoteExists(member.evidence, byId.get(member.responseId))) fail();
      quotesChecked++; seen.add(member.responseId);
      const association = classified.get(member.responseId).themes.find(t => t.id === theme.id);
      if (!association || association.sentiment !== member.sentiment || association.mixed !== member.mixed || association.evidence !== member.evidence) fail();
    }
    if (!seen.size) fail();
    number(theme.count, seen.size); number(theme.share, seen.size / sources.length);
    const totals = tally(theme.members);
    for (const key of Object.keys(totals)) number(theme.sentiment?.[key], totals[key]);
    if (theme.quotes.length !== Math.min(5, seen.size)) fail();
    const displayedIds = new Set();
    for (const quote of theme.quotes) {
      if (displayedIds.has(quote.responseId) || !theme.members.some(m => m.responseId === quote.responseId && m.evidence === quote.text) || !quoteExists(quote.text, byId.get(quote.responseId))) fail();
      quotesChecked++; displayedIds.add(quote.responseId);
    }
    const generations = [...settings.generationBands.map(b => b.name), 'Unknown'];
    if (theme.segments.length !== generations.length || new Set(theme.segments.map(s => s.generation)).size !== generations.length) fail();
    for (const generation of generations) {
      const segment = theme.segments.find(s => s.generation === generation); if (!segment) fail();
      const group = sources.filter(r => r.generation === generation), groupIds = new Set(group.map(r => r.id));
      const members = theme.members.filter(m => groupIds.has(m.responseId));
      number(segment.sampleSize, group.length); number(segment.count, members.length); number(segment.share, group.length ? members.length / group.length : 0);
      equal(segment.lowSample, group.length < settings.lowSampleThreshold);
      const totals = tally(members); for (const key of Object.keys(totals)) number(segment.sentiment?.[key], totals[key]);
    }
  }
  for (const row of result.responses) for (const theme of row.themes) {
    if (!ids.has(theme.id) || !result.themes.find(t => t.id === theme.id).members.some(m => m.responseId === row.id)) fail();
  }
  if (config && result.diagnostics) {
    const units = buildUnits(sources, config);
    number(result.diagnostics.skippedResponses, units.skippedResponses);
    number(result.diagnostics.truncatedResponses, units.truncatedResponses);
  }
  return { version: 'verification-v1', numericalChecks, numericalPassRate: 1, quotesChecked, quotePassRate: 1 };
}
