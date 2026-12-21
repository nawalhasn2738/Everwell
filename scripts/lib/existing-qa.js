// Existing native QA roles only. Never read test sources, borrow production
// credentials, generate a native password, or provision/change a database role.
export async function existingQaEnvironment(env, legacyReuse = false) {
  if (legacyReuse) throw new Error('Test-source credential reuse has been removed; supply private QA credentials explicitly.');
  const result = { ...env };
  for (const key of ['OLLAMA_QA_APP_PASSWORD', 'OLLAMA_QA_WORKER_PASSWORD']) {
    if (typeof result[key] !== 'string' || result[key].trim().length < 16) {
      throw new Error('Explicit private QA app and worker credentials are required; no test-source fallback is available.');
    }
  }
  if (result.OLLAMA_QA_APP_PASSWORD === result.OLLAMA_QA_WORKER_PASSWORD) throw new Error('QA app and worker credentials must be independent.');
  return result;
}
