export const PROMPT_VERSION = 'everwell-analysis-v1';
export function analysisConfig(env = process.env) {
  const model = env.OPENAI_LLM_MODEL || 'gpt-5.4-mini', embeddingModel = env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small';
  if ([model, embeddingModel].some(name => !/^[a-z0-9.-]{1,100}$/.test(name) || name.startsWith('sk-'))) throw new Error('Invalid analysis model identifier');
  const number = (key, fallback, min, max, integer = true) => {
    const value = Number(env[key] || fallback);
    if (!Number.isFinite(value) || (integer && !Number.isInteger(value)) || value < min || value > max) throw new Error(`Invalid ${key}`);
    return value;
  };
  return {
    model, embeddingModel, dimensions: 1536,
    verificationVersion: 'verification-v1', securityVersion: 'untrusted-json-v2',
    promptVersion: PROMPT_VERSION,
    embeddingBatchSize: number('EMBEDDING_BATCH_SIZE', 32, 1, 64),
    classificationBatchSize: number('CLASSIFICATION_BATCH_SIZE', 10, 1, 20),
    similarityThreshold: number('CLUSTER_SIMILARITY_THRESHOLD', 0.78, 0.1, 0.99, false),
    minClusterRespondents: number('MIN_CLUSTER_RESPONDENTS', 2, 2, 100),
    maxThemes: number('MAX_THEMES', 20, 1, 40),
    maxUnitsPerResponse: 8, maxUnitChars: 1500, maxResponseChars: 6000,
    maxDiscoveryClusters: 200, sampleUnitsPerCluster: 8,
    requestTimeoutMs: number('OPENAI_TIMEOUT_MS', 60000, 1000, 120000),
    algorithm: 'sentence-centroid-cosine-v1',
  };
}
