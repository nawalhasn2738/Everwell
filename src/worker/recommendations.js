import { withTenant } from '../db.js';
import { createRecommendationJobRepository } from '../repositories/recommendations.js';
import { runRecommendations } from '../recommendations/engine.js';
import { publicMessage } from '../security/errors.js';
import { serializedSession, startJobLease, requeueInterruptedJob } from './lease.js';

export async function processRecommendationJob(pool, job, { recommendationEngine = runRecommendations, signal, heartbeatMs, onHeartbeat } = {}) {
  const client = await pool.connect();
  const reserved = serializedSession(client);
  const key = `everwell-recommendations:${job.id}`;
  let locked = false;
  let lease;
  try {
    locked = (await client.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS locked', [key])).rows[0].locked;
    if (!locked) {
      await withTenant(reserved, job.company_id, db => db.query("UPDATE jobs SET status='pending',attempts=greatest(attempts-1,0),available_at=now()+interval '10 seconds' WHERE company_id=$1 AND id=$2 AND lock_token=$3", [job.company_id, job.id, job.lock_token]));
      return;
    }
    const repository = createRecommendationJobRepository(reserved, job);
    lease = startJobLease(reserved, job, { signal, heartbeatMs, onHeartbeat });
    try {
      if (job.attempts > 3) { await repository.fail('Recommendation retry limit reached', false); return; }
      const input = await repository.load();
      await repository.checkpoint('rules_and_gaps', 20);
      lease.signal.throwIfAborted();
      const result = await recommendationEngine(input, { signal: lease.signal });
      lease.signal.throwIfAborted();
      await repository.checkpoint('verification', 90);
      await repository.complete(result);
    } catch (error) {
      if (signal?.aborted && !lease.lost) { await requeueInterruptedJob(reserved, job); return; }
      if (lease.lost) return;
      try { await repository.fail(publicMessage(error, 'Recommendation processing failed due to an internal error'), Boolean(error.retryable) || !error.status); }
      catch (leaseError) { if (leaseError.message !== 'Job lease lost') throw leaseError; }
    }
  } finally {
    await lease?.stop();
    try { if (locked) await client.query('SELECT pg_advisory_unlock(hashtextextended($1,0))', [key]); }
    finally { client.release(); }
  }
}
