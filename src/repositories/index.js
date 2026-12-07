import { withTenant } from '../db.js';

export function createRepositories(pool) {
  const tenant = (companyId, fn) => withTenant(pool, companyId, fn);
  return {
    companies: {
      async findBySlug(slug) {
        return (await pool.query('SELECT id, name, slug FROM companies WHERE slug=$1', [slug])).rows[0];
      },
    },
    users: {
      findByEmail: (companyId, email) => tenant(companyId, async db =>
        (await db.query('SELECT id, company_id, email, role, password_hash, active FROM users WHERE company_id=$1 AND email=$2', [companyId, email])).rows[0]),
      findById: (companyId, id) => tenant(companyId, async db =>
        (await db.query('SELECT id, company_id, email, role, active FROM users WHERE company_id=$1 AND id=$2', [companyId, id])).rows[0]),
      list: companyId => tenant(companyId, async db =>
        (await db.query('SELECT id, email, role, active FROM users WHERE company_id=$1 ORDER BY email', [companyId])).rows),
    },
    documents: {
      list: companyId => tenant(companyId, async db =>
        (await db.query('SELECT id, title, status, created_at FROM documents WHERE company_id=$1 ORDER BY created_at DESC LIMIT 100', [companyId])).rows),
      find: (companyId, id) => tenant(companyId, async db =>
        (await db.query('SELECT id, title, content, status FROM documents WHERE company_id=$1 AND id=$2', [companyId, id])).rows[0]),
      create: (companyId, actorId, title, content) => tenant(companyId, async db => {
        const { rows: [document] } = await db.query('INSERT INTO documents(company_id,created_by,title,content) VALUES($1,$2,$3,$4) RETURNING id', [companyId, actorId, title, content]);
        await db.query("INSERT INTO audit_events(company_id,actor_id,action,entity_id) VALUES($1,$2,'document.created',$3)", [companyId, actorId, document.id]);
        return document;
      }),
    },
    jobs: {
      list: companyId => tenant(companyId, async db =>
        (await db.query('SELECT id,type,status,attempts,created_at FROM jobs WHERE company_id=$1 ORDER BY created_at DESC LIMIT 100', [companyId])).rows),
      enqueue: (companyId, actorId) => tenant(companyId, async db =>
        (await db.query("INSERT INTO jobs(company_id,requested_by,type) VALUES($1,$2,'foundation_check') RETURNING id", [companyId, actorId])).rows[0]),
    },
  };
}
