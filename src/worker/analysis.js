import { createAnalysisJobRepository } from '../repositories/analyses.js';
import { createAnalysisProvider } from '../analysis/provider.js';
import { runAnalysis } from '../analysis/engine.js';
import { withTenant } from '../db.js';
import { publicMessage } from '../security/errors.js';
import { captureProvenance } from '../analysis/provenance.js';
import { serializedSession, startJobLease, requeueInterruptedJob } from './lease.js';

export async function processAnalysisJob(pool, job, { providerFactory = createAnalysisProvider, signal, heartbeatMs, onHeartbeat } = {}) {
  const client = await pool.connect();
  let locked = false;
  const key = `everwell-analysis:${job.id}`;
  // Route all short transactions through this reserved connection. Its session
  // advisory lock stays held across API calls, without a long SQL transaction.
  const reserved = serializedSession(client);
  let lease;
  try {
    locked = (await client.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS locked', [key])).rows[0].locked;
    if (!locked) {
      await withTenant(reserved, job.company_id, db => db.query("UPDATE jobs SET status='pending',attempts=greatest(attempts-1,0),available_at=now()+interval '10 seconds' WHERE company_id=$1 AND id=$2 AND lock_token=$3", [job.company_id, job.id, job.lock_token]));
      return;
    }
    const repository = createAnalysisJobRepository(reserved, job);
    lease = startJobLease(reserved, job, { signal, heartbeatMs, onHeartbeat });
    try {
      if (job.attempts > 3) { await repository.fail('Analysis retry limit reached', false); return; }
      const { analysis, survey, responses } = await repository.load();
      lease.signal.throwIfAborted();
      const provider = providerFactory(analysis.params, { signal: lease.signal });
      const provenance = analysis.params.provenanceVersion
        ? provider.provenance ? await provider.provenance() : analysis.params.provider !== 'ollama' ? await captureProvenance(analysis.params) : { version: 'analysis-provenance-v1', provider: 'ollama', model: analysis.model, embeddingModel: analysis.embedding_model, identityStatus: 'not-exposed-by-provider', evaluation: { status: 'not-certified' } } : null;
      const result = await runAnalysis({ survey, responses, questionnaire: analysis.questionnaire, config: analysis.params, provider, cache: repository.cache, checkpoint: repository.checkpoint });
      if (provenance) result.provenance = provenance;
      lease.signal.throwIfAborted();
      await repository.complete(result);
    } catch (error) {
      // Do not persist arbitrary SDK/provider errors, source cells, credentials,
      // prompts or stack traces. Known errors have sanitized local messages.
      if (signal?.aborted && !lease.lost) { await requeueInterruptedJob(reserved, job); return; }
      if (lease.lost) return;
      const message = publicMessage(error, 'Analysis failed due to an internal error');
      try { await repository.fail(message, Boolean(error.retryable) || !error.status); }
      catch (leaseError) { if (leaseError.message !== 'Job lease lost') throw leaseError; }
    }
  } finally {
    await lease?.stop();
    try { if (locked) await client.query('SELECT pg_advisory_unlock(hashtextextended($1,0))', [key]); }
    finally { client.release(); }
  }
}
