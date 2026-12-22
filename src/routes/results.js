import { Router } from 'express';
import { requireAuth, validId } from '../middleware/security.js';
import { analysisError } from '../analysis/util.js';
import { filterVerbatims, exportBundle, exportCsv } from '../services/results.js';
import { streamDownload } from '../http/download.js';

export function resultsRoutes(repository) {
  const router = Router();
  router.use(requireAuth);
  router.get('/:id/results', validId, async (req, res) => {
    const bundle = await repository.bundle(req.user.company_id, req.params.id);
    res.render('results', { bundle, analysis: bundle.analysis });
  });
  router.get('/:id/verbatims', validId, async (req, res) => {
    const bundle = await repository.bundle(req.user.company_id, req.params.id);
    const page = filterVerbatims(bundle, req.query);
    const pageUrl = number => `/analyses/${bundle.analysis.id}/verbatims?${new URLSearchParams({ ...page.filters, page: String(number) })}`;
    res.render('verbatims', { bundle, page, pageUrl });
  });
  router.get('/:id/export', validId, async (req, res) => {
    const format = req.query.format ?? 'json';
    if (!['json','csv'].includes(format)) throw analysisError('Choose JSON or CSV export.');
    const data = exportBundle(await repository.bundle(req.user.company_id, req.params.id));
    res.attachment(`everwell-analysis-${req.params.id}.${format}`);
    if (format === 'json') return streamDownload(res, JSON.stringify(data), 'application/json; charset=utf-8');
    return streamDownload(res, exportCsv(data), 'text/csv; charset=utf-8');
  });
  return router;
}
