import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { analysisConfig } from '../src/analysis/config.js';
import { embeddingTexts, embeddingCacheKey } from '../src/analysis/embedding-task.js';
import { discoverClusters } from '../src/analysis/clustering.js';
import { hash } from '../src/analysis/util.js';

test('Nomic clustering task is explicit, immutable-source preserving and cache-isolated from legacy embeddings', () => {
  const config = analysisConfig({ LLM_PROVIDER: 'ollama' }), legacy = { ...config, embeddingTaskVersion: undefined };
  const texts = ['A genuine source response.'];
  assert.deepEqual(embeddingTexts(texts, config), ['clustering: A genuine source response.']);
  assert.deepEqual(texts, ['A genuine source response.']);
  assert.deepEqual(embeddingTexts(texts, legacy), texts);
  assert.notEqual(embeddingCacheKey(config, hash(texts[0])), embeddingCacheKey(legacy, hash(texts[0])));
  assert.equal(embeddingCacheKey(legacy, hash(texts[0])), hash({ provider: 'ollama', model: legacy.embeddingModel, dimensions: 768, digest: hash(texts[0]) }));
  assert.throws(() => embeddingTexts(texts, { ...config, embeddingTaskVersion: 'unknown' }), /Unsupported/);
  assert.equal(analysisConfig({ LLM_PROVIDER: 'ollama', OLLAMA_EMBEDDING_MODEL: 'another-model' }).embeddingTaskVersion, undefined);
});

test('measured Nomic vectors reproduce zero raw candidates and supported paraphrase clusters with unchanged threshold', async () => {
  const fixture = JSON.parse(await readFile('tests/fixtures/nomic-task-vectors.json', 'utf8'));
  const config = analysisConfig({ LLM_PROVIDER: 'ollama' });
  assert.equal(config.similarityThreshold, 0.78); assert.equal(config.minClusterRespondents, 2);
  assert.equal((await discoverClusters(fixture.legacy, config)).clusters.length, 0);
  const corrected = await discoverClusters(fixture.clustering, config);
  assert.deepEqual(corrected.clusters.map(c => c.units.map(u => u.responseId)), [['D05', 'D06'], ['D09', 'D10']]);
  assert.equal((await discoverClusters(fixture.clustering.map(u => ({ ...u, responseId: 'same-respondent' })), config)).clusters.length, 0);
});
