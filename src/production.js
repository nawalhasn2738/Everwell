import pg from 'pg';
import deploymentTargets from '../config/deployment-targets.json' with { type: 'json' };

const project = 'wandering-sky-60616421', productionBranch = 'br-wandering-art-bie630on', qaBranch = 'br-quiet-lab-bifm2056';
const required = (env, key) => { if (typeof env[key] !== 'string' || !env[key].trim()) throw Error(`Production requires ${key}`); return env[key]; };
const reject = () => { throw Error('Production configuration identity or security requirements failed'); };
export const directHost = host => host.replace(/-pooler(?=\.)/, '');

export function productionConfiguration(env) {
  const role = env.EVERWELL_PROCESS_ROLE || 'app', environment = required(env, 'EVERWELL_ENVIRONMENT');
  if (!['app', 'worker'].includes(role) || !['preview', 'production'].includes(environment)) reject();
  if (env.VERCEL_ENV && env.VERCEL_ENV !== environment) reject();
  if (env.COOKIE_SECURE !== 'true' || env.TRUST_PROXY !== 'true' || env.LLM_PROVIDER !== 'ollama') reject();
  if (env.CLASSIFICATION_BATCH_SIZE !== '1' || env.CLASSIFICATION_EXACT_REUSE !== 'true') reject();
  if (Object.keys(env).some(k => /^(?:TEST_DATABASE_URL|TEST_APP_DATABASE_PASSWORD|TEST_WORKER_DATABASE_PASSWORD|OLLAMA_QA_.+|E2E_.+|SEED_PASSWORD)$/.test(k) && env[k])) reject();
  let target, url, origin;
  try { target = JSON.parse(required(env, 'NEON_TARGET_JSON')); url = new URL(required(env, role === 'app' ? 'APP_DATABASE_URL' : 'WORKER_DATABASE_URL')); origin = new URL(required(env, 'APP_ORIGIN')); }
  catch { reject(); }
  if (target.projectId !== project || target.database !== 'neondb' || target.projectId !== required(env, 'NEON_PROJECT_ID') || target.branchId !== required(env, 'NEON_BRANCH_ID') || target.database !== required(env, 'NEON_DATABASE_NAME')) reject();
  if (environment === 'production' ? target.branchId !== productionBranch : !target.branchId || [productionBranch, qaBranch].includes(target.branchId) || target.default !== false || target.primary !== false) reject();
  if (!/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(target.endpointHost || '') || directHost(target.endpointHost) !== target.endpointHost) reject();
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || directHost(url.hostname) !== target.endpointHost || url.pathname !== '/neondb' || (url.port && url.port !== '5432') || url.hash || decodeURIComponent(url.username) !== `everwell_${role}` || decodeURIComponent(url.password).length < 24) reject();
  if ((role === 'app') !== url.hostname.includes('-pooler.')) reject();
  for (const [key, value] of url.searchParams) if (!['sslmode', 'channel_binding'].includes(key) || (key === 'sslmode' && !['require', 'verify-full'].includes(value)) || (key === 'channel_binding' && value !== 'require')) reject();
  if ((env.DATABASE_URL && env.DATABASE_URL !== url.href) || env.DATABASE_URL_UNPOOLED || (role === 'app' && env.WORKER_DATABASE_URL) || (role === 'worker' && env.APP_DATABASE_URL)) reject();
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash || ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) reject();
  {
    if (env.UPLOAD_STORAGE !== 'neon' || env.UPLOAD_BUCKET_PRIVATE !== 'true') reject();
    for (const key of ['AWS_ENDPOINT_URL_S3', 'AWS_REGION', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'NEON_UPLOAD_BUCKET']) required(env, key);
    let endpoint; try { endpoint = new URL(env.AWS_ENDPOINT_URL_S3); } catch { reject(); }
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) reject();
    const maximum = Number(required(env, 'CSV_MAX_FILE_BYTES')); if (!Number.isSafeInteger(maximum) || maximum < 1024 || maximum > 10 * 1024 * 1024) reject();
  }
  // The attestation is operator-approved deployment metadata, not a claim that
  // local string checks queried Neon's control plane. Verify it before release.
  return { role, environment, target, origin: origin.origin, databaseUrl: url.href };
}

export function requireDeploymentTarget(configuration, trusted = deploymentTargets) {
  const pinned = trusted[configuration.environment];
  if (!pinned?.endpointHost || ['projectId', 'branchId', 'database', 'endpointHost'].some(key => pinned[key] !== configuration.target[key])) throw Error('Source-pinned deployment target is incomplete or mismatched; release metadata approval required');
}

export function productionPool(configuration) {
  requireDeploymentTarget(configuration);
  const url = new URL(configuration.databaseUrl); url.searchParams.delete('sslmode'); url.searchParams.delete('channel_binding');
  const pool = new pg.Pool({ connectionString: url.href, ssl: { rejectUnauthorized: true }, enableChannelBinding: true, max: 3, min: 0, idleTimeoutMillis: 5000, connectionTimeoutMillis: 5000, maxLifetimeSeconds: 300,
    query_timeout: 35000, ...(configuration.role === 'worker' ? { statement_timeout: 30000, lock_timeout: 5000, idle_in_transaction_session_timeout: 60000 } : {}) });
  // Transaction-pooler connections cannot rely on session startup parameters.
  // Tenant work sets these locally after BEGIN; direct worker sessions may use
  // startup settings as well. The client timeout also covers session-store SQL.
  pool.tenantTimeouts = true;
  return pool;
}

export async function assertProductionDatabase(pool, configuration) {
  const row = (await pool.query(`SELECT current_user,current_database() AS database,rolcanlogin,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,
    (SELECT count(*)::int FROM pg_auth_members WHERE member=pg_roles.oid) AS memberships FROM pg_roles WHERE rolname=current_user`)).rows[0];
  if (!row || row.current_user !== `everwell_${configuration.role}` || row.database !== configuration.target.database || !row.rolcanlogin || row.rolsuper || row.rolbypassrls || row.rolcreatedb || row.rolcreaterole || row.memberships !== 0) throw Error('Restricted production database identity rejected');
  await pool.query('SELECT 1 FROM schema_migrations LIMIT 1');
  if (configuration.role === 'app') {
    const ready = (await pool.query("SELECT has_function_privilege(current_user,'consume_rate_limit(text,integer)','EXECUTE') AS ready")).rows[0];
    if (!ready?.ready) throw Error('Production shared rate limiting migration is required');
  }
  const uploaded = (await pool.query(configuration.role === 'app'
    ? "SELECT has_table_privilege(current_user,'upload_intents','SELECT') AND has_table_privilege(current_user,'upload_intents','INSERT') AND has_table_privilege(current_user,'upload_intents','UPDATE') AS ready"
    : "SELECT has_function_privilege(current_user,'claim_upload_cleanup(integer)','EXECUTE') AND has_function_privilege(current_user,'finish_upload_cleanup(uuid,uuid)','EXECUTE') AS ready")).rows[0];
  if (!uploaded?.ready) throw Error('Production private upload migration is required');
}
