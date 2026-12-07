import { analysisError } from '../analysis/util.js';
export function createAnalysisService(repository, config) {
  const authorize = user => {
    if (!['admin', 'analyst'].includes(user.role)) throw analysisError('Permission denied', { status: 403 });
  };
  return {
    start(user, surveyId) { authorize(user); return repository.enqueue(user, surveyId, config); },
    retry(user, id) { authorize(user); return repository.retry(user.company_id, id); },
  };
}
