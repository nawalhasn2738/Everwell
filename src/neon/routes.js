import { Router } from 'express';
import { requireAuth, allowRoles } from '../middleware/security.js';
import { domainError } from '../security/errors.js';

export function neonRoutes(config = {}) {
  const router = Router();
  router.use(requireAuth, allowRoles('admin'));
  router.get('/', (req, res) => res.json({
    branchId: config?.branchId || null,
    auth: config?.authBaseUrl ? 'configured; verified account and existing company membership required' : 'not configured',
    storage: config?.storage ? 'private tenant-prefixed uploads' : 'local uploads',
    function: config?.functionUrl ? 'configured' : 'not configured',
    gateway: config?.gatewayBaseUrl ? 'configured; model access depends on credits' : 'not configured',
    realtime: config?.realtimeUrl ? 'blocked for tenant tables: Neon Realtime does not support RLS; authenticated polling retained' : 'not configured',
  }));
  router.get('/function', async (req, res) => {
    if (!config?.functionUrl) throw domainError('Neon Function is not configured.', { status: 503 });
    try {
      const response = await fetch(config.functionUrl, { signal: AbortSignal.timeout(15000), redirect: 'error' });
      if (!response.ok) throw new Error('Function request failed');
      const message = await response.text();
      if (message !== 'Hello from Neon Functions') throw new Error('Unexpected function response');
      res.json({ service: 'Neon Functions', status: 'ok', message });
    } catch { throw domainError('Neon Function verification failed.', { status: 503 }); }
  });
  router.get('/models', async (req, res) => {
    if (!config?.gatewayBaseUrl || !config?.gatewayToken) throw domainError('Neon AI Gateway is not configured.', { status: 503 });
    try {
      const response = await fetch(`${config.gatewayBaseUrl.replace(/\/$/, '')}/v1/models`, {
        headers: { Authorization: `Bearer ${config.gatewayToken}` }, signal: AbortSignal.timeout(20000), redirect: 'error',
      });
      if (!response.ok) throw new Error('Catalog request failed');
      const data = await response.json();
      const models = (data.data || []).map(model => ({ id: model.id, enabled: model.enabled === true, reason: model.unavailable_reason || null }));
      res.json({ models, enabled: models.filter(model => model.enabled).length });
    } catch { throw domainError('Neon AI Gateway model catalog is unavailable.', { status: 503 }); }
  });
  return router;
}
