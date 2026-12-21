import bcrypt from 'bcryptjs';

// Equal-cost password verification for unknown accounts.
const dummyHash = bcrypt.hashSync('not-a-real-password', 12);
export function createAuthService(repositories, neonIdentityProvider) {
  return {
    async login(slug, email, password, provider = 'local') {
      const company = await repositories.companies.findBySlug(slug);
      const user = company && await repositories.users.findByEmail(company.id, email.toLowerCase());
      const valid = await bcrypt.compare(provider === 'neon' ? 'not-a-local-login' : password, user?.password_hash || dummyHash);
      if (provider === 'neon') {
        if (!neonIdentityProvider || !user?.active) return null;
        const neon = await neonIdentityProvider.login(email, password);
        return neon ? { id: user.id, companyId: user.company_id, neon } : null;
      }
      if (!valid || !user?.active) return null;
      return { id: user.id, companyId: user.company_id };
    },
    async restore(identity) {
      if (!identity?.id || !identity?.companyId) return null;
      const user = await repositories.users.findById(identity.companyId, identity.id);
      if (!user?.active) return null;
      if (identity.neon && (!neonIdentityProvider || !await neonIdentityProvider.restore(identity.neon, user.email))) return null;
      return user;
    },
    async logout(identity) { if (identity?.neon && neonIdentityProvider) await neonIdentityProvider.logout(identity.neon); },
  };
}
