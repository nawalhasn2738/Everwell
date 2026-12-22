import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

export function authRoutes(auth, cookieOptions, store) {
  const router = Router();
  router.get('/login', (req, res) => req.user ? res.redirect('/') : res.render('login', { error: null }));
  router.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, ...(store ? { store } : {}) }), async (req, res) => {
    const { company, email, password } = req.body;
    if (![company, email, password].every(v => typeof v === 'string' && v.length > 0 && v.length <= 256)) {
      return res.status(400).render('login', { error: 'Enter company, email and password.' });
    }
    const provider = req.body.provider || 'local';
    if (!['local', 'neon'].includes(provider)) return res.status(400).render('login', { error: 'Choose a valid sign-in method.' });
    const identity = await auth.login(company.trim().toLowerCase(), email.trim(), password, provider);
    if (!identity) return res.status(401).render('login', { error: 'Invalid company, email or password.' });
    await new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
    req.session.identity = identity;
    req.session.authenticatedAt = Date.now();
    await new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
    res.redirect('/');
  });
  router.post('/logout', async (req, res) => {
    await auth.logout?.(req.session.identity);
    await new Promise((resolve, reject) => req.session.destroy(error => error ? reject(error) : resolve()));
    res.clearCookie('everwell.sid', cookieOptions);
    res.redirect('/login');
  });
  return router;
}
