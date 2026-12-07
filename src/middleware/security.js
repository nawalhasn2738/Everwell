import { randomBytes, timingSafeEqual } from 'node:crypto';

export function csrf(req, res, next) {
  req.session.csrfToken ||= randomBytes(32).toString('hex');
  res.locals.csrfToken = req.session.csrfToken;
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const supplied = req.body?._csrf;
    const expected = req.session.csrfToken;
    if (typeof supplied !== 'string' || Buffer.byteLength(supplied) !== Buffer.byteLength(expected)
      || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) {
      return res.status(403).render('error', { message: 'Invalid form token. Reload the page and try again.' });
    }
  }
  next();
}
export const requireAuth = (req, res, next) => req.user ? next() : res.redirect('/login');
export const allowRoles = (...roles) => (req, res, next) => {
  if (!req.user) return res.redirect('/login');
  if (!roles.includes(req.user.role)) return res.status(403).render('error', { message: 'Permission denied' });
  next();
};
export const isUuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export const validId = (req, res, next) => {
  if (!isUuid(req.params.id)) {
    return res.status(404).render('error', { message: 'Not found' });
  }
  next();
};
