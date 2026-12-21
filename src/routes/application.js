import { Router } from 'express';
import { requireAuth, allowRoles, validId } from '../middleware/security.js';
import { createDocumentService } from '../services/documents.js';

export function applicationRoutes(repositories) {
  const router = Router();
  const documents = createDocumentService(repositories);
  router.use(requireAuth);
  router.get('/', (req, res) => res.render('home'));
  router.get('/documents', allowRoles('admin', 'analyst'), async (req, res) => res.render('documents', { documents: await repositories.documents.list(req.user.company_id) }));
  router.post('/documents', allowRoles('admin', 'analyst'), async (req, res) => {
    const document = await documents.create(req.user, req.body);
    res.redirect(`/documents/${document.id}`);
  });
  router.get('/documents/:id', allowRoles('admin', 'analyst'), validId, async (req, res) => {
    const document = await repositories.documents.find(req.user.company_id, req.params.id);
    if (!document) return res.status(404).render('error', { message: 'Not found' });
    res.render('document', { document });
  });
  router.get('/jobs', allowRoles('admin', 'analyst'), async (req, res) => res.render('jobs', { jobs: await repositories.jobs.list(req.user.company_id) }));
  router.post('/jobs', allowRoles('admin', 'analyst'), async (req, res) => {
    await repositories.jobs.enqueue(req.user.company_id, req.user.id);
    res.redirect('/jobs');
  });
  router.get('/admin/users', allowRoles('admin'), async (req, res) => res.render('users', { users: await repositories.users.list(req.user.company_id) }));
  return router;
}
