import { hash, analysisError } from './util.js';

export function embeddingTexts(texts, config) {
  if (!config.embeddingTaskVersion) return texts; // Historical snapshots.
  if (config.embeddingTaskVersion !== 'nomic-clustering-v1' || config.provider !== 'ollama' || !/^nomic-embed-text(?::|$)/.test(config.embeddingModel)) throw analysisError('Unsupported embedding task/model configuration', { status: 503 });
  return texts.map(text => `clustering: ${text}`);
}

export function embeddingCacheKey(config, digest) {
  return hash({ provider: config.provider || 'openai', apiBackend: config.apiBackend, model: config.embeddingModel, dimensions: config.dimensions, digest,
    ...(config.embeddingTaskVersion ? { embeddingTaskVersion: config.embeddingTaskVersion } : {}) });
}
