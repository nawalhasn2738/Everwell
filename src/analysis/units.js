import { instructionOnly } from './source-policy.js';

export function buildUnits(responses, config) {
  const units = [];
  let skippedResponses = 0, truncatedResponses = 0;
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  for (const response of responses) {
    const text = response.text || '';
    if (instructionOnly(text, config)) { skippedResponses++; continue; }
    let added = 0, truncated = text.length > config.maxResponseChars;
    for (const { segment } of segmenter.segment(text.slice(0, config.maxResponseChars))) {
      for (let offset = 0; offset < segment.length; offset += config.maxUnitChars) {
        const content = segment.slice(offset, offset + config.maxUnitChars).trim();
        if (content.length < 12 || (content.match(/\p{L}+/gu) || []).length < 3) continue;
        if (added >= config.maxUnitsPerResponse) { truncated = true; continue; }
        units.push({ id: `${response.id}:${added}`, responseId: response.id, text: content });
        added++;
      }
    }
    if (!added) skippedResponses++;
    if (truncated) truncatedResponses++;
  }
  return { units, skippedResponses, truncatedResponses };
}
