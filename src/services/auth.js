import bcrypt from 'bcryptjs';

// Equal-cost password verification for unknown accounts.
const dummyHash = bcrypt.hashSync('not-a-real-password', 12);
export function createAuthService(repositories) {
  return {
    async login(slug, email, password) {
      const company = await repositories.companies.findBySlug(slug);
      const user = company && await repositories.users.findByEmail(company.id, email.toLowerCase());
      const valid = await bcrypt.compare(password, user?.password_hash || dummyHash);
      if (!valid || !user?.active) return null;
      return { id: user.id, companyId: user.company_id };
    },
    async restore(identity) {
      if (!identity?.id || !identity?.companyId) return null;
      const user = await repositories.users.findById(identity.companyId, identity.id);
      return user?.active ? user : null;
    },
  };
}
