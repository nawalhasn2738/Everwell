import { withTenant } from '../db.js';
import { createRecommendationJobRepository } from '../repositories/recommendations.js';
import { runRecommendations } from '../recommendations/engine.js';
import { publicMessage } from '../security/errors.js';

export async function processRecommendationJob(pool, job, { recommendationEngine = runRecommendations } = {}) {
  const client = await pool.connect();
  const reserved = { connect: async () => ({ query: client.query.bind(client), release() {} }) };
  const key = `everwell-recommendations:${job.id}`;
  let locked = false;
  try {
    locked = (await client.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS locked', [key])).rows[0].locked;
    if (!locked) {
      await withTenant(reserved, job.company_id, db => db.query("UPDATE jobs SET status='pending',attempts=greatest(attempts-1,0),available_at=now()+interval '10 seconds' WHERE company_id=$1 AND id=$2 AND lock_token=$3", [job.company_id, job.id, job.lock_token]));
      return;
    }
    const repository = createRecommendationJobRepository(reserved, job);
    try {
      if (job.attempts > 3) { await repository.fail('Recommendation retry limit reached', false); return; }
      const input = await repository.load();
      await repository.checkpoint('rules_and_gaps', 20);
      const result = await recommendationEngine(input);
      await repository.checkpoint('verification', 90);
      await repository.complete(result);
    } catch (error) {
      try { await repository.fail(publicMessage(error, 'Recommendation processing failed due to an internal error'), Boolean(error.retryable) || !error.status); }
      catch (leaseError) { if (leaseError.message !== 'Job lease lost') throw leaseError; }
    }
  } finally {
    try { if (locked) await client.query('SELECT pg_advisory_unlock(hashtextextended($1,0))', [key]); }
    finally { client.release(); }
  }
}
