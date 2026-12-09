export function discoveryExperimentReport(log){
  const rows=log.experiments||[];
  const maximum=log.maxExperiments??5;
  if(rows.length>maximum||maximum>5)throw Error('Maximum five trials; experiment log exceeds authorized trials');
  const pct=value=>value===undefined||value===null?'not measured':`${(value*100).toFixed(2)}%`;
  const baseline=log.baseline;
  const lines=[`| baseline | ${baseline.config.algorithm} | ${baseline.config.promptVersion} | ${pct(baseline.micro.precision)} | ${pct(baseline.micro.recall)} | ${pct(baseline.sentimentAccuracy)} | User-confirmed live baseline |`];
  for(const row of rows){
    if(row.qualityMetrics&&!row.classificationExecuted)throw Error('Unexecuted experiment cannot have quality metrics');
    if(row.qualityMetrics&&row.qualityMetrics.mode!=='live-local-model-evaluation')throw Error('Fixture/diagnostic metrics cannot be reported as a live experiment');
    lines.push(`| ${row.id} | ${row.config.algorithm} | ${row.config.promptVersion} | ${pct(row.qualityMetrics?.micro?.precision)} | ${pct(row.qualityMetrics?.micro?.recall)} | ${pct(row.qualityMetrics?.sentimentAccuracy)} | ${row.status}; ${row.promoted?'promoted':'not promoted'} |`);
  }
  return `# Step C discovery experiment ledger\n\nGenerated from evaluation/discovery-experiments.json. Models: ${baseline.config.model}; embeddings ${baseline.config.embeddingModel} (${baseline.config.dimensions} dimensions). Label prompt ${baseline.config.labelPromptVersion}. Baseline parameters: \`${JSON.stringify(baseline.config)}\`.\n\nPrecision/recall here are **micro-averaged theme metrics**, not overall sentiment or the macro average. Full per-theme baseline metrics remain in RESULTS.md and the referenced scored JSON. ${rows.length}/${maximum} trial slots allocated; ${rows.filter(r=>r.classificationExecuted).length} experimental live runs measured. Unexecuted previews have no assigned counts or scores. Executed trials explicitly reuse saved classifications outside the changed cohort.\n\n| Trial | Algorithm version | Classification contract/prompt | Micro precision | Micro recall | Sentiment accuracy | State |\n| --- | --- | --- | --- | --- | --- | --- |\n${lines.join('\n')}\n\n`+rows.map(row=>`## ${row.id}\n\n${row.change}\n\nIntended exact parameters: \`${JSON.stringify(row.config)}\`.\n\n${row.retainCriteria}\n\nPreview: ${row.previewFile}. Changed clusters require explicit mapping confirmation before execution/scoring; unchanged clusters retain their reviewed mapping. The baseline remains default and unchanged. No threshold, truth, RLS, queue or existing validator changes.\n`).join('\n');
}
