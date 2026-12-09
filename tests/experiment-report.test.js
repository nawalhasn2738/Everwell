import {test} from 'node:test';import assert from 'node:assert/strict';
import {discoveryExperimentReport} from '../scripts/lib/experiment-report.js';
const baseline={config:{model:'test-model',embeddingModel:'test-embed',dimensions:2,algorithm:'v1',promptVersion:'v3'},micro:{precision:1,recall:0.9},sentimentAccuracy:0.7},row={id:'C01',config:{algorithm:'v2',promptVersion:'v4'},classificationExecuted:false,qualityMetrics:null,status:'awaiting-new-alignment',promoted:false};
test('experiment ledger shows real baseline scores while leaving preview quality explicitly unmeasured',()=>{
  const text=discoveryExperimentReport({baseline,experiments:[row]});assert.match(text,/100.00%/);assert.match(text,/not measured/);assert.match(text,/0 experimental live runs measured/);assert.match(text,/micro-averaged/);assert.match(text,/v4/);
});
test('experiment ledger rejects mock scores, scores before execution and more than five trials',()=>{
  assert.throws(()=>discoveryExperimentReport({baseline,experiments:[{...row,qualityMetrics:{mode:'live-local-model-evaluation'}}]}),/Unexecuted/);
  assert.throws(()=>discoveryExperimentReport({baseline,experiments:[{...row,classificationExecuted:true,qualityMetrics:{mode:'deterministic-fixture'}}]}),/Fixture/);
  assert.throws(()=>discoveryExperimentReport({baseline,experiments:Array(6).fill(row)}),/five/);
});
test('experiment ledger enforces a reduced user trial limit',()=>{
  assert.throws(()=>discoveryExperimentReport({baseline,maxExperiments:3,experiments:Array(4).fill(row)}),/authorized/);
});
