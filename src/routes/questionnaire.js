import { Router } from 'express';
import { requireAuth, allowRoles } from '../middleware/security.js';
import { contextDraft, QUESTION_FIELDS } from '../services/questionnaire.js';
import { publicMessage } from '../security/errors.js';

export function questionnaireRoutes(repository, service, playbook) {
  const router = Router();
  router.use(requireAuth, allowRoles('admin', 'analyst'));
  const render = async (req, res, error = null, conflict = false) => {
    const { current, history } = await repository.read(req.user.company_id);
    const draft = contextDraft(current?.context);
    if (error) {
      for (const key of QUESTION_FIELDS) if (typeof req.body[key] === 'string') draft[key] = req.body[key].slice(0, 4000);
      for (const rule of playbook.rules) {
        const expectation = req.body[`area_${rule.id}_expectation`], statement = req.body[`area_${rule.id}_statement`], target = req.body[`area_${rule.id}_target`];
        draft.areas[rule.id] = { expectation: typeof expectation === 'string' ? expectation : '', statement: typeof statement === 'string' ? statement.slice(0, 500) : '', targetInput: typeof target === 'string' ? target : '' };
      }
    }
    res.render('questionnaire', { current, history, draft, rules: playbook.rules, error, conflict,
      baseVersion: error && /^\d{1,9}$/.test(req.body.base_version || '') ? req.body.base_version : current?.version || 0,
      saved: req.query.saved === '1' });
  };
  router.get('/', (req, res) => render(req, res));
  const save = async (req, res) => {
    try { await service.save(req.user, req.body); res.redirect('/questionnaire?saved=1'); }
    catch (error) {
      if (![400, 409].includes(error.status)) throw error;
      res.status(error.status); await render(req, res, publicMessage(error), error.status === 409);
    }
  };
  router.post('/', allowRoles('admin'), save);
  router.put('/', allowRoles('admin'), save);
  return router;
}
