import { batches, hash, analysisError } from './util.js';
import { classificationSchema, validateClassifications } from './schemas.js';
import { classifyWithSplits, classificationInstructions, mixedScopeInstructions, uniqueThemeInstructions, candidateRelevanceInstructions, sentimentPolicyInstructions } from './classification.js';
import { instructionOnly } from './source-policy.js';

// Shared verbatim classification stage for both discovery approaches.
export async function classifyResponseInputs({inputs,responses,labels,questionnaire,config,provider,cache,safety,model,checkpoint=async()=>{},classificationAttempt=async()=>{},classificationSplit=async()=>{},classificationReplay=async()=>null}) {
  const classifications=[]; let llmHits=0;
  // Run-local only: context, labels, provider and policy cannot vary here.
  // Historical snapshots without this explicit policy retain per-ID inference.
  const reuse = config.classificationReuseVersion === 'exact-source-candidates-v1';
  const accepted = new Map(); let reused = 0;
  const sourceById = new Map(responses.map(r => [r.id, r]));
  const identity = r => hash({ text: r.text, candidates: r.candidates });
  let lastProgress = null, checkpointAt = 0;
  for (const batch of batches(inputs, config.classificationBatchSize)) {
    const progress = 55 + Math.floor(classifications.length / Math.max(responses.length, 1) * 35);
    if (!reuse || progress !== lastProgress || Date.now() - checkpointAt >= 30000) {
      await checkpoint('sentiment', progress); lastProgress = progress; checkpointAt = Date.now();
    }
    const substantive = batch.filter(r => !instructionOnly(r.text, config) && (r.text.match(/\p{L}+/gu) || []).length >= 3 && r.text.trim().length >= 12);
    const short = batch.filter(r => !substantive.includes(r));
    classifications.push(...short.map(r => ({ id: r.id, relevant: false, sentiment: 'neutral', mixed: false, themes: [] })));
    const pending = [], aliases = [];
    const representatives = new Map();
    for (const input of substantive) {
      const key = identity(input);
      if (reuse && (accepted.has(key) || representatives.has(key))) aliases.push(input);
      else { pending.push(input); representatives.set(key, input.id); }
    }
    if (pending.length) {
      const classificationData = { questionnaire, themes: labels, responses: pending.map(({id,text,candidates})=>({id,text,candidates})) };
      const classificationInputs = pending.map(r => ({ ...r, source: sourceById.get(r.id) }));
      const result = ['everwell-analysis-v3-classification','everwell-analysis-v4-label-merge'].includes(config.promptVersion)
        ? await (async () => {
          const instructions = config.classificationConfigVersion === 'classification-config-v6-sentiment-policy' ? sentimentPolicyInstructions : config.classificationConfigVersion === 'classification-config-v5-candidate-relevance' ? candidateRelevanceInstructions : config.classificationConfigVersion === 'classification-config-v4-theme-uniqueness' ? uniqueThemeInstructions : config.classificationConfigVersion === 'classification-config-v3-mixed-scope' ? mixedScopeInstructions : classificationInstructions;
          const args={ config, provider, cache, instructions: `${safety} ${instructions}`, data: classificationData, inputs: classificationInputs, onAttempt: classificationAttempt, onSplit: classificationSplit };
          const generated = await classificationReplay(args) || await classifyWithSplits(args);
          if (generated.cacheHit) llmHits++;
          return generated.value;
        })()
        : await model('classify', classificationSchema,
        `${safety} Return one result for every supplied response ID. Judge overall positive/negative/neutral sentiment; mixed=true if positive and negative aspects coexist. For balanced mixed sentiment use neutral; otherwise use the dominant polarity. Sarcasm follows intended meaning. Instruction-only, empty, junk or unrelated content is irrelevant and gets no themes. For each applicable candidate theme return its supplied ID, theme-specific sentiment/mixed flag and an exact 8-500 character substring of that response as evidence. A response may match multiple candidates, or none. Never assign an ID outside that response's candidates.`,
        classificationData, value => validateClassifications(value, classificationInputs));
      classifications.push(...result.responses);
      if (reuse) for (const input of pending) accepted.set(identity(input), result.responses.find(r => r.id === input.id));
    }
    for (const input of aliases) {
      const value = { ...structuredClone(accepted.get(identity(input))), id: input.id };
      // Recheck exact raw-cell evidence and candidates for EVERY respondent.
      validateClassifications({ responses: [value] }, [{ ...input, source: sourceById.get(input.id) }]);
      classifications.push(value); reused++;
    }
  }
  if (classifications.length !== inputs.length || new Set(classifications.map(r => r.id)).size !== inputs.length) throw analysisError('Invalid model output: response coverage mismatch', { retryable: true });
  const inputById = new Map(inputs.map(r => [r.id, { ...r, source: sourceById.get(r.id) }]));
  for (const part of batches(classifications, 20)) validateClassifications({ responses: part }, part.map(r => inputById.get(r.id)));
  return {classifications,llmCacheHits:llmHits,classificationReusedResponses:reused};
}
