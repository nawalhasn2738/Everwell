const publicError = Symbol('everwellPublicError');
export function redactSecrets(value, env = process.env) {
  let text = String(value ?? '');
  for (const [key, secret] of Object.entries(env)) {
    if (/(KEY|SECRET|PASSWORD|TOKEN|DATABASE_URL)/i.test(key) && typeof secret === 'string' && secret.length >= 8) text = text.replaceAll(secret, '[REDACTED]');
  }
  return text.replace(/sk-[A-Za-z0-9_-]{8,}/g, '[REDACTED]').replace(/Bearer\s+[^\s"<>]+/gi, 'Bearer [REDACTED]');
}
export function domainError(message, { status = 400, retryable = false } = {}) {
  return Object.assign(new Error(redactSecrets(message)), { status, retryable, [publicError]: true });
}
export function publicMessage(error, fallback = 'An unexpected error occurred.') {
  return error?.[publicError] ? redactSecrets(error.message) : fallback;
}
export function storedFailure(message) {
  // Database errors are historical strings, not trusted branded errors.
  if (typeof message !== 'string' || !message) return null;
  if (/^OpenAI HTTP (401|403|404|408|429|5\d\d)(: API credits exhausted)?$/.test(message)) return message;
  if (['Ollama is unavailable or timed out; start Ollama locally and check OLLAMA_BASE_URL', 'Ollama HTTP 404: configured model not found; pull the configured model locally'].includes(message)) return message;
  return 'Processing failed. Verify configuration or source evidence before retrying.';
}
export function logError(error) {
  const code = typeof error?.code === 'string' && (/^[0-9]{2}[A-Z0-9]{3}$/.test(error.code) || ['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE'].includes(error.code)) ? error.code : undefined;
  return { type: 'Error', code, status: Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? error.status : undefined, retryable: error?.retryable === true };
}
