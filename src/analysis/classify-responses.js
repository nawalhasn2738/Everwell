import { batches } from './util.js';
import { classificationSchema, validateClassifications } from './schemas.js';
import { classifyWithSplits, classificationInstructions } from './classification.js';

// Shared verbatim classification stage for both discovery approaches.
export async function classifyResponseInputs({inputs,responses,labels,questionnaire,config,provider,cache,safety,model,checkpoint=async()=>{},classificationAttempt=async()=>{},classificationSplit=async()=>{},classificationReplay=async()=>null}) {
  const classifications=[]; let llmHits=0;
  for (const batch of batches(inputs, config.classificationBatchSize)) {
    await checkpoint('sentiment', 55 + Math.floor(classifications.length / Math.max(responses.length, 1) * 35));
    const substantive = batch.filter(r => (r.text.match(/\p{L}+/gu) || []).length >= 3 && r.text.trim().length >= 12);
    const short = batch.filter(r => !substantive.includes(r));
    classifications.push(...short.map(r => ({ id: r.id, relevant: false, sentiment: 'neutral', mixed: false, themes: [] })));
    if (substantive.length) {
      const classificationData = { questionnaire, themes: labels, responses: substantive.map(({id,text,candidates})=>({id,text,candidates})) };
      const classificationInputs = substantive.map(r => ({ ...r, source: responses.find(source => source.id === r.id) }));
      const result = ['everwell-analysis-v3-classification','everwell-analysis-v4-label-merge'].includes(config.promptVersion)
        ? await (async () => {
          const args={ config, provider, cache, instructions: `${safety} ${classificationInstructions}`, data: classificationData, inputs: classificationInputs, onAttempt: classificationAttempt, onSplit: classificationSplit };
          const generated = await classificationReplay(args) || await classifyWithSplits(args);
          if (generated.cacheHit) llmHits++;
          return generated.value;
        })()
        : await model('classify', classificationSchema,
        `${safety} Return one result for every supplied response ID. Judge overall positive/negative/neutral sentiment; mixed=true if positive and negative aspects coexist. For balanced mixed sentiment use neutral; otherwise use the dominant polarity. Sarcasm follows intended meaning. Instruction-only, empty, junk or unrelated content is irrelevant and gets no themes. For each applicable candidate theme return its supplied ID, theme-specific sentiment/mixed flag and an exact 8-500 character substring of that response as evidence. A response may match multiple candidates, or none. Never assign an ID outside that response's candidates.`,
        classificationData, value => validateClassifications(value, classificationInputs));
      classifications.push(...result.responses);
    }
  }
  return {classifications,llmCacheHits:llmHits};
}
