import { withTenant } from '../db.js';

// A reserved session owns the advisory lock. Serialize whole transactions, not
// individual queries, so heartbeat BEGIN/COMMIT never interleave repository work.
export function serializedSession(client) {
  let tail = Promise.resolve();
  return { async connect() {
    const previous = tail; let unlock;
    tail = new Promise(resolve => { unlock = resolve; });
    await previous;
    let released = false;
    return { query: client.query.bind(client), release() { if (!released) { released = true; unlock(); } } };
  } };
}

export function renewJobLease(pool, job) {
  return withTenant(pool, job.company_id, async db => {
    const result = await db.query(`UPDATE jobs SET locked_at=now() WHERE company_id=$1 AND id=$2 AND lock_token=$3
      AND status='running' AND locked_at>now()-interval '5 minutes'`, [job.company_id,job.id,job.lock_token]);
    if (result.rowCount !== 1) throw Error('Job lease lost');
  });
}

export function startJobLease(pool, job, { signal, heartbeatMs = 30000, onHeartbeat = () => {} } = {}) {
  const controller = new AbortController();
  const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  let pending = Promise.resolve(), stopped = false;
  const timer = setInterval(() => {
    if (stopped || combined.aborted) return;
    pending = pending.then(async () => { await renewJobLease(pool, job); onHeartbeat(); }).catch(() => controller.abort(Error('Job lease lost')));
  }, heartbeatMs);
  timer.unref();
  return { signal: combined, get lost() { return controller.signal.aborted; },
    async stop() { stopped = true; clearInterval(timer); await pending; } };
}

// Shutdown is a cooperative cancellation, not a failed inference attempt. The
// fencing predicate prevents a late worker from requeueing a newer owner's job.
export function requeueInterruptedJob(pool, job) {
  return withTenant(pool, job.company_id, async db => {
    const result = await db.query(`UPDATE jobs SET status='pending',attempts=greatest(attempts-1,0),available_at=now(),
      locked_at=NULL,lock_token=NULL,last_error=NULL WHERE company_id=$1 AND id=$2 AND lock_token=$3
      AND status='running' AND locked_at>now()-interval '5 minutes' RETURNING id`, [job.company_id,job.id,job.lock_token]);
    if (!result.rowCount) return false;
    if (job.type === 'survey_analysis') await db.query("UPDATE analyses SET status='queued',stage='queued',progress=0,last_error=NULL,finished_at=NULL WHERE company_id=$1 AND job_id=$2", [job.company_id,job.id]);
    if (job.type === 'recommendation_analysis') await db.query("UPDATE recommendation_runs SET status='queued',stage='queued',progress=0,last_error=NULL,finished_at=NULL WHERE company_id=$1 AND job_id=$2", [job.company_id,job.id]);
    return true;
  });
}
