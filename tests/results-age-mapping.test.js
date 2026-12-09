import {test} from 'node:test';import assert from 'node:assert/strict';import ejs from 'ejs';
import {analysisStatistics} from '../src/analysis/statistics.js';import {ingestionConfig} from '../src/ingestion/config.js';
async function page(mapping,generation){
  const responses=['a','b'].map(id=>({id,generation,text:'The UI feels cluttered and checkout has too many steps.'}));
  const classifications=responses.map(r=>({id:r.id,relevant:true,sentiment:'negative',mixed:false,themes:[{id:'ui',sentiment:'negative',mixed:false,evidence:r.text}]}));
  const result=analysisStatistics(responses,[{id:'ui',label:'UI clutter',description:'Interface feedback.'}],classifications,ingestionConfig({}),{skippedResponses:0,truncatedResponses:0});
  const before=JSON.stringify(result),analysis={id:'test',status:'completed',result,created_at:new Date('2026-12-09T00:00:00Z'),questionnaire_version:null};
  const html=await ejs.renderFile('src/views/results.ejs',{analysis,bundle:{analysis,result,survey:{filename:'test.csv',mapping},recommendation:null,recommendationRuns:[]},user:{role:'viewer',email:'test@example.invalid'},csrfToken:'test',currentPath:'/analyses/test/results'});
  assert.equal(JSON.stringify(result),before,'Rendering must not alter stored statistics');return html;
}
test('Results without an age mapping disables all segment tables without inventing demographics',async()=>{
  const html=await page({text:'text'},'Unknown');assert.match(html,/data-segments-unavailable/);assert.doesNotMatch(html,/<th>Generation<\/th>/);assert.doesNotMatch(html,/segment=Unknown|segment=Gen/);
});
for(const column of ['age','birth_year'])test(`Results with ${column} mapping retains real generation tables`,async()=>{
  const html=await page({text:'text',[column]:column},'Gen Z');assert.match(html,/<th>Generation<\/th>/);assert.match(html,/Gen Z/);assert.doesNotMatch(html,/data-segments-unavailable/);
});
test('Results uses saved mapping rather than inferring mapping availability from result segments',async()=>{
  assert.match(await page({text:'text'},'Gen Z'),/data-segments-unavailable/);
});
