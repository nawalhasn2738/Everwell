export const continuationSequence = ['D-initial-classification', 'live-injection', 'E-amazon', 'A-repro-1', 'A-repro-2', 'regenerate-results'];
export const jobEstimate = id => ({
  'D-initial-classification': '5–10 hours remaining at the observed guarded retry rate; already running, not restarted.',
  'live-injection': '15–90 minutes for the 12 control/adversarial pairs; retries may extend this.',
  'E-amazon': '2–5 hours for the documented first-300-row subset; retries may extend this.',
  'A-repro-1': '2–5 hours for 300 rows, fresh job cache; also measured end-to-end timing.',
  'A-repro-2': '2–5 hours for 300 rows, separate fresh job cache; also measured end-to-end timing.',
  'regenerate-results': 'Under 1 minute; report generation only, no model requests.'
}[id] || 'Resume of the existing D job; up to 5–10 hours, using only its validated checkpoints.');
export function trimContinuationPlan(plan) {
  const removed = plan.jobs.filter(j => !continuationSequence.includes(j.id));
  plan.removedJobs = [...(plan.removedJobs || []), ...removed.map(j => ({...j, status: 'skipped-by-user', reason: 'User reduced scope: A-only N=2, reuse 300-row timings, no B repeats or 1000-row inference.'}))];
  plan.jobs = continuationSequence.map(id => ({...(plan.jobs.find(j => j.id === id) || {id, status: 'queued'}), estimate: jobEstimate(id)}));
  plan.protocol = 'everwell-continuation-v2-trimmed';
  plan.reproducibility = {approach: 'A', runs: 2, freshIndependentCaches: true};
  plan.publicSubset = {rule: 'First 300 data rows in original TSV source order, one-based rows 1–300; no shuffle, balancing or label-based selection.', fullImportedRows: 1000, evaluatedRows: 300};
  plan.estimates = 'D remaining 5–10h; injection 15–90m; Amazon first 300 rows 2–5h; A fresh runs 2–5h each. Estimates, not deadlines; guarded retries may extend them.';
  return plan;
}
export function terminalJobStatus(status, exitCode) {
  if (status === 'awaiting-new-alignment') return status;
  return exitCode === 0 && (!status || status === 'completed') ? 'completed' : 'blocked';
}
