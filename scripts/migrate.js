import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { createPool } from '../src/db.js';
import { logger } from '../src/logger.js';

export async function migrate(pool) {
  const client = await pool.connect();
  let locked = false, failure, destroy = false;
  try {
    await client.query('SELECT pg_advisory_lock(8762341)');
    locked = true;
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const file of (await readdir(new URL('../migrations/', import.meta.url))).filter(f => f.endsWith('.sql')).sort()) {
      if ((await client.query('SELECT 1 FROM schema_migrations WHERE name=$1', [file])).rowCount) continue;
      await client.query('BEGIN');
      try {
        await client.query(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
        await client.query('INSERT INTO schema_migrations(name) VALUES($1)', [file]);
        await client.query('COMMIT');
        logger.info({ migration: file }, 'Migration applied');
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch { destroy = true; }
        throw error;
      }
    }
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    try {
      if (locked) await client.query('SELECT pg_advisory_unlock(8762341)');
    } catch (error) {
      // Do not return a possibly locked connection to the pool, or mask the
      // original migration error with a secondary cleanup failure.
      destroy = true;
      if (!failure) throw error;
    } finally {
      client.release(destroy ? true : undefined);
    }
  }
}
if (process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required for migrations; use the migration-owner URL, not the app or worker role.');
  const pool = createPool(process.env.DATABASE_URL);
  try { await migrate(pool); } catch (error) { logger.error({ err: error }, 'Migration failed'); process.exitCode = 1; }
  finally { await pool.end(); }
}
