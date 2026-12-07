import { withTenant } from '../db.js';
import { processAnalysisJob } from './analysis.js';
import { processRecommendationJob } from './recommendations.js';

export async function processNextJob(pool, options = {}) {
  const { rows: [job] } = await pool.query('SELECT * FROM claim_job()');
  if (!job) return false;
  if (job.type === 'recommendation_analysis') {
    await processRecommendationJob(pool, job, options);
    return true;
  }
  if (job.type === 'survey_analysis') {
    await processAnalysisJob(pool, job, options);
    return true;
  }
  await withTenant(pool, job.company_id, async db => {
    // Lock fencing prevents a worker whose lease expired from completing newer work.
    const { rows: [current] } = await db.query('SELECT * FROM jobs WHERE company_id=$1 AND id=$2 AND lock_token=$3 FOR UPDATE', [job.company_id, job.id, job.lock_token]);
    if (!current || current.status !== 'running') return;
    if (job.attempts > 3 || job.type !== 'foundation_check') {
      await db.query("UPDATE jobs SET status='failed',finished_at=now(),last_error='Unsupported job or retry limit reached' WHERE company_id=$1 AND id=$2 AND lock_token=$3", [job.company_id, job.id, job.lock_token]);
      return;
    }
    // Deliberately minimal queue smoke task; no AI/ingestion pipeline is implied.
    await db.query("INSERT INTO audit_events(company_id,actor_id,action,entity_id) VALUES($1,$2,'foundation_check.completed',$3)", [job.company_id, job.requested_by, job.id]);
    await db.query("UPDATE jobs SET status='completed',finished_at=now(),last_error=NULL WHERE company_id=$1 AND id=$2 AND lock_token=$3", [job.company_id, job.id, job.lock_token]);
  });
  return true;
}
