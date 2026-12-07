import { analysisError } from '../analysis/util.js';
export function createRecommendationService(repository, playbook) {
  const authorize = user => { if (!['admin', 'analyst'].includes(user.role)) throw analysisError('Permission denied', { status: 403 }); };
  return {
    start(user, analysisId) { authorize(user); return repository.enqueue(user, analysisId, playbook); },
    retry(user, id) { authorize(user); return repository.retry(user.company_id, id); },
  };
}
