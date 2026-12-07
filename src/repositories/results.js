import { withTenant } from '../db.js';
import { analysisError } from '../analysis/util.js';
import { loadVerifiedAnalysis } from '../verification/load-analysis.js';
import { verifyStoredRecommendations } from '../verification/load-recommendations.js';
import { storedFailure } from '../security/errors.js';

export function createResultsRepository(pool) {
  return {
    bundle: (companyId, id) => withTenant(pool, companyId, async db => {
      const { rows: [analysis] } = await db.query('SELECT * FROM analyses WHERE company_id=$1 AND id=$2', [companyId, id]);
      if (!analysis) throw analysisError('Not found', { status: 404 });
      const verified = await loadVerifiedAnalysis(db, companyId, analysis);
      const { rows: [survey] } = await db.query('SELECT filename,mapping FROM surveys WHERE company_id=$1 AND id=$2', [companyId, analysis.survey_id]);
      const { rows: runs } = await db.query('SELECT id,status,progress,stage,created_at,last_error FROM recommendation_runs WHERE company_id=$1 AND analysis_id=$2 ORDER BY created_at DESC,id DESC LIMIT 20', [companyId, id]);
      let recommendation = null;
      if (runs.length) {
        recommendation = (await db.query('SELECT * FROM recommendation_runs WHERE company_id=$1 AND id=$2 AND analysis_id=$3', [companyId, runs[0].id, id])).rows[0];
        if (recommendation.status === 'completed') await verifyStoredRecommendations(db, companyId, recommendation);
        else recommendation.result = null; // Never leak incomplete output, including exports.
        recommendation.last_error = storedFailure(recommendation.last_error);
      }
      const classifications = new Map(verified.result.responses.map(r => [r.id, r]));
      const labels = new Map(verified.result.themes.map(t => [t.id, t.label]));
      const verbatims = verified.responses.map(source => {
        const classification = classifications.get(source.id);
        const originalFields = ['text','likes','dislikes'].filter(field => survey.mapping[field])
          .map(field => ({ field, text: source.raw_values[survey.mapping[field]], origin: 'original_csv_cell' }));
        if (!originalFields.length) originalFields.push({ field: 'text', text: source.text, origin: 'stored_cleaned_response' });
        return { id: source.id, generation: source.generation, region: source.region, originalFields,
          sentiment: classification.sentiment, mixed: classification.mixed, relevant: classification.relevant,
          themes: classification.themes.map(t => ({ ...t, label: labels.get(t.id) })) };
      });
      return { analysis, result: verified.result, verification: verified.verification, settings: verified.settings, survey,
        verbatims, recommendation, recommendationRuns: runs.map(r => ({ ...r, last_error: storedFailure(r.last_error) })) };
    }),
  };
}
