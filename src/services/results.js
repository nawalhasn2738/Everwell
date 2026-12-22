import { analysisError } from '../analysis/util.js';

export function filterVerbatims(bundle, query) {
  for (const key of ['theme','segment','sentiment','page','response']) if (query[key] !== undefined && typeof query[key] !== 'string') throw analysisError('Use one value for each response filter.');
  const theme = query.theme || '', segment = query.segment || '', sentiment = query.sentiment || '', response = query.response || '';
  if (response && !bundle.verbatims.some(row => row.id === response)) throw analysisError('Choose a response from this analysis.');
  const generations = [...bundle.settings.generationBands.map(b => b.name), 'Unknown'];
  if (theme && theme !== '__unassigned__' && !bundle.result.themes.some(t => t.id === theme)) throw analysisError('Choose a theme from this analysis.');
  if (segment && !generations.includes(segment)) throw analysisError('Choose a generation from this analysis.');
  if (!['','positive','negative','neutral','mixed'].includes(sentiment)) throw analysisError('Choose a valid sentiment.');
  if (query.page !== undefined && (!/^\d{1,6}$/.test(query.page) || Number(query.page) < 1)) throw analysisError('Choose a valid response page.');
  const page = Number(query.page || 1), pageSize = 50;
  const matching = bundle.verbatims.filter(row => {
    const association = theme && theme !== '__unassigned__' ? row.themes.find(t => t.id === theme) : null;
    return (!response || row.id === response) && (!theme || (theme === '__unassigned__' ? !row.themes.length : !!association)) && (!segment || row.generation === segment)
      && (!sentiment || (sentiment === 'mixed' ? (association || row).mixed : (association || row).sentiment === sentiment));
  });
  const sampleSize = segment ? bundle.verbatims.filter(r => r.generation === segment).length : bundle.verbatims.length;
  return { rows: matching.slice((page - 1)*pageSize, page*pageSize), matched: matching.length, total: bundle.verbatims.length,
    sampleSize, lowSample: sampleSize < bundle.settings.lowSampleThreshold, page, pageSize, pages: Math.max(1, Math.ceil(matching.length/pageSize)),
    filters: { theme, segment, sentiment, response }, generations };
}

const parameterKeys = ['provider','apiBackend','gatewayBaseUrl','providerProtocolVersion','embeddingTaskVersion','sourcePolicyVersion','ollamaOptions','labelPromptVersion','labelPolicyVersion','labelMaxAttempts','classificationPolicyVersion','classificationConfigVersion','classificationSchemaVersion','classificationReuseVersion','membershipReviewVersion','provenanceVersion','classificationMaxAttempts','algorithm','dimensions','similarityThreshold','minClusterRespondents','maxThemes','maxUnitsPerResponse','maxUnitChars','maxResponseChars','embeddingBatchSize','classificationBatchSize','maxDiscoveryClusters','sampleUnitsPerCluster','requestTimeoutMs','verificationVersion','securityVersion'];
export function exportBundle(bundle) {
  const { analysis, result, recommendation } = bundle;
  return {
    exportVersion: 'everwell-export-v1',
    provenance: result.provenance || { status: 'not-captured', note: 'Historical run; model digests and evaluation provenance were not captured.' },
    analysis: { id: analysis.id, surveyId: analysis.survey_id, surveyName: bundle.survey.filename, status: analysis.status, createdAt: analysis.created_at,
      model: analysis.model, embeddingModel: analysis.embedding_model, promptVersion: analysis.prompt_version, questionnaireVersion: analysis.questionnaire_version,
      parameters: Object.fromEntries(parameterKeys.filter(key => analysis.params[key] !== undefined).map(key => [key, analysis.params[key]])) },
    method: result.method, sampleSize: result.sampleSize, lowSampleThreshold: result.lowSampleThreshold, lowSample: result.lowSample,
    sentiment: result.sentiment, relevantResponses: result.relevantResponses, unassignedResponses: result.unassignedResponses,
    themes: result.themes.map(({ members, ...theme }) => ({ ...theme, responseIds: members.map(m => m.responseId) })),
    recommendationRun: recommendation ? { id: recommendation.id, status: recommendation.status, engineVersion: recommendation.engine_version, playbookVersion: recommendation.playbook.version,
      questionnaireVersion: recommendation.questionnaire_version,
      ...(recommendation.status === 'completed' ? { gaps: recommendation.result.gaps, rules: recommendation.result.evaluations,
        recommendations: recommendation.result.recommendations, suppressed: recommendation.result.suppressed } : { gaps: [], rules: [], recommendations: [], suppressed: [] }) } : null,
    verbatims: bundle.verbatims,
    verification: { status: 'verified_before_export', sourceQuotesAndNumericalClaims: true },
    limitations: [...result.limitations, ...(recommendation?.status === 'completed' ? recommendation.result.limitations : ['No completed recommendation run is selected. No partial recommendations are exported.']),
      'Theme and sentiment meaning are model interpretations; verified provenance does not prove semantic correctness.',
      'Missing themes and untriggered rules may reflect discovery/evidence limitations; no reference-truth coverage is inferred for this dataset.',
      'CSV text cells starting with spreadsheet formula characters are prefixed with an apostrophe. Nested originalFields/quotes JSON and the JSON export retain original strings.'],
  };
}

export function csvCell(value) {
  let text = value === undefined || value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (typeof value !== 'number' && (/^[\s]*[=+\-@]/u.test(text) || /^[\t\r\n]/.test(text))) text = `'${text}`;
  return `"${text.replaceAll('"','""')}"`;
}
export function exportCsv(data) {
  const columns = ['record_type','analysis_id','recommendation_run_id','id','theme_id','rule_ids','segment','sentiment','mixed','count','share','sample_size','low_sample','certainty','text','source_response_ids','quotes','references','method','limitations'];
  const rows = [];
  const add = row => rows.push(columns.map(key => csvCell({ analysis_id: data.analysis.id, recommendation_run_id: data.recommendationRun?.id || '', ...row }[key])).join(','));
  add({ record_type: 'method', id: data.analysis.id, sample_size: data.sampleSize, low_sample: data.lowSample, method: data.method, limitations: data.limitations,
    references: { analysis: data.analysis, provenance: data.provenance, lowSampleThreshold: data.lowSampleThreshold, verification: data.verification, recommendationStatus: data.recommendationRun?.status || 'not_generated' } });
  for (const [sentiment, count] of Object.entries(data.sentiment)) add({ record_type: 'sentiment_total', sentiment, count, sample_size: data.sampleSize });
  for (const theme of data.themes) {
    add({ record_type: 'theme', id: theme.id, theme_id: theme.id, text: theme.label, count: theme.count, share: theme.share, sample_size: data.sampleSize,
      low_sample: data.lowSample, quotes: theme.quotes, source_response_ids: theme.responseIds, references: { description: theme.description, sentiment: theme.sentiment } });
    for (const segment of theme.segments) add({ record_type: 'segment', theme_id: theme.id, segment: segment.generation, count: segment.count, share: segment.share, sample_size: segment.sampleSize, low_sample: segment.lowSample, references: segment.sentiment });
  }
  for (const gap of data.recommendationRun?.gaps || []) add({ record_type: 'gap', id: gap.id, rule_ids: [gap.ruleId], segment: gap.scope, certainty: gap.certainty,
    text: gap.description, count: gap.count, share: gap.share, sample_size: gap.sampleSize, low_sample: gap.lowSample, references: gap });
  for (const rule of data.recommendationRun?.rules || []) add({ record_type: 'rule_audit', id: rule.id, rule_ids: [rule.ruleId], segment: rule.scope,
    count: rule.count, share: rule.share, sample_size: rule.sampleSize, low_sample: rule.lowSample, references: rule });
  for (const recommendation of data.recommendationRun?.recommendations || []) add({ record_type: 'recommendation', id: recommendation.id, rule_ids: recommendation.ruleIds,
    certainty: recommendation.status, text: recommendation.text, quotes: recommendation.quotes, source_response_ids: recommendation.responseIds, references: recommendation });
  for (const row of data.verbatims) add({ record_type: 'verbatim', id: row.id, segment: row.generation, sentiment: row.sentiment, mixed: row.mixed,
    text: row.originalFields.map(f => f.text).join('\n'), references: { originalFields: row.originalFields, themes: row.themes, relevant: row.relevant, region: row.region } });
  return columns.map(csvCell).join(',') + '\r\n' + rows.join('\r\n') + '\r\n';
}
