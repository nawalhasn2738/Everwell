import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { createPool, withTenant } from '../src/db.js';
import { pathToFileURL } from 'node:url';

export async function seed(pool, password) {
  if (!password || password.length < 12) throw new Error('Set SEED_PASSWORD to at least 12 characters');
  const hash = await bcrypt.hash(password, 12);
  for (const [slug, name] of [['everwell-demo', 'Everwell Demo'], ['second-demo', 'Second Demo']]) {
    const { rows: [company] } = await pool.query('INSERT INTO companies(slug,name) VALUES($1,$2) ON CONFLICT(slug) DO UPDATE SET slug=excluded.slug RETURNING id', [slug, name]);
    await withTenant(pool, company.id, async client => {
      for (const role of ['admin', 'analyst', 'viewer']) {
        await client.query('INSERT INTO users(company_id,email,password_hash,role) VALUES($1,$2,$3,$4) ON CONFLICT(company_id,email) DO NOTHING', [company.id, `${role}@everwell.local`, hash, role]);
      }
    });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = createPool(process.env.DATABASE_URL);
  try {
    await seed(pool, process.env.SEED_PASSWORD);
    console.log('Seeded everwell-demo and second-demo; admin/analyst/viewer@everwell.local. Existing accounts unchanged.');
  } finally { await pool.end(); }
}
