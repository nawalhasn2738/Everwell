import {test} from 'node:test';
import assert from 'node:assert/strict';
import {followupReport} from '../scripts/lib/followup-report.js';
const log={experiments:[{id:'C02',status:'authorized-pending',classificationExecuted:false}]};
test('followup report keeps unmeasured trials/public data distinct from baseline and in-sample improvements',()=>{
  const text=followupReport({log});assert.match(text,/72.67% overall sentiment/);assert.match(text,/not measured/);assert.match(text,/no independent holdout/);assert.match(text,/waiting for dataset/);assert.match(text,/amazon_cells_labelled.txt only/);assert.match(text,/N=2 fresh independent runs/);assert.match(text,/Temperature 0 with a fixed seed makes close agreement expected/);assert.match(text,/first 300 data rows/);
});
test('Step D contains exactly the requested approaches, not baseline versus C trials',()=>{
  const text=followupReport({log,discovery:{status:'awaiting-new-alignment',elapsedSeconds:12,requestCounts:{total:3}}});
  assert.match(text,/Embeddings \+ clustering/);assert.match(text,/Themes per 25 responses/);assert.doesNotMatch(text,/\| C02 \|/);assert.match(text,/awaiting-new-alignment/);assert.match(text,/extraction\/merge timing only/);
});
test('D review displays evidence support without inventing assigned sizes or approved mappings',()=>{
  const discovery={status:'awaiting-new-alignment',alignmentFile:'evaluation/test-alignment.template.json'},review={reviewed:false,mappings:{d1:null},clusters:[{id:'d1',label:'UI clutter',evidenceRespondents:4}]};
  const text=followupReport({log,discovery,discoveryReview:review});assert.match(text,/4 \| unavailable \| unset/);assert.match(text,/not assigned cluster sizes/);
  assert.throws(()=>followupReport({log,discovery,discoveryReview:{...review,reviewed:true}}),/keep mappings unset/);
});
test('stopped comparison retains extraction finding without a score or planned fresh reproducibility',()=>{
  const text=followupReport({log,stopped:true,confirmedReview:{reviewed:true}});assert.match(text,/extraction stage completed; classification not completed; not scored/);assert.match(text,/missed the three-respondent trust theme/);assert.match(text,/cached\/backend replay only/);assert.doesNotMatch(text,/N=2 fresh independent runs/);
});
