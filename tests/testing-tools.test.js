import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {protectedWrites,abusePlan} from '../scripts/lib/live-abuse-plan.js';
import {resultsSummary} from '../scripts/lib/results-summary.js';
test('live abuse inventory covers every protected write route including questionnaire PUT',async()=>{
  const files={'application':'','surveys':'/surveys','analyses':'/analyses','questionnaire':'/questionnaire'};
  const found=[];
  for(const [file,prefix]of Object.entries(files)){
    const text=await readFile(`src/routes/${file}.js`,'utf8');
    for(const m of text.matchAll(/router\.(post|put|patch|delete)\('([^']+)'/g))found.push([m[1].toUpperCase(),(prefix+m[2]).replace(/\/$/,'').replace('/:id',prefix==='/surveys'?'/{survey}':'/{analysis}')]);
  }
  const rec=await readFile('src/routes/recommendations.js','utf8');
  for(const m of rec.matchAll(/router\.post\('([^']+)'/g))found.push(['POST',(m[1].endsWith('/recommendations')?'/analyses':'/recommendations')+m[1].replace('/:id',m[1].endsWith('/recommendations')?'/{analysis}':'/{recommendation}')]);
  assert.deepEqual(found.map(r=>r.join(' ')).sort(),protectedWrites.map(r=>r.join(' ')).sort());
});
test('both seeded companies have viewer, cross-tenant, CSRF, upload, logout and real session expiry probes',()=>{
  const rows=abusePlan();assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  for(const company of ['everwell-demo','second-demo']){
    assert.equal(rows.filter(r=>r.company===company&&r.kind==='viewer-write').length,protectedWrites.length);
    assert.equal(rows.filter(r=>r.company===company&&r.kind==='csrf').length,2*protectedWrites.length);
    for(const kind of ['tenant-read','tenant-write','response-filter','upload-large','upload-malformed','logout'])assert.ok(rows.some(r=>r.company===company&&r.kind===kind));
  }
  assert.equal(rows.filter(r=>r.kind==='expiry').length,2);
});
test('short results preserve caveats and sign-off while directing uncapped evidence to appendix',()=>{
  const text=resultsSummary({metrics:null,status:{},injection:null});assert.ok(text.split('\n').length<180);assert.match(text,/RESULTS_APPENDIX.md/);assert.match(text,/FR-01/);assert.match(text,/FR-11/);assert.match(text,/DoD-7/);assert.match(text,/prompt-injection resistance \| partly met/);assert.match(text,/classification not completed; not scored/);assert.match(text,/82 of 97 wrong/);assert.doesNotMatch(text,/```json/);
});
