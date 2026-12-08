import { analysisError, normalize } from './util.js';
import { untrustedPrompt } from '../security/prompts.js';
import { createOllamaProvider } from './ollama.js';

export function createAnalysisProvider(config, options) {
  if (config.provider === 'ollama') return createOllamaProvider(config, options);
  if (config.provider === undefined || config.provider === 'openai') return createOpenAIProvider(config, options);
  throw analysisError('Unsupported analysis provider; configure openai or ollama', { status: 503 });
}

export function createOpenAIProvider(config, { apiKey = process.env.OPENAI_API_KEY, fetchImpl = fetch } = {}) {
  async function request(path, body) {
    if (!apiKey) throw analysisError('OPENAI_API_KEY is not configured on the worker', { status: 503 });
    let response;
    try {
      response = await fetchImpl(`https://api.openai.com/v1/${path}`, {
        method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(config.requestTimeoutMs),
      });
    } catch { throw analysisError('OpenAI network error or request timeout', { retryable: true }); }
    if (!response.ok) {
      let failure = null;
      try { failure = await response.json(); } catch { /* Never echo raw provider bodies. */ }
      const exhausted = ['insufficient_quota', 'credit_balance_exhausted'].includes(failure?.error?.code)
        || failure?.error?.type === 'insufficient_quota';
      throw analysisError(`OpenAI HTTP ${response.status}${exhausted ? ': API credits exhausted' : ''}`, { retryable: !exhausted && (response.status === 408 || response.status === 429 || response.status >= 500) });
    }
    try { return await response.json(); } catch { throw analysisError('Invalid OpenAI JSON response', { retryable: true }); }
  }
  return {
    async embed(texts) {
      const result = await request('embeddings', { model: config.embeddingModel, input: texts, dimensions: config.dimensions, encoding_format: 'float' });
      if (!Array.isArray(result.data) || result.data.length !== texts.length || new Set(result.data.map(d => d.index)).size !== texts.length) throw analysisError('Incomplete embedding batch', { retryable: true });
      const vectors = Array(texts.length);
      for (const item of result.data) {
        if (!Number.isInteger(item.index) || item.index < 0 || item.index >= texts.length) throw analysisError('Invalid embedding index', { retryable: true });
        vectors[item.index] = normalize(item.embedding, config.dimensions);
      }
      return vectors;
    },
    async json(purpose, schema, instructions, data) {
      const result = await request('responses', {
        model: config.model, store: false, reasoning: { effort: 'low' }, max_output_tokens: 12000,
        instructions,
        input: [{ role: 'user', content: [{ type: 'input_text', text: untrustedPrompt(data) }] }],
        text: { format: { type: 'json_schema', name: `everwell_${purpose}`, strict: true, schema } },
      });
      if (result.status !== 'completed') throw analysisError('OpenAI response incomplete', { retryable: true });
      if ((result.output || []).some(item => item.type && !['message', 'reasoning'].includes(item.type))) throw analysisError('Unexpected model operation rejected');
      const content = (result.output || []).flatMap(item => item.content || []);
      if (content.some(item => item.type === 'refusal')) throw analysisError('OpenAI refused this batch');
      const output = content.filter(item => item.type === 'output_text').map(item => item.text).join('');
      try { return JSON.parse(output); } catch { throw analysisError('OpenAI returned invalid structured JSON', { retryable: true }); }
    },
  };
}
