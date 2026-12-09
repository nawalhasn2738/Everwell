import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trimContinuationPlan,continuationSequence,terminalJobStatus} from '../scripts/lib/continuation-policy.js';
test('trim keeps the running D identity and only the authorized ordered jobs with estimates',()=>{
  const config={threshold:0.78},plan={config,jobs:[{id:'D-initial-classification',status:'running',pid:42},{id:'E-amazon',status:'queued'},{id:'B-repro-1-discovery',status:'queued'},{id:'A-repro-3',status:'queued'},{id:'timing-1000',status:'queued'}]};
  trimContinuationPlan(plan);assert.deepEqual(plan.jobs.map(j=>j.id),continuationSequence);assert.equal(plan.jobs[0].pid,42);assert.equal(plan.jobs[0].status,'running');assert.equal(plan.config,config);assert.ok(plan.jobs.every(j=>j.estimate));assert.equal(plan.reproducibility.runs,2);assert.equal(plan.publicSubset.evaluatedRows,300);assert.equal(plan.removedJobs.length,3);assert.ok(plan.removedJobs.every(j=>j.status==='skipped-by-user'));
  trimContinuationPlan(plan);assert.equal(plan.removedJobs.length,3);
});
test('terminal failures are blocked, alignment requires a stop, only actual completion succeeds',()=>{
  assert.equal(terminalJobStatus('failed',1),'blocked');assert.equal(terminalJobStatus('waiting for dataset',0),'blocked');assert.equal(terminalJobStatus('awaiting-new-alignment',1),'awaiting-new-alignment');assert.equal(terminalJobStatus('completed',0),'completed');assert.equal(terminalJobStatus(undefined,1),'blocked');
});
