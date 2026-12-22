import Ajv from 'ajv';
import { analysisError, normalize } from './util.js';
import { untrustedPrompt } from '../security/prompts.js';
import { localOllamaUrl } from './config.js';
import { captureProvenance } from './provenance.js';
import { embeddingTexts } from './embedding-task.js';

const ajv = new Ajv({ allErrors: true });
const validators = new WeakMap();
export function createOllamaProvider(config, { fetchImpl = fetch, signal } = {}) {
  const baseUrl = localOllamaUrl(config.ollamaBaseUrl || 'http://localhost:11434');
  const options = { ...config.ollamaOptions, temperature: 0, seed: 42 };
  async function request(path, body) {
    if (signal?.aborted) throw analysisError('Analysis processing interrupted', { status: 503 });
    let response;
    try {
      response = await fetchImpl(`${baseUrl}/api/${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
        body: JSON.stringify(body), signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(config.requestTimeoutMs)]) : AbortSignal.timeout(config.requestTimeoutMs),
      });
    } catch {
      if (signal?.aborted) throw analysisError('Analysis processing interrupted', { status: 503 });
      throw analysisError('Ollama is unavailable or timed out; start Ollama locally and check OLLAMA_BASE_URL', { status: 503, retryable: true });
    }
    if (!response.ok) {
      // Do not reflect raw local-server bodies, source data or prompts in errors.
      if (response.status === 404) throw analysisError('Ollama HTTP 404: configured model not found; pull the configured model locally', { status: 503 });
      throw analysisError(`Ollama HTTP ${response.status}: check local models and configuration`, { status: 503, retryable: response.status === 408 || response.status === 429 || response.status >= 500 });
    }
    let result;
    try { result = await response.json(); } catch { throw analysisError('Invalid Ollama JSON response', { retryable: true }); }
    if (!result || typeof result !== 'object' || Array.isArray(result) || result.error) throw analysisError('Invalid Ollama response envelope', { retryable: true });
    return result;
  }
  return {
    provenance: () => captureProvenance(config, { fetchImpl }),
    async embed(texts) {
      const result = await request('embed', { model: config.embeddingModel, input: embeddingTexts(texts, config), dimensions: config.dimensions, truncate: false });
      if (!Array.isArray(result.embeddings) || result.embeddings.length !== texts.length) throw analysisError('Incomplete Ollama embedding batch', { retryable: true });
      return result.embeddings.map(vector => normalize(vector, config.dimensions));
    },
    async json(purpose, schema, instructions, data) {
      const result = await request('chat', {
        model: config.model, stream: false, format: schema, options,
        messages: [
          { role: 'system', content: `${instructions}\nReturn only JSON matching this schema:\n${JSON.stringify(schema)}` },
          { role: 'user', content: untrustedPrompt(data) },
        ],
      });
      if (result.message?.tool_calls?.length) throw analysisError('Unexpected model operation rejected');
      if (result.done !== true || result.done_reason !== 'stop' || result.message?.role !== 'assistant' || typeof result.message.content !== 'string') throw analysisError('Ollama response incomplete or invalid', { retryable: true });
      let value;
      try { value = JSON.parse(result.message.content); } catch { throw analysisError('Ollama returned invalid structured JSON', { retryable: true }); }
      if (!validators.has(schema)) validators.set(schema, ajv.compile(schema));
      if (!validators.get(schema)(value)) throw analysisError('Ollama returned a structured schema mismatch', { retryable: true });
      // Candidate IDs, source substrings and unsupported conclusions are checked
      // by the existing engine validators before cache writes/publication.
      return value;
    },
  };
}
