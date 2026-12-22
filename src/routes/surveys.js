import { Router } from 'express';
import { requireAuth, allowRoles, validId } from '../middleware/security.js';
import { MAPPING_FIELDS } from '../ingestion/validate.js';

export function surveyRoutes(repository, service, settings, directUploads = null) {
  const router = Router();
  // PDF role model: upload/mapping/validation are Admin and Analyst workflows.
  // Viewers will receive results/verbatims access in the later results phase.
  router.use(requireAuth, allowRoles('admin', 'analyst'));
  router.get('/', async (req, res) => res.render('surveys', { surveys: await repository.list(req.user.company_id), settings, directUpload: Boolean(directUploads), referenceYear: new Date().getUTCFullYear() }));
  router.post('/direct', async (req, res) => {
    if (!directUploads) return res.sendStatus(503);
    res.status(201).json(await directUploads.request(req.user, req.body));
  });
  router.post('/direct/:id/complete', validId, async (req, res) => {
    if (!directUploads) return res.sendStatus(503);
    const id = await directUploads.complete(req.user, req.params.id);
    res.json({ location: `/surveys/${id}/mapping` });
  });
  router.post('/', async (req, res) => {
    const id = await service.upload(req.user, req.file, req.body.reference_year);
    res.redirect(`/surveys/${id}/mapping`);
  });
  router.get('/:id/mapping', validId, async (req, res) => {
    const survey = await repository.find(req.user.company_id, req.params.id);
    if (!survey) return res.status(404).render('error', { message: 'Not found' });
    res.render('mapping', { survey, fields: MAPPING_FIELDS });
  });
  router.post('/:id/mapping', validId, async (req, res) => {
    const mapping = Object.fromEntries(MAPPING_FIELDS.map(f => [f, req.body[`map_${f}`]]));
    await service.map(req.user, req.params.id, mapping);
    res.redirect(`/surveys/${req.params.id}/validation`);
  });
  router.get('/:id/validation', validId, async (req, res) => {
    const survey = await service.verifyReport(req.user, req.params.id);
    if (!survey) return res.status(404).render('error', { message: 'Not found' });
    res.render('validation', { survey });
  });
  return router;
}
