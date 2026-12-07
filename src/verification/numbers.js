import { analysisError } from '../analysis/util.js';
export function countNumericClaims(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw analysisError('Non-finite numerical claim rejected', { status: 409 });
    return 1;
  }
  if (!value || typeof value !== 'object') return 0;
  return Object.values(value).reduce((sum, child) => sum + countNumericClaims(child), 0);
}
