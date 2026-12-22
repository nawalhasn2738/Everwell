import { readQaCredentialStore } from './qa-private-store.js';
import { requireQaIdentity } from './qa-identity.js';

// Existing native QA roles only. Never read test sources, borrow production
// credentials, generate a native password, or provision/change a database role.
export async function existingQaEnvironment(env, legacyReuse = false, { loadStore = readQaCredentialStore } = {}) {
  if (legacyReuse) throw new Error('Test-source credential reuse has been removed; supply private QA credentials explicitly.');
  const result = { ...env };
  if (env.OLLAMA_QA_CREDENTIAL_FILE) {
    if (env.OLLAMA_QA_APP_PASSWORD || env.OLLAMA_QA_WORKER_PASSWORD) throw new Error('Ambiguous QA credential sources; choose one explicit private source.');
    const state = await loadStore(process.cwd(), env.OLLAMA_QA_CREDENTIAL_FILE);
    requireQaIdentity(state.target);
    if (state.status !== 'verified' || env.OLLAMA_QA_BRANCH_ID && env.OLLAMA_QA_BRANCH_ID !== state.target.branch) throw new Error('QA credential store identity/status mismatch.');
    result.OLLAMA_QA_APP_PASSWORD = state.roles?.everwell_app?.password;
    result.OLLAMA_QA_WORKER_PASSWORD = state.roles?.everwell_worker?.password;
    result.OLLAMA_QA_BRANCH_ID = state.target.branch;
  }
  for (const key of ['OLLAMA_QA_APP_PASSWORD', 'OLLAMA_QA_WORKER_PASSWORD']) {
    if (typeof result[key] !== 'string' || result[key].trim().length < 16) {
      throw new Error('Explicit private QA app and worker credentials are required; no test-source fallback is available.');
    }
  }
  if (result.OLLAMA_QA_APP_PASSWORD === result.OLLAMA_QA_WORKER_PASSWORD) throw new Error('QA app and worker credentials must be independent.');
  return result;
}
