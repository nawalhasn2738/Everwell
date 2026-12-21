import { createAuthServer } from '@neon/auth/server';
import { domainError } from '../security/errors.js';

// Provider cookies stay in the existing PostgreSQL-backed server session, never
// in a URL, log, result bundle or browser-readable storage.
export function createNeonIdentityProvider(config, sessionSecret, serverFactory = createAuthServer) {
  const baseUrl = new URL(config.authBaseUrl);
  const origin = new URL(config.origin).origin;
  if (baseUrl.protocol !== 'https:' || baseUrl.username || baseUrl.password) throw new Error('Neon Auth requires an HTTPS origin');
  function server(holder) {
    holder.cookies ||= {};
    return serverFactory({ baseUrl: baseUrl.href, cookieSecret: sessionSecret, sessionDataTtl: 30,
      log: { error() {}, warn() {}, info() {}, debug() {} },
      context: () => ({
        getCookies: () => Object.entries(holder.cookies).map(([name, value]) => `${name}=${value}`).join('; '),
        setCookie(name, value, options) {
          if (!value || options.maxAge === 0) delete holder.cookies[name];
          else holder.cookies[name] = value;
        },
        getHeader: name => name.toLowerCase() === 'origin' ? origin : null,
        getOrigin: () => origin,
        getFramework: () => 'express',
      }),
    });
  }
  return {
    async login(email, password) {
      const holder = {};
      try {
        const response = await server(holder).signIn.email({ email, password });
        if (response.error) {
          if ([400, 401, 403].includes(response.error.status)) return null;
          throw new Error('Provider unavailable');
        }
        const user = response.data?.user;
        if (!user || user.email?.toLowerCase() !== email.toLowerCase() || user.emailVerified !== true) {
          await server(holder).signOut().catch(() => {});
          return null;
        }
        return holder;
      } catch { throw domainError('Neon sign-in is unavailable. Try again later.', { status: 503 }); }
    },
    async restore(holder, email) {
      try {
        const response = await server(holder).getSession();
        return !response.error && response.data?.user?.emailVerified === true && response.data.user.email.toLowerCase() === email.toLowerCase();
      } catch { return false; }
    },
    async logout(holder) { try { await server(holder).signOut(); } catch { /* The local session is still destroyed. */ } },
  };
}
