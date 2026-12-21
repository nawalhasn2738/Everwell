import { Router } from 'express';
import { requireAuth, allowRoles, validId, isUuid } from '../middleware/security.js';
import { analysisError } from '../analysis/util.js';

export function analysisRoutes(repository, service) {
  const router = Router();
  router.use(requireAuth);
  router.get('/', async (req, res) => res.render('analyses', { analyses: await repository.list(req.user.company_id) }));
  router.get('/latest/:surveyId', async (req, res) => {
    if (!isUuid(req.params.surveyId)) return res.status(404).render('error', { message: 'Not found' });
    const id = await repository.latestCompleted(req.user.company_id, req.params.surveyId);
    if (!id) return res.status(404).render('error', { message: 'No completed analysis is available for this survey.' });
    res.redirect(`/analyses/${id}/results`);
  });
  router.get('/:id/status', validId, async (req, res) => {
    const analysis = await repository.find(req.user.company_id, req.params.id);
    if (!analysis) return res.status(404).json({ error: 'Not found' });
    res.json({ id: analysis.id, status: analysis.status, progress: analysis.progress, stage: analysis.stage, lastError: analysis.last_error });
  });
  router.post('/', allowRoles('admin', 'analyst'), async (req, res) => {
    if (!isUuid(req.body.survey_id)) throw analysisError('A valid survey ID is required');
    const id = await service.start(req.user, req.body.survey_id);
    res.redirect(`/analyses/${id}`);
  });
  router.get('/:id', validId, async (req, res) => {
    const analysis = await repository.find(req.user.company_id, req.params.id);
    if (!analysis) return res.status(404).render('error', { message: 'Not found' });
    res.render('analysis', { analysis });
  });
  router.post('/:id/retry', allowRoles('admin', 'analyst'), validId, async (req, res) => {
    await service.retry(req.user, req.params.id);
    res.redirect(`/analyses/${req.params.id}`);
  });
  return router;
}
