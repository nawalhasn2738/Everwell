// Deliberately simple, semantic fixtures for software tests only. Never used by
// the app, worker or live evaluator and never reported as OpenAI quality.
export function testProvider(dimensions = 1536) {
  const calls = { embed: 0, labels: 0, classify: 0, membership_review: 0 };
  return {
    calls,
    async embed(texts) {
      calls.embed++;
      return texts.map(text => {
        const vector = Array(dimensions).fill(0);
        vector[/support|staff/i.test(text) ? 1 : /price|expensive/i.test(text) ? 2 : 0] = 1;
        return vector;
      });
    },
    async json(purpose, schema, instructions, data) {
      calls[purpose]++;
      if (purpose === 'membership_review') return { members: data.members.map(m => ({ id:m.id, reason:'Software fixture decision; not live semantic validation.', on_topic:true })) };
      if (purpose === 'labels') return { themes: data.clusters.map(c => ({ id: c.id, label: /support|staff/i.test(c.samples[0]) ? 'Support quality' : /price|expensive/i.test(c.samples[0]) ? 'Pricing' : 'Interface usability', description: 'A source-backed test topic.', keep: true })) };
      return { responses: data.responses.map(r => {
        const positive = /helpful|great/i.test(r.text), negative = /clutter|slow|expensive/i.test(r.text);
        const sentiment = positive && negative ? 'neutral' : positive ? 'positive' : negative ? 'negative' : 'neutral';
        return { id: r.id, relevant: true, sentiment, mixed: positive && negative,
          themes: r.candidates.map(id => ({ id, sentiment, mixed: positive && negative, evidence: r.text.slice(0, 100) })) };
      }) };
    },
  };
}
export function memoryCache() {
  const embeddings = new Map(), llm = new Map();
  return {
    embeddings, llm,
    getEmbedding: async key => embeddings.get(key), putEmbedding: async (key, value) => embeddings.set(key, value),
    getLlm: async key => llm.get(key), putLlm: async (key, value) => llm.set(key, value),
  };
}
