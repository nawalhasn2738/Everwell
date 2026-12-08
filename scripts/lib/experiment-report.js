export function discoveryExperimentReport(log){
  const rows=log.experiments||[];
  if(rows.length>5)throw Error('Experiment log exceeds five trials');
  const pct=value=>value===undefined||value===null?'not measured':`${(value*100).toFixed(2)}%`;
  const baseline=log.baseline;
  const lines=[`| baseline | ${baseline.config.algorithm} | ${baseline.config.promptVersion} | ${pct(baseline.micro.precision)} | ${pct(baseline.micro.recall)} | ${pct(baseline.sentimentAccuracy)} | User-confirmed live baseline |`];
  for(const row of rows){
    if(row.qualityMetrics&&!row.classificationExecuted)throw Error('Unexecuted experiment cannot have quality metrics');
    if(row.qualityMetrics&&row.qualityMetrics.mode!=='live-local-model-evaluation')throw Error('Fixture/diagnostic metrics cannot be reported as a live experiment');
    lines.push(`| ${row.id} | ${row.config.algorithm} | ${row.config.promptVersion} | ${pct(row.qualityMetrics?.micro?.precision)} | ${pct(row.qualityMetrics?.micro?.recall)} | ${pct(row.qualityMetrics?.sentimentAccuracy)} | ${row.status}; ${row.promoted?'promoted':'not promoted'} |`);
  }
  return `# Step C discovery experiment ledger\n\nGenerated from evaluation/discovery-experiments.json. Models: ${baseline.config.model}; embeddings ${baseline.config.embeddingModel} (${baseline.config.dimensions} dimensions). Label prompt ${baseline.config.labelPromptVersion}. Baseline parameters: \`${JSON.stringify(baseline.config)}\`.\n\nPrecision/recall here are **micro-averaged theme metrics**, not overall sentiment or the macro average. Full per-theme baseline metrics remain in RESULTS.md and the referenced scored JSON. ${rows.length}/5 trial slots allocated; ${rows.filter(r=>r.classificationExecuted).length} experimental live runs measured. A preview is not a benchmark and assigned counts remain unknown.\n\n| Trial | Algorithm version | Classification contract/prompt | Micro precision | Micro recall | Sentiment accuracy | State |\n| --- | --- | --- | --- | --- | --- | --- |\n${lines.join('\n')}\n\n`+rows.map(row=>`## ${row.id}\n\n${row.change}\n\nIntended exact parameters: \`${JSON.stringify(row.config)}\`.\n\n${row.retainCriteria}\n\nPreview: ${row.previewFile}. New mapping review is mandatory before the new live run/scoring; the baseline remains default and unchanged. No threshold, truth, RLS, queue or existing validator changes.\n`).join('\n');
}
