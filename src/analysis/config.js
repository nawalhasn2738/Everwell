export const PROMPT_VERSION = 'everwell-analysis-v3-classification';
export function analysisConfig(env = process.env) {
  // Preserve existing installations and queued snapshots; new local setup opts
  // in explicitly through LLM_PROVIDER=ollama in .env.example.
  const provider = env.LLM_PROVIDER || 'openai';
  if (!['openai', 'ollama'].includes(provider)) throw new Error('Invalid LLM_PROVIDER');
  const local = provider === 'ollama';
  const gateway = !local && env.LLM_API_BACKEND === 'neon';
  const model = local ? env.OLLAMA_LLM_MODEL || 'qwen2.5:7b-instruct' : gateway ? env.NEON_LLM_MODEL || 'qwen3-next-80b-a3b-instruct' : env.OPENAI_LLM_MODEL || 'gpt-5.4-mini';
  const embeddingModel = local ? env.OLLAMA_EMBEDDING_MODEL || 'nomic-embed-text' : gateway ? env.NEON_EMBEDDING_MODEL || 'qwen3-embedding-0-6b' : env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small';
  const modelPattern = local ? /^[a-z0-9][a-z0-9._:/-]{0,119}$/ : /^[a-z0-9.-]{1,100}$/;
  if ([model, embeddingModel].some(name => !modelPattern.test(name) || name.startsWith('sk-') || (local && /(?:^|[:-])cloud(?:$|[:-])/.test(name)))) throw new Error('Invalid analysis model identifier');
  const number = (key, fallback, min, max, integer = true) => {
    const value = Number(env[key] || fallback);
    if (!Number.isFinite(value) || (integer && !Number.isInteger(value)) || value < min || value > max) throw new Error(`Invalid ${key}`);
    return value;
  };
  return {
    provider, model, embeddingModel, dimensions: number('EMBEDDING_DIMENSIONS', local ? 768 : gateway ? 1024 : 1536, 1, 4096),
    ...(local && /^nomic-embed-text(?::|$)/.test(embeddingModel) ? { embeddingTaskVersion: 'nomic-clustering-v1' } : {}),
    ...(gateway ? { apiBackend: 'neon', providerProtocolVersion: 'neon-openai-chat-v1', gatewayBaseUrl: gatewayOrigin(env.NEON_AI_GATEWAY_BASE_URL) } : {}),
    ...(local ? {
      membershipReviewVersion: 'theme-topic-v3-polarity-independent',
      ollamaBaseUrl: localOllamaUrl(env.OLLAMA_BASE_URL || 'http://localhost:11434'),
      providerProtocolVersion: 'ollama-json-schema-v1',
      ollamaOptions: { temperature: 0, seed: 42, num_ctx: number('OLLAMA_CONTEXT_LENGTH', 8192, 2048, 32768), num_predict: number('OLLAMA_MAX_OUTPUT_TOKENS', 4096, 256, 12000) },
    } : {}),
    verificationVersion: 'verification-v1', securityVersion: 'untrusted-json-v2', sourcePolicyVersion: 'explicit-instruction-only-v1',
    promptVersion: PROMPT_VERSION,
    labelPromptVersion: 'everwell-analysis-v2-labels', classificationPolicyVersion: 'id-complete-v2-split', classificationConfigVersion: 'classification-config-v6-sentiment-policy', classificationMaxAttempts: 3,
    labelPolicyVersion: 'noun-phrase-v1', labelMaxAttempts: 3,
    ...(env.CLASSIFICATION_EXACT_REUSE === 'true' ? { classificationReuseVersion: 'exact-source-candidates-v1' } : {}),
    provenanceVersion: 'analysis-provenance-v1',
    classificationSchemaVersion: 'candidate-ids-v2-cardinality',
    embeddingBatchSize: number('EMBEDDING_BATCH_SIZE', 32, 1, 64),
    classificationBatchSize: number('CLASSIFICATION_BATCH_SIZE', local ? 5 : 10, 1, 20),
    similarityThreshold: number('CLUSTER_SIMILARITY_THRESHOLD', 0.78, 0.1, 0.99, false),
    minClusterRespondents: number('MIN_CLUSTER_RESPONDENTS', 2, 2, 100),
    maxThemes: number('MAX_THEMES', 20, 1, 40),
    maxUnitsPerResponse: 8, maxUnitChars: 1500, maxResponseChars: 6000,
    maxDiscoveryClusters: 200, sampleUnitsPerCluster: 8,
    requestTimeoutMs: local ? number('OLLAMA_TIMEOUT_MS', 240000, 1000, 240000) : number('OPENAI_TIMEOUT_MS', 60000, 1000, 120000),
    algorithm: 'sentence-centroid-cosine-v1',
  };
}

export function localOllamaUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Invalid OLLAMA_BASE_URL'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/' || !['localhost', '127.0.0.1', '[::1]', 'ollama', 'host.docker.internal'].includes(url.hostname)) throw new Error('OLLAMA_BASE_URL must be a local Ollama origin without credentials or a path');
  return url.origin;
}

export function gatewayOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' || !url.hostname.endsWith('.neon.tech')) throw new Error('Neon AI Gateway must be an HTTPS Neon origin');
  return url.origin;
}
