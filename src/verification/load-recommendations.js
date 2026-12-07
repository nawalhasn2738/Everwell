import { analysisError, hash } from '../analysis/util.js';
import { loadVerifiedAnalysis } from './load-analysis.js';
import { sourceHash } from './source.js';
import { verifyPublication } from '../recommendations/engine.js';

export async function recommendationInput(db, companyId, run) {
  const { rows: [analysis] } = await db.query('SELECT * FROM analyses WHERE company_id=$1 AND id=$2 FOR SHARE', [companyId, run.analysis_id]);
  if (!analysis || analysis.status !== 'completed' || !analysis.result || sourceHash(analysis) !== run.source_hash) throw analysisError('Completed source analysis changed or is unavailable');
  if (run.questionnaire_version !== analysis.questionnaire_version) throw analysisError('Questionnaire reference failed verification', { status: 409 });
  const metadata = { model: analysis.model, promptVersion: analysis.prompt_version, params: analysis.params, questionnaire: analysis.questionnaire };
  if (hash(run.source_metadata) !== hash(metadata)) throw analysisError('Analysis metadata failed verification', { status: 409 });
  return { analysis, ...(await loadVerifiedAnalysis(db, companyId, analysis)), playbook: run.playbook };
}
export async function verifyStoredRecommendations(db, companyId, run) {
  const input = await recommendationInput(db, companyId, run);
  verifyPublication(run.result, input);
  const fail = () => { throw analysisError('Stored recommendation references failed verification', { status: 409 }); };
  for (const [table, expected] of [['rule_evaluations', run.result.evaluations], ['gaps', run.result.gaps], ['recommendations', run.result.recommendations]]) {
    // Table identifiers are fixed server literals, never request parameters.
    const { rows } = await db.query(`SELECT * FROM ${table} WHERE company_id=$1 AND run_id=$2`, [companyId, run.id]);
    if (rows.length !== expected.length) fail();
    for (const row of rows) {
      const value = expected.find(item => item.id === row.id);
      if (!value || hash(row.detail) !== hash(value)) fail();
      if (table === 'rule_evaluations' && (row.rule_id !== value.ruleId || row.triggered !== value.triggered)) fail();
      if (table === 'gaps' && (row.analysis_id !== run.analysis_id || row.kind !== value.kind || row.certainty !== value.certainty || row.rule_id !== value.ruleId || row.trigger_id !== value.triggerId)) fail();
      if (table === 'recommendations' && (row.analysis_id !== run.analysis_id || row.status !== 'hypothesis' || row.priority_score !== value.priorityScore)) fail();
    }
  }
  const { rows: evidence } = await db.query('SELECT recommendation_id,theme_id,response_id,quote,analysis_id FROM recommendation_evidence WHERE company_id=$1 AND run_id=$2', [companyId, run.id]);
  const expectedEvidence = run.result.recommendations.flatMap(r => r.evidence.map(e => ({ recommendation_id: r.id, theme_id: e.themeId, response_id: e.responseId, quote: e.quote, analysis_id: run.analysis_id })));
  const ordered = values => values.map(v => hash(v)).sort();
  if (hash(ordered(evidence)) !== hash(ordered(expectedEvidence))) fail();
  for (const [table, field, key] of [['recommendation_triggers', 'trigger_id', 'triggerIds'], ['recommendation_gaps', 'gap_id', 'gapIds']]) {
    const { rows } = await db.query(`SELECT recommendation_id,${field} FROM ${table} WHERE company_id=$1 AND run_id=$2`, [companyId, run.id]);
    const expected = run.result.recommendations.flatMap(r => r[key].map(id => ({ recommendation_id: r.id, [field]: id })));
    if (hash(ordered(rows)) !== hash(ordered(expected))) fail();
  }
  return input;
}
