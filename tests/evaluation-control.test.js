import {test} from 'node:test';import assert from 'node:assert/strict';import {alignmentIdentity,selectAmazonSubset,themeDrift} from '../scripts/lib/evaluation-control.js';
test('review identity ignores ordering but refuses changed labels and candidate membership',()=>{
  const labels=[{id:'a',label:'UI',description:'Interface',keep:true},{id:'b',label:'Price',description:'Cost',keep:true}],inputs=[{id:'r1',candidates:['a','b']},{id:'r2',candidates:['b']}];
  const original=alignmentIdentity(labels,inputs);assert.equal(original,alignmentIdentity([...labels].reverse(),[...inputs].reverse().map(r=>({...r,candidates:[...r.candidates].reverse()}))));
  assert.notEqual(original,alignmentIdentity(labels,[{id:'r1',candidates:['a']},inputs[1]]));assert.notEqual(original,alignmentIdentity([{...labels[0],label:'Other'},labels[1]],inputs));
});
test('Amazon subset is source rows 1–300 with unchanged labels and complete import retained',()=>{
  const truth=Array.from({length:1000},(_,i)=>({respondentId:`uci-amazon-${String(i+1).padStart(4,'0')}`,text:`Review ${i+1}`,label:i%2})),converted={truth,report:{sourceHash:'original'}},responses=truth.map(r=>({...r})),before=JSON.stringify(converted);
  const selected=selectAmazonSubset(converted,responses);assert.equal(selected.responses.length,300);assert.equal(selected.truth[299].respondentId,'uci-amazon-0300');assert.equal(selected.truth[0].label,0);assert.equal(selected.subset.fullImportedRows,1000);assert.notEqual(selected.sourceHash,'original');assert.equal(JSON.stringify(converted),before);assert.equal(responses.length,1000);
  assert.throws(()=>selectAmazonSubset(converted,responses.slice(0,300)),/complete 1000-row/);assert.throws(()=>selectAmazonSubset(converted,[...responses].reverse()),/order mismatch/);
});
test('theme drift distinguishes labels, counts and missing themes while ignoring order',()=>{
  const old=[{id:'a',label:'UI',count:10},{id:'b',label:'Support',count:5}];assert.deepEqual(themeDrift(old,[...old].reverse()),[]);
  assert.deepEqual(themeDrift(old,[{id:'a',label:'Interface',count:11}]),[{id:'a',baselineLabel:'UI',actualLabel:'Interface',baselineCount:10,actualCount:11},{id:'b',baselineLabel:'Support',actualLabel:null,baselineCount:5,actualCount:null}]);
});
