import { randomUUID } from 'node:crypto';
import { withTenant } from '../db.js';
import { hash, analysisError, batches } from '../analysis/util.js';
import { verifyAnalysisResult } from '../verification/analysis.js';
import { loadVerifiedAnalysis } from '../verification/load-analysis.js';
import { storedFailure } from '../security/errors.js';

export function createAnalysisRepository(pool) {
  return {
    latestCompleted: (companyId, surveyId) => withTenant(pool, companyId, async db =>
      (await db.query("SELECT id FROM analyses WHERE company_id=$1 AND survey_id=$2 AND status='completed' ORDER BY created_at DESC,id DESC LIMIT 1", [companyId, surveyId])).rows[0]?.id || null),
    list: companyId => withTenant(pool, companyId, async db => (await db.query('SELECT a.id,a.survey_id,a.status,a.progress,a.stage,a.created_at,a.last_error,s.filename FROM analyses a JOIN surveys s ON s.company_id=a.company_id AND s.id=a.survey_id WHERE a.company_id=$1 ORDER BY a.created_at DESC LIMIT 100', [companyId])).rows.map(row => ({ ...row, last_error: storedFailure(row.last_error) }))),
    find: (companyId, id) => withTenant(pool, companyId, async db => {
      const row = (await db.query('SELECT * FROM analyses WHERE company_id=$1 AND id=$2', [companyId, id])).rows[0];
      if (row?.status === 'completed') await loadVerifiedAnalysis(db, companyId, row);
      if (row) row.last_error = storedFailure(row.last_error);
      return row;
    }),
    enqueue: (user, surveyId, config) => withTenant(pool, user.company_id, async db => {
      // Serialize enqueue/remapping on the same survey row, including concurrent
      // identical submissions. The database trigger also rechecks validity.
      const { rows: [survey] } = await db.query('SELECT * FROM surveys WHERE company_id=$1 AND id=$2 FOR UPDATE', [user.company_id, surveyId]);
      if (!survey) throw analysisError('Not found', { status: 404 });
      const { rows: [count] } = await db.query('SELECT count(*)::int AS count FROM responses WHERE company_id=$1 AND survey_id=$2', [user.company_id, surveyId]);
      if (survey.status !== 'ready' || survey.validation.valid !== true || !count.count || count.count !== survey.statistics?.respondents) throw analysisError('Survey is not validated and ready for analysis', { status: 409 });
      const { rows: [questionnaire] } = await db.query('SELECT version,context FROM questionnaires WHERE company_id=$1 ORDER BY version DESC LIMIT 1', [user.company_id]);
      const context = questionnaire?.context || {};
      if (JSON.stringify(context).length > 20000) throw analysisError('Questionnaire context exceeds the analysis limit');
      const runKey = hash({ surveyId, mappingVersion: survey.mapping_version, config, questionnaire });
      const { rows: [existing] } = await db.query('SELECT id FROM analyses WHERE company_id=$1 AND run_key=$2', [user.company_id, runKey]);
      if (existing) return existing.id;
      const id = randomUUID(), jobId = randomUUID();
      await db.query("INSERT INTO jobs(id,company_id,requested_by,type,survey_id,payload) VALUES($1,$2,$3,'survey_analysis',$4,$5)", [jobId, user.company_id, user.id, surveyId, { analysisId: id }]);
      await db.query(`INSERT INTO analyses(id,company_id,survey_id,job_id,run_key,model,embedding_model,prompt_version,params,questionnaire_version,questionnaire)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [id, user.company_id, surveyId, jobId, runKey, config.model, config.embeddingModel, config.promptVersion, config, questionnaire?.version ?? null, context]);
      return id;
    }),
    retry: (companyId, id) => withTenant(pool, companyId, async db => {
      const { rows: [analysis] } = await db.query('SELECT * FROM analyses WHERE company_id=$1 AND id=$2 FOR UPDATE', [companyId, id]);
      if (!analysis) throw analysisError('Not found', { status: 404 });
      if (analysis.status !== 'failed') throw analysisError('Only failed analyses can be retried', { status: 409 });
      await db.query("UPDATE jobs SET status='pending',attempts=0,available_at=now(),lock_token=NULL,locked_at=NULL,finished_at=NULL,last_error=NULL WHERE company_id=$1 AND id=$2", [companyId, analysis.job_id]);
      await db.query("UPDATE analyses SET status='queued',stage='queued',progress=0,last_error=NULL,finished_at=NULL WHERE company_id=$1 AND id=$2", [companyId, id]);
    }),
  };
}

// Every mutating worker operation is fenced in a short tenant transaction.
// No database transaction remains open during an external API request.
export function createAnalysisJobRepository(pool, job) {
  let embeddingModel = 'text-embedding-3-small';
  let embeddingDimensions = 1536, embeddingProvider = 'openai';
  const owned = fn => withTenant(pool, job.company_id, async db => {
    const { rows: [current] } = await db.query("SELECT id FROM jobs WHERE company_id=$1 AND id=$2 AND lock_token=$3 AND status='running' AND locked_at>now()-interval '5 minutes' FOR UPDATE", [job.company_id, job.id, job.lock_token]);
    if (!current) throw analysisError('Job lease lost');
    await db.query('UPDATE jobs SET locked_at=now() WHERE company_id=$1 AND id=$2', [job.company_id, job.id]);
    return fn(db);
  });
  const id = job.payload.analysisId;
  return {
    async load() {
      return owned(async db => {
        const { rows: [analysis] } = await db.query('SELECT * FROM analyses WHERE company_id=$1 AND id=$2 AND job_id=$3 AND survey_id=$4', [job.company_id, id, job.id, job.survey_id]);
        if (!analysis) throw analysisError('Analysis/job linkage is invalid');
        embeddingModel = analysis.embedding_model;
        embeddingDimensions = analysis.params.dimensions;
        embeddingProvider = analysis.params.provider || 'openai';
        const { rows: [survey] } = await db.query('SELECT * FROM surveys WHERE company_id=$1 AND id=$2', [job.company_id, analysis.survey_id]);
        const { rows: responses } = await db.query('SELECT id,respondent_id,text,generation,region,raw_values FROM responses WHERE company_id=$1 AND survey_id=$2 ORDER BY source_row,id', [job.company_id, analysis.survey_id]);
        if (!survey || survey.status !== 'ready' || !survey.validation.valid || !responses.length || responses.length !== survey.statistics?.respondents) throw analysisError('Survey is no longer valid');
        return { analysis, survey, responses };
      });
    },
    checkpoint: (stage, progress) => owned(db => db.query("UPDATE analyses SET status='running',stage=$3,progress=$4,last_error=NULL WHERE company_id=$1 AND id=$2 AND job_id=$5", [job.company_id, id, stage, progress, job.id])),
    cache: {
      getEmbedding: key => owned(async db => {
        const row = (await db.query('SELECT embedding::text AS vector FROM embedding_cache WHERE company_id=$1 AND cache_key=$2', [job.company_id, key])).rows[0];
        return row ? JSON.parse(row.vector) : null;
      }),
      putEmbedding: (key, vector) => owned(db => db.query('INSERT INTO embedding_cache(company_id,cache_key,model,dimensions,embedding,provider) VALUES($1,$2,$3,$4,$5::vector,$6) ON CONFLICT DO NOTHING', [job.company_id, key, embeddingModel, embeddingDimensions, JSON.stringify(vector), embeddingProvider])),
      getLlm: key => owned(async db => (await db.query('SELECT value FROM llm_cache WHERE company_id=$1 AND cache_key=$2', [job.company_id, key])).rows[0]?.value || null),
      putLlm: (key, value) => owned(db => db.query('INSERT INTO llm_cache(company_id,cache_key,value) VALUES($1,$2,$3) ON CONFLICT(company_id,cache_key) DO UPDATE SET value=excluded.value', [job.company_id, key, value])),
    },
    complete: result => owned(async db => {
      const { rows: [sourceAnalysis] } = await db.query('SELECT * FROM analyses WHERE company_id=$1 AND id=$2 AND job_id=$3 AND survey_id=$4', [job.company_id, id, job.id, job.survey_id]);
      if (!sourceAnalysis) throw analysisError('Analysis/job linkage is invalid');
      const { rows: [survey] } = await db.query('SELECT settings FROM surveys WHERE company_id=$1 AND id=$2', [job.company_id, job.survey_id]);
      const { rows: sources } = await db.query('SELECT id,text,generation,raw_values FROM responses WHERE company_id=$1 AND survey_id=$2 ORDER BY source_row,id', [job.company_id, job.survey_id]);
      verifyAnalysisResult(result, sources, survey.settings, sourceAnalysis.params);
      await db.query('DELETE FROM themes WHERE company_id=$1 AND analysis_id=$2', [job.company_id, id]);
      await db.query('DELETE FROM analysis_responses WHERE company_id=$1 AND analysis_id=$2', [job.company_id, id]);
      for (const batch of batches(result.responses, 250)) {
        await db.query(`INSERT INTO analysis_responses(company_id,analysis_id,response_id,sentiment,mixed,relevant)
          SELECT $1::uuid,$2::uuid,r.id,r.sentiment,r.mixed,r.relevant FROM jsonb_to_recordset($3::jsonb) AS r(id uuid,sentiment text,mixed boolean,relevant boolean)`, [job.company_id, id, JSON.stringify(batch)]);
      }
      for (const theme of result.themes) {
        await db.query('INSERT INTO themes(company_id,analysis_id,id,label,description,count,share,sentiment,quotes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)', [job.company_id, id, theme.id, theme.label, theme.description, theme.count, theme.share, theme.sentiment, JSON.stringify(theme.quotes)]);
        for (const batch of batches(theme.members, 250)) {
          await db.query(`INSERT INTO theme_responses(company_id,analysis_id,theme_id,response_id,sentiment,mixed,evidence)
            SELECT $1::uuid,$2::uuid,$3,r."responseId",r.sentiment,r.mixed,r.evidence FROM jsonb_to_recordset($4::jsonb) AS r("responseId" uuid,sentiment text,mixed boolean,evidence text)`, [job.company_id, id, theme.id, JSON.stringify(batch)]);
        }
        for (const segment of theme.segments) await db.query('INSERT INTO segment_stats(company_id,analysis_id,theme_id,generation,count,share,sample_size,low_sample,sentiment) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)', [job.company_id, id, theme.id, segment.generation, segment.count, segment.share, segment.sampleSize, segment.lowSample, segment.sentiment]);
      }
      // Keep the public result compact: memberships are normalized separately.
      const summary = { ...result, themes: result.themes.map(({ members, ...theme }) => theme), responses: undefined };
      await db.query("UPDATE analyses SET status='completed',stage='completed',progress=100,result=$3,finished_at=now(),last_error=NULL WHERE company_id=$1 AND id=$2 AND job_id=$4", [job.company_id, id, summary, job.id]);
      await db.query("UPDATE jobs SET status='completed',finished_at=now(),last_error=NULL WHERE company_id=$1 AND id=$2", [job.company_id, job.id]);
    }),
    fail: (message, retryable) => owned(async db => {
      const retry = retryable && job.attempts < 3;
      await db.query(`UPDATE jobs SET status=$3,last_error=$4,available_at=now()+($5 * interval '1 second'),finished_at=CASE WHEN $3='failed' THEN now() ELSE NULL END WHERE company_id=$1 AND id=$2`, [job.company_id, job.id, retry ? 'pending' : 'failed', message, 2 ** job.attempts * 5]);
      await db.query("UPDATE analyses SET status=$3,stage=$4,last_error=$5,finished_at=CASE WHEN $3='failed' THEN now() ELSE NULL END WHERE company_id=$1 AND id=$2 AND job_id=$6", [job.company_id, id, retry ? 'queued' : 'failed', retry ? 'retry_wait' : 'failed', message, job.id]);
    }),
  };
}
