import { analysisError, hash } from '../analysis/util.js';
import { verifyAnalysisResult } from './analysis.js';

export async function loadVerifiedAnalysis(db, companyId, analysis) {
  if (analysis.status !== 'completed' || !analysis.result) throw analysisError('A completed verified analysis is required', { status: 409 });
  const { rows: [survey] } = await db.query('SELECT settings FROM surveys WHERE company_id=$1 AND id=$2', [companyId, analysis.survey_id]);
  const { rows: sources } = await db.query('SELECT id,text,generation,region,raw_values FROM responses WHERE company_id=$1 AND survey_id=$2 ORDER BY source_row,id', [companyId, analysis.survey_id]);
  const { rows: classifications } = await db.query('SELECT response_id,sentiment,mixed,relevant FROM analysis_responses WHERE company_id=$1 AND analysis_id=$2', [companyId, analysis.id]);
  const { rows: memberships } = await db.query('SELECT theme_id,response_id,sentiment,mixed,evidence FROM theme_responses WHERE company_id=$1 AND analysis_id=$2 ORDER BY theme_id,response_id', [companyId, analysis.id]);
  const { rows: themes } = await db.query('SELECT * FROM themes WHERE company_id=$1 AND analysis_id=$2', [companyId, analysis.id]);
  const { rows: segments } = await db.query('SELECT * FROM segment_stats WHERE company_id=$1 AND analysis_id=$2', [companyId, analysis.id]);
  const members = themeId => memberships.filter(m => m.theme_id === themeId).map(m => ({ responseId: m.response_id, sentiment: m.sentiment, mixed: m.mixed, evidence: m.evidence }));
  const responses = classifications.map(r => ({ id: r.response_id, sentiment: r.sentiment, mixed: r.mixed, relevant: r.relevant, themes: memberships.filter(m => m.response_id === r.response_id).map(m => ({ id: m.theme_id, sentiment: m.sentiment, mixed: m.mixed, evidence: m.evidence })) }));
  const result = { ...analysis.result, responses, themes: analysis.result.themes.map(t => ({ ...t, members: members(t.id) })) };
  if (themes.length !== result.themes.length || memberships.some(m => !themes.some(t => t.id === m.theme_id))) throw analysisError('Analysis references failed verification', { status: 409 });
  for (const theme of themes) {
    const expected = result.themes.find(t => t.id === theme.id);
    const compare = t => ({ label: t.label, description: t.description, count: t.count, share: t.share, sentiment: t.sentiment, quotes: t.quotes });
    if (!expected || hash(compare(theme)) !== hash(compare(expected))) throw analysisError('Analysis stored claims failed verification', { status: 409 });
    const normalized = segments.filter(s => s.theme_id === theme.id).map(s => ({ generation: s.generation, count: s.count, share: s.share, sampleSize: s.sample_size, lowSample: s.low_sample, sentiment: s.sentiment })).sort((a, b) => a.generation.localeCompare(b.generation));
    if (hash(normalized) !== hash([...expected.segments].sort((a, b) => a.generation.localeCompare(b.generation)))) throw analysisError('Analysis segment references failed verification', { status: 409 });
  }
  const verification = verifyAnalysisResult(result, sources, survey.settings, analysis.params);
  return { result, responses: sources, settings: survey.settings, verification };
}
