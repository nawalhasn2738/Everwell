import {test} from 'node:test';
import assert from 'node:assert/strict';
import {missingCandidateInputs,applySecondPass,applySentimentPass,sentimentByCategory,helps,sentimentOnlyBatch,candidateLabels} from '../scripts/lib/targeted-experiments.js';
const text='The layout is cluttered. Support takes days to respond.';
const input={id:'a',text,candidates:['ui','support'],source:{id:'a',text}};
const row={id:'a',relevant:true,sentiment:'negative',mixed:false,themes:[{id:'ui',sentiment:'negative',mixed:false,evidence:'The layout is cluttered.'}]};
const added={id:'a',relevant:true,sentiment:'positive',mixed:true,themes:[{id:'support',sentiment:'negative',mixed:false,evidence:'Support takes days to respond.'}]};
test('C02 selects omitted candidates, preserves primary sentiment/evidence and adds only verified memberships',()=>{
  const inputs=missingCandidateInputs([row],[input]);assert.deepEqual(inputs[0].candidates,['support']);
  const before=JSON.stringify(row),out=applySecondPass([row],[added],inputs);
  assert.equal(out[0].themes.length,2);assert.equal(out[0].sentiment,'negative');assert.equal(out[0].mixed,false);assert.deepEqual(out[0].themes[0],row.themes[0]);assert.equal(JSON.stringify(row),before);
});
test('C02 rejects fabricated or cross-respondent quotes and existing/noncandidate assignments',()=>{
  const inputs=missingCandidateInputs([row],[input]);
  for(const theme of [{...added.themes[0],evidence:'Invented quote.'},{...added.themes[0],id:'ui'},{...added.themes[0],id:'invented'}])assert.throws(()=>applySecondPass([row],[{...added,themes:[theme]}],inputs));
});
test('C02 empty second pass adds nothing, and incomplete respondent coverage fails',()=>{
  assert.deepEqual(applySecondPass([row],[{...added,themes:[]}],missingCandidateInputs([row],[input])),[row]);
  assert.throws(()=>applySecondPass([row],[],[input]),/coverage/);
});
test('C02 exposes only missing candidate descriptors, never unrelated existing theme IDs',()=>{
  const inputs=missingCandidateInputs([row],[input]);assert.deepEqual(candidateLabels([{id:'ui'},{id:'support'},{id:'other'}],inputs),[{id:'support'}]);
});
test('C03 preserves memberships, relevance and original evidence while changing only sentiment fields',()=>{
  const next={...added,themes:[{...row.themes[0],sentiment:'positive',evidence:text}]};
  const out=applySentimentPass([row],[next],[input])[0];
  assert.equal(out.sentiment,'positive');assert.equal(out.relevant,row.relevant);assert.deepEqual(out.themes.map(t=>t.id),['ui']);assert.equal(out.themes[0].evidence,row.themes[0].evidence);assert.equal(out.themes[0].sentiment,'positive');
});
test('C03 refuses malformed predictions instead of treating unchecked sentiment as live evidence',()=>{
  assert.throws(()=>applySentimentPass([row],[{...added,sentiment:'unknown'}],[input]));
});
test('category sentiment counts use truth membership, including overlapping categories',()=>{
  const truth={responses:[{respondentId:'a',sentiment:'negative',themes:['ui','support']},{respondentId:'b',sentiment:'positive',themes:['ui']}]};
  const result={responses:[row,{id:'b',sentiment:'neutral'}]},before=JSON.stringify(truth),s=sentimentByCategory(result,truth);
  assert.equal(s.ui.accuracy,0.5);assert.equal(s.support.accuracy,1);assert.deepEqual(s.ui.wrongIds,['b']);assert.equal(JSON.stringify(truth),before);
});
test('experiment retention requires strict improvement and refuses other-category regressions',()=>{
  const base={categories:[{category:'a',precision:1,recall:0.8}],micro:{recall:0.8},sentimentAccuracy:0.7,sentimentByCategory:{a:{accuracy:1},b:{accuracy:0.4}}};
  assert.equal(helps(base,base,'C02'),false);assert.equal(helps(base,base,'C03'),false);
  const good={...base,micro:{recall:1},categories:[{category:'a',precision:1,recall:1}]};assert.equal(helps(good,base,'C02'),true);
  assert.equal(helps({...good,sentimentByCategory:{a:{accuracy:0.9},b:{accuracy:0.9}}},base,'C02'),false);
});
test('C03 sentiment-only transport reuses verified memberships and refuses missing IDs before caching',async()=>{
  let writes=0;const cache={getLlm:async()=>null,putLlm:async()=>writes++};
  const good={json:async()=>({responses:[{id:'a',sentiment:'neutral',mixed:false}]})};
  const result=await sentimentOnlyBatch({provider:good,config:{promptVersion:'test'},cache,inputs:[input],rows:[row]});
  assert.deepEqual(result[0].themes,row.themes);assert.equal(result[0].sentiment,'neutral');assert.equal(writes,1);
  await assert.rejects(sentimentOnlyBatch({provider:{json:async()=>({responses:[]})},config:{},cache,inputs:[input],rows:[row]}),/coverage/);assert.equal(writes,1);
});
