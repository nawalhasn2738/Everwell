import { Router } from 'express';
import { requireAuth, allowRoles, validId } from '../middleware/security.js';

export function recommendationStartRoutes(service) {
  const router = Router();
  router.post('/:id/recommendations', requireAuth, allowRoles('admin', 'analyst'), validId, async (req, res) => {
    const id = await service.start(req.user, req.params.id);
    res.redirect(`/recommendations/${id}`);
  });
  return router;
}
export function recommendationRoutes(repository, service) {
  const router = Router();
  router.use(requireAuth);
  router.get('/:id/status', validId, async (req, res) => {
    const run = await repository.find(req.user.company_id, req.params.id);
    if (!run) return res.status(404).json({ error: 'Not found' });
    res.json({ id: run.id, status: run.status, progress: run.progress, stage: run.stage, lastError: run.last_error });
  });
  router.get('/:id', validId, async (req, res) => {
    const run = await repository.find(req.user.company_id, req.params.id);
    if (!run) return res.status(404).render('error', { message: 'Not found' });
    res.render('recommendations', { run });
  });
  router.post('/:id/retry', allowRoles('admin', 'analyst'), validId, async (req, res) => {
    await service.retry(req.user, req.params.id);
    res.redirect(`/recommendations/${req.params.id}`);
  });
  return router;
}
