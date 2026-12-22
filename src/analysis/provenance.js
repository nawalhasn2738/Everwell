import { localOllamaUrl } from './config.js';
import { hash } from './util.js';

// Observation at execution, not a backfill of immutable enqueue parameters.
export async function captureProvenance(config, { fetchImpl = fetch } = {}) {
  const base = {
    version: 'analysis-provenance-v1', observedAt: new Date().toISOString(),
    provider: config.provider || 'openai', model: config.model, embeddingModel: config.embeddingModel,
    configurationSha256: hash(config), promptVersion: config.promptVersion,
    classificationConfigVersion: config.classificationConfigVersion,
    ...(config.membershipReviewVersion ? { membershipReviewVersion:config.membershipReviewVersion } : {}),
    evaluation: { status: 'not-certified', note: 'No independent evaluation is certified by this run metadata.' },
    limitations: ['Execution-time model identity does not establish the origin of previously cached outputs. Historical snapshots are not backfilled.'],
  };
  if (config.provider !== 'ollama') return base;
  const origin = localOllamaUrl(config.ollamaBaseUrl);
  try {
    const read = async path => {
      const response = await fetchImpl(`${origin}/api/${path}`, { redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw Error('Metadata unavailable');
      return response.json();
    };
    const [tags, version] = await Promise.all([read('tags'), read('version')]);
    const find = name => {
      const canonical = name.includes(':') ? name : `${name}:latest`;
      const model = tags.models?.find(row => row.name === canonical || row.model === canonical);
      if (!model || !/^(?:sha256:)?[a-f0-9]{64}$/.test(model.digest)) throw Error('Missing model identity');
      return { name: canonical, digest: model.digest, sizeBytes: Number.isSafeInteger(model.size) ? model.size : null };
    };
    if (typeof version.version !== 'string' || !/^[a-zA-Z0-9.+-]{1,80}$/.test(version.version)) throw Error('Invalid server version');
    return { ...base, identityStatus: 'observed-at-execution', serverVersion: version.version, models: { chat: find(config.model), embedding: find(config.embeddingModel) } };
  } catch {
    // Metadata must not mask the provider's actionable missing-model/timeout
    // error or change inference/retry semantics. Missing identity stays explicit.
    return { ...base, identityStatus: 'unavailable', note: 'Local model digest/server identity could not be observed.' };
  }
}
