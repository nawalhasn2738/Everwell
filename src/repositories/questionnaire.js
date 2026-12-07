import { withTenant } from '../db.js';
import { hash, analysisError } from '../analysis/util.js';

export function createQuestionnaireRepository(pool) {
  return {
    read: companyId => withTenant(pool, companyId, async db => {
      const { rows } = await db.query('SELECT version,context,created_at FROM questionnaires WHERE company_id=$1 ORDER BY version DESC LIMIT 50', [companyId]);
      return { current: rows[0] || null, history: rows.map(({ version, created_at }) => ({ version, created_at })) };
    }),
    save: (user, baseVersion, transform) => withTenant(pool, user.company_id, async db => {
      // Serialize append/version allocation without granting UPDATE on companies.
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`questionnaire:${user.company_id}`]);
      const { rows: [current] } = await db.query('SELECT version,context FROM questionnaires WHERE company_id=$1 ORDER BY version DESC LIMIT 1', [user.company_id]);
      const context = transform(current?.context || {});
      if (current && hash(current.context) === hash(context)) return current.version; // Double submit / unchanged edit.
      if ((current?.version || 0) !== baseVersion) throw analysisError('Company context changed since this form opened. Reload the latest version before merging your edits.', { status: 409 });
      const version = (current?.version || 0) + 1;
      await db.query('INSERT INTO questionnaires(company_id,version,context) VALUES($1,$2,$3)', [user.company_id, version, context]);
      await db.query("INSERT INTO audit_events(company_id,actor_id,action) VALUES($1,$2,'questionnaire.version.created')", [user.company_id, user.id]);
      return version;
    }),
  };
}
