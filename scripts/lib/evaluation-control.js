import {hash} from '../../src/analysis/util.js';
export function alignmentIdentity(labels,inputs){
  return hash({labels:labels.map(t=>({id:t.id,label:t.label,description:t.description,keep:t.keep})).sort((a,b)=>a.id.localeCompare(b.id)),inputs:inputs.map(r=>({id:r.id,candidates:[...r.candidates].sort()})).sort((a,b)=>a.id.localeCompare(b.id))});
}
export function selectAmazonSubset(converted, responses) {
  if (converted.truth.length !== 1000 || responses.length !== 1000) throw Error('Keep the complete 1000-row Amazon import before selecting a documented subset');
  const selected = responses.slice(0, 300), truth = converted.truth.slice(0, 300);
  if (selected.some((r, i) => r.respondentId !== truth[i].respondentId || r.text !== truth[i].text)) throw Error('Amazon subset source/label order mismatch');
  const subset = {rule: 'First 300 data rows in original TSV source order, one-based rows 1–300; no shuffle, balancing or label-based selection.', fullImportedRows: 1000, evaluatedRows: 300, firstRespondentId: truth[0].respondentId, lastRespondentId: truth.at(-1).respondentId, fullSourceHash: converted.report.sourceHash};
  return {responses: selected, truth, subset, sourceHash: hash({fullSourceHash: converted.report.sourceHash, subset})};
}
export function themeDrift(reference, actual) {
  const before = new Map(reference.map(t => [t.id, t])), after = new Map(actual.map(t => [t.id, t]));
  return [...new Set([...before.keys(), ...after.keys()])].sort().map(id => ({id, baselineLabel: before.get(id)?.label ?? null, actualLabel: after.get(id)?.label ?? null, baselineCount: before.get(id)?.count ?? null, actualCount: after.get(id)?.count ?? null})).filter(r => r.baselineLabel !== r.actualLabel || r.baselineCount !== r.actualCount);
}
