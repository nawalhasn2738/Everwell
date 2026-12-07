import 'dotenv/config';
import pg from 'pg';
import { pathToFileURL } from 'node:url';
import { createPool } from '../src/db.js';

export async function provisionRoles(pool, passwords) {
  for (const [role, password] of Object.entries(passwords)) {
    if (!['everwell_app', 'everwell_worker'].includes(role) || !password || password.length < 16) {
      throw new Error('App and worker database passwords must contain at least 16 characters');
    }
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const [role, password] of Object.entries(passwords)) {
      if (!(await client.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [role])).rowCount) {
        await client.query(`CREATE ROLE ${pg.escapeIdentifier(role)} LOGIN`);
      }
      await client.query(`ALTER ROLE ${pg.escapeIdentifier(role)} NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD ${pg.escapeLiteral(password)}`);
    }
    await client.query(`
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;
      GRANT USAGE ON SCHEMA public TO everwell_app, everwell_worker;
      GRANT SELECT ON companies, users, documents, jobs, schema_migrations TO everwell_app;
      GRANT INSERT ON documents, jobs, audit_events TO everwell_app;
      GRANT SELECT, INSERT, UPDATE, DELETE ON sessions TO everwell_app;
      GRANT SELECT, UPDATE ON jobs TO everwell_worker;
      GRANT INSERT ON audit_events TO everwell_worker;
      GRANT EXECUTE ON FUNCTION claim_job() TO everwell_worker;
      GRANT SELECT, INSERT, UPDATE ON surveys TO everwell_app;
      GRANT SELECT, INSERT, DELETE ON responses TO everwell_app;
      GRANT SELECT ON questionnaires TO everwell_app, everwell_worker;
      GRANT INSERT ON questionnaires TO everwell_app;
      GRANT SELECT, INSERT, UPDATE ON analyses TO everwell_app;
      GRANT SELECT, UPDATE ON analyses TO everwell_worker;
      GRANT UPDATE ON jobs TO everwell_app;
      GRANT SELECT ON surveys,responses TO everwell_worker;
      GRANT SELECT, INSERT ON embedding_cache,llm_cache TO everwell_worker;
      GRANT UPDATE ON llm_cache TO everwell_worker;
      GRANT SELECT ON themes,analysis_responses,theme_responses,segment_stats TO everwell_app;
      GRANT SELECT, INSERT, DELETE ON themes,analysis_responses,theme_responses,segment_stats TO everwell_worker;
      GRANT SELECT,INSERT,UPDATE ON recommendation_runs TO everwell_app;
      GRANT SELECT,UPDATE ON recommendation_runs TO everwell_worker;
      GRANT SELECT ON rule_evaluations,gaps,recommendations,recommendation_triggers,recommendation_gaps,recommendation_evidence TO everwell_app;
      GRANT SELECT,INSERT,DELETE ON rule_evaluations,gaps,recommendations,recommendation_triggers,recommendation_gaps,recommendation_evidence TO everwell_worker;
    `);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = createPool(process.env.DATABASE_URL);
  try {
    await provisionRoles(pool, { everwell_app: process.env.APP_DATABASE_PASSWORD, everwell_worker: process.env.WORKER_DATABASE_PASSWORD });
    console.log('Runtime database roles provisioned');
  } finally { await pool.end(); }
}
