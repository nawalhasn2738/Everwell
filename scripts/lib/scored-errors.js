import {quoteExists} from '../../src/verification/quotes.js';
export function sentimentByCategory(result,truth){
  const byId=new Map(result.responses.map(r=>[r.id,r]));
  if(byId.size!==result.responses.length||byId.size!==truth.responses.length||truth.responses.some(r=>!byId.has(r.respondentId)))throw Error('Sentiment category coverage mismatch');
  return Object.fromEntries([...new Set(truth.responses.flatMap(r=>r.themes))].map(category=>{
    const rows=truth.responses.filter(r=>r.themes.includes(category));
    const wrongIds=rows.filter(r=>byId.get(r.respondentId).sentiment!==r.sentiment).map(r=>r.respondentId);
    return [category,{support:rows.length,correct:rows.length-wrongIds.length,accuracy:(rows.length-wrongIds.length)/rows.length,wrongIds}];
  }));
}
export function explainScoredErrors({metrics,result,clusters,sources,mappings}){
  const sourceById=new Map(sources.map(r=>[r.id,r]));
  const losses=clusters.flatMap(cluster=>{
    const category=mappings[cluster.id];if(!category)return[];
    const members=new Set(result.themes.find(t=>t.id===cluster.id)?.members.map(m=>m.responseId)||[]);
    const candidateIds=[...new Set(cluster.units.map(u=>u.responseId))];
    return [{themeId:cluster.id,category,candidateCount:candidateIds.length,assignedCount:members.size,lost:candidateIds.filter(id=>!members.has(id)).map(id=>{
      const source=sourceById.get(id),prediction=result.responses.find(r=>r.id===id),unit=cluster.units.find(u=>u.responseId===id);
      if(!source||!prediction||!quoteExists(unit.text,source))throw Error('Error analysis source linkage mismatch');
      return {respondentId:id,originalText:source.raw_values?.text??source.text,candidateQuote:unit.text,assignedThemeIds:prediction.themes.map(t=>t.id),
        supportClausePresentInOtherThemeEvidence:prediction.themes.some(t=>t.evidence.includes(unit.text)),prediction};
    })}];
  });
  const supportCandidates=new Set(losses.filter(t=>t.category==='support_delay').flatMap(t=>clusters.find(c=>c.id===t.themeId).units.map(u=>u.responseId)));
  const pairs={};
  const sentimentErrors=metrics.sentimentErrors.map(error=>{
    const source=sourceById.get(error.respondentId),prediction=result.responses.find(r=>r.id===error.respondentId);
    if(!source||!prediction)throw Error('Sentiment error source linkage mismatch');
    const key=`${error.expected} -> ${error.predicted}`;(pairs[key]??=[]).push(error.respondentId);
    return {...error,originalText:source.raw_values?.text??source.text,assignedCategories:[...new Set(prediction.themes.map(t=>mappings[t.id]).filter(Boolean))],hasSupportCandidate:supportCandidates.has(error.respondentId)};
  });
  return {mode:'POST-SCORE-ERROR-ANALYSIS-NOT-NEW-BENCHMARK',config:metrics.config,sourceHash:metrics.sourceHash,analysisHash:metrics.analysisHash,
    below80Categories:metrics.categories.filter(c=>c.precision<0.8||c.recall<0.8).map(c=>c.category),candidateAssignmentLosses:losses,
    sentimentPairs:pairs,sentimentErrors,sentimentErrorCount:sentimentErrors.length,sentimentErrorsWithSupportCandidate:sentimentErrors.filter(e=>e.hasSupportCandidate).length,
    allSentimentErrorsHavePersonalisationAssignment:sentimentErrors.length>0&&sentimentErrors.every(e=>e.assignedCategories.includes('personalisation')),
    interpretation:'Candidate loss establishes omitted classification membership, not a discovery miss. A secondary clause appearing in another theme evidence shows the text was available. Internal model causation cannot be proven from output. Sentiment annotation conventions may disagree with neutral request language; truth labels remain unchanged.'};
}
