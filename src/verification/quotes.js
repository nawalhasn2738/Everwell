import { analysisError } from '../analysis/util.js';
export function quoteExists(quote, source) {
  if (typeof quote !== 'string' || quote.trim().length < 8 || typeof source?.text !== 'string' || !source.text.includes(quote)) return false;
  const raw = source.raw_values || source.rawValues;
  return !raw || Object.values(raw).some(value => typeof value === 'string' && value.includes(quote));
}
export function verifyQuote(quote, source) {
  if (!quoteExists(quote, source)) throw analysisError('Quote verification failed: exact original source evidence is required', { retryable: true });
}
