import { createHash } from 'node:crypto';
import { domainError } from '../security/errors.js';
export function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  return value;
}
export const hash = value => createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
export const batches = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
export function analysisError(message, options = {}) { return domainError(message, options); }
export function normalize(vector, dimensions) {
  if (!Array.isArray(vector) || vector.length !== dimensions || vector.some(v => typeof v !== 'number' || !Number.isFinite(v))) throw analysisError('Invalid embedding dimensions or values', { retryable: true });
  const norm = Math.hypot(...vector);
  if (!norm || !Number.isFinite(norm)) throw analysisError('Invalid zero embedding', { retryable: true });
  return vector.map(v => v / norm);
}
export const cosine = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
