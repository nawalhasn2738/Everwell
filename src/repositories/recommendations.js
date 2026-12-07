import { randomUUID } from 'node:crypto';
import { withTenant } from '../db.js';
import { hash, analysisError } from '../analysis/util.js';
import { ENGINE_VERSION, validatePlaybook } from '../recommendations/playbook.js';
import { verifyPublication } from '../recommendations/engine.js';
import { sourceHash } from '../verification/source.js';
import { recommendationInput, verifyStoredRecommendations } from '../verification/load-recommendations.js';
import { storedFailure } from '../security/errors.js';

export { sourceHash };
export function createRecommendationRepository(pool) {
  return {
    find: (companyId, id) => withTenant(pool, companyId, async db => {
      const row = (await db.query('SELECT * FROM recommendation_runs WHERE company_id=$1 AND id=$2', [companyId, id])).rows[0];
      if (row?.status === 'completed') {
        try { await verifyStoredRecommendations(db, companyId, row); }
        catch { throw analysisError('Stored recommendation verification failed', { status: 409 }); }
      }
      if (row) row.last_error = storedFailure(row.last_error);
      return row;
    }),
    enqueue: (user, analysisId, playbook) => withTenant(pool, user.company_id, async db => {
      validatePlaybook(playbook);
      const { rows: [analysis] } = await db.query('SELECT * FROM analyses WHERE company_id=$1 AND id=$2 FOR UPDATE', [user.company_id, analysisId]);
      if (!analysis) throw analysisError('Not found', { status: 404 });
      if (analysis.status !== 'completed' || !analysis.result) throw analysisError('Recommendations require a completed analysis', { status: 409 });
      const digest = sourceHash(analysis), runKey = hash({ digest, playbook, engineVersion: ENGINE_VERSION });
      const { rows: [existing] } = await db.query('SELECT id FROM recommendation_runs WHERE company_id=$1 AND run_key=$2', [user.company_id, runKey]);
      if (existing) return existing.id;
      const id = randomUUID(), jobId = randomUUID();
      await db.query("INSERT INTO jobs(id,company_id,requested_by,type,analysis_id,payload) VALUES($1,$2,$3,'recommendation_analysis',$4,$5)", [jobId, user.company_id, user.id, analysisId, { recommendationRunId: id }]);
      await db.query(`INSERT INTO recommendation_runs(id,company_id,analysis_id,job_id,run_key,engine_version,playbook,source_hash,questionnaire_version,source_metadata)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [id, user.company_id, analysisId, jobId, runKey, ENGINE_VERSION, playbook, digest, analysis.questionnaire_version,
        { model: analysis.model, promptVersion: analysis.prompt_version, params: analysis.params, questionnaire: analysis.questionnaire }]);
      return id;
    }),
    retry: (companyId, id) => withTenant(pool, companyId, async db => {
      const { rows: [run] } = await db.query('SELECT * FROM recommendation_runs WHERE company_id=$1 AND id=$2 FOR UPDATE', [companyId, id]);
      if (!run) throw analysisError('Not found', { status: 404 });
      if (run.status !== 'failed') throw analysisError('Only failed recommendation runs can be retried', { status: 409 });
      await db.query("UPDATE jobs SET status='pending',attempts=0,available_at=now(),lock_token=NULL,locked_at=NULL,finished_at=NULL,last_error=NULL WHERE company_id=$1 AND id=$2", [companyId, run.job_id]);
      await db.query("UPDATE recommendation_runs SET status='queued',stage='queued',progress=0,last_error=NULL,finished_at=NULL WHERE company_id=$1 AND id=$2", [companyId, id]);
    }),
  };
}

export function createRecommendationJobRepository(pool, job) {
  const runId = job.payload.recommendationRunId;
  const owned = fn => withTenant(pool, job.company_id, async db => {
    const current = await db.query("SELECT id FROM jobs WHERE company_id=$1 AND id=$2 AND lock_token=$3 AND status='running' AND locked_at>now()-interval '5 minutes' FOR UPDATE", [job.company_id, job.id, job.lock_token]);
    if (!current.rowCount) throw analysisError('Job lease lost');
    await db.query('UPDATE jobs SET locked_at=now() WHERE company_id=$1 AND id=$2', [job.company_id, job.id]);
    return fn(db);
  });
  const load = async db => {
    const { rows: [run] } = await db.query('SELECT * FROM recommendation_runs WHERE company_id=$1 AND id=$2 AND job_id=$3 AND analysis_id=$4', [job.company_id, runId, job.id, job.analysis_id]);
    if (!run) throw analysisError('Recommendation/job linkage is invalid');
    return recommendationInput(db, job.company_id, run);
  };
  return {
    load: () => owned(load),
    checkpoint: (stage, progress) => owned(db => db.query("UPDATE recommendation_runs SET status='running',stage=$3,progress=$4,last_error=NULL WHERE company_id=$1 AND id=$2 AND job_id=$5", [job.company_id, runId, stage, progress, job.id])),
    complete: result => owned(async db => {
      const input = await load(db);
      verifyPublication(result, input);
      await db.query('DELETE FROM recommendations WHERE company_id=$1 AND run_id=$2', [job.company_id, runId]);
      await db.query('DELETE FROM gaps WHERE company_id=$1 AND run_id=$2', [job.company_id, runId]);
      await db.query('DELETE FROM rule_evaluations WHERE company_id=$1 AND run_id=$2', [job.company_id, runId]);
      for (const evaluation of result.evaluations) await db.query('INSERT INTO rule_evaluations(company_id,run_id,id,rule_id,triggered,detail) VALUES($1,$2,$3,$4,$5,$6)', [job.company_id, runId, evaluation.id, evaluation.ruleId, evaluation.triggered, evaluation]);
      for (const gap of result.gaps) await db.query('INSERT INTO gaps(company_id,run_id,id,analysis_id,rule_id,trigger_id,certainty,kind,detail) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)', [job.company_id, runId, gap.id, input.analysis.id, gap.ruleId, gap.triggerId, gap.certainty, gap.kind, gap]);
      for (const recommendation of result.recommendations) {
        await db.query('INSERT INTO recommendations(company_id,run_id,id,analysis_id,status,priority_score,detail) VALUES($1,$2,$3,$4,$5,$6,$7)', [job.company_id, runId, recommendation.id, input.analysis.id, recommendation.status, recommendation.priorityScore, recommendation]);
        for (const triggerId of recommendation.triggerIds) await db.query('INSERT INTO recommendation_triggers(company_id,run_id,recommendation_id,trigger_id) VALUES($1,$2,$3,$4)', [job.company_id, runId, recommendation.id, triggerId]);
        for (const gapId of recommendation.gapIds) await db.query('INSERT INTO recommendation_gaps(company_id,run_id,recommendation_id,gap_id) VALUES($1,$2,$3,$4)', [job.company_id, runId, recommendation.id, gapId]);
        for (const evidence of recommendation.evidence) await db.query('INSERT INTO recommendation_evidence(company_id,run_id,recommendation_id,analysis_id,theme_id,response_id,quote) VALUES($1,$2,$3,$4,$5,$6,$7)', [job.company_id, runId, recommendation.id, input.analysis.id, evidence.themeId, evidence.responseId, evidence.quote]);
      }
      await db.query("UPDATE recommendation_runs SET status='completed',progress=100,stage='completed',result=$3,last_error=NULL,finished_at=now() WHERE company_id=$1 AND id=$2 AND job_id=$4", [job.company_id, runId, result, job.id]);
      await db.query("UPDATE jobs SET status='completed',finished_at=now(),last_error=NULL WHERE company_id=$1 AND id=$2", [job.company_id, job.id]);
    }),
    fail: (message, retryable) => owned(async db => {
      const retry = retryable && job.attempts < 3;
      await db.query("UPDATE jobs SET status=$3,last_error=$4,available_at=now()+($5 * interval '1 second'),finished_at=CASE WHEN $3='failed' THEN now() ELSE NULL END WHERE company_id=$1 AND id=$2", [job.company_id, job.id, retry ? 'pending' : 'failed', message, 2 ** job.attempts * 5]);
      await db.query("UPDATE recommendation_runs SET status=$3,stage=$4,last_error=$5,finished_at=CASE WHEN $3='failed' THEN now() ELSE NULL END WHERE company_id=$1 AND id=$2 AND job_id=$6", [job.company_id, runId, retry ? 'queued' : 'failed', retry ? 'retry_wait' : 'failed', message, job.id]);
    }),
  };
}
