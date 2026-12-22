import fs from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { QA, QA_ROLES, qaError, requireQaIdentity, matchQaMetadata, newQaClient } from './qa-identity.js';
import { checkBaseline, digest } from './qa-rotation.js';

const exec = promisify(execFile);
export async function createQaNeon(identity, connection, { fetchImpl = fetch, tokenProvider } = {}) {
  requireQaIdentity(identity);
  let token, validatedEndpoint;
  const authorize = tokenProvider || (async () => {
    // CLI handles its ordinary OAuth refresh during an explicitly pinned GET.
    // Capture/discard output; never run a reset CLI that prints its password.
    try {
      const root = resolve(process.env.APPDATA || '', 'npm/node_modules/neon');
      const pkg = JSON.parse(await fs.readFile(resolve(root, 'package.json'), 'utf8'));
      const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin.neon;
      await exec(process.execPath, [resolve(root, bin), 'branches', 'get', QA.branch, '--project-id', QA.project, '-o', 'json'], { windowsHide: true, timeout: 30000, maxBuffer: 1024 * 1024 });
      const credentials = JSON.parse(await fs.readFile(resolve(homedir(), '.config/neon/credentials.json'), 'utf8'));
      if (typeof credentials.access_token !== 'string' || !credentials.access_token) throw new Error();
      return credentials.access_token;
    } catch { throw qaError('QA_MANAGEMENT_AUTH_UNAVAILABLE'); }
  });
  token = await authorize();
  const base = `/projects/${QA.project}`;
  const request = async (method, path) => {
    const branchPaths = [`${base}/branches/${QA.branch}`, `${base}/branches/${QA.branch}/endpoints`, `${base}/branches/${QA.branch}/roles`];
    const allowed = method === 'GET' ? branchPaths.includes(path) || new RegExp(`^${base}/operations/[A-Za-z0-9_-]+$`).test(path)
      : method === 'POST' && QA_ROLES.some(role => path === `${base}/branches/${QA.branch}/roles/${role}/reset_password`);
    if (!allowed) throw qaError('QA_API_OPERATION_REJECTED');
    let response;
    try { response = await fetchImpl('https://console.neon.tech/api/v2' + path, { method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(20000) }); }
    catch { throw qaError('QA_API_REQUEST_UNCERTAIN'); }
    if (!response.ok) throw qaError('QA_API_REQUEST_REJECTED');
    try { return await response.json(); } catch { throw qaError('QA_API_RESPONSE_INVALID'); }
  };
  return {
    async revalidate() {
      const [branch, endpoints, roles] = await Promise.all([
        request('GET', `${base}/branches/${QA.branch}`), request('GET', `${base}/branches/${QA.branch}/endpoints`), request('GET', `${base}/branches/${QA.branch}/roles`),
      ]);
      const matched = matchQaMetadata(identity, connection, branch.branch, endpoints.endpoints, roles.roles);
      validatedEndpoint = matched.endpointId; return matched;
    },
    async reset(role) {
      if (!QA_ROLES.includes(role)) throw qaError('QA_ROLE_REJECTED');
      const result = await request('POST', `${base}/branches/${QA.branch}/roles/${role}/reset_password`);
      if (result.role?.name !== role || result.role.branch_id !== QA.branch) throw qaError('QA_RESET_IDENTITY_MISMATCH');
      return { password: result.role.password, operations: result.operations };
    },
    async wait(operations) {
      const belongs = op => op && /^[A-Za-z0-9_-]+$/.test(op.id) && op.project_id === QA.project
        && (op.endpoint_id === undefined || op.endpoint_id === validatedEndpoint)
        && (op.branch_id === QA.branch || op.branch_id === undefined && op.action === 'epc_sync');
      // A reset returns a QA-bound catalog operation plus a project-scoped
      // epc_sync dependency without branch_id. Accept only that returned sync,
      // anchored to the freshly verified QA catalog operation/endpoint.
      if (!validatedEndpoint || !Array.isArray(operations) || !operations.length || new Set(operations.map(op => op.id)).size !== operations.length || operations.some(op => !belongs(op))
        || !operations.some(op => op.branch_id === QA.branch && op.endpoint_id === validatedEndpoint && op.action === 'update_catalog')) throw qaError('QA_OPERATION_IDENTITY_REJECTED');
      const deadline = Date.now() + 120000;
      for (const operation of operations) {
        while (true) {
          const result = await request('GET', `${base}/operations/${operation.id}`), op = result.operation;
          if (!belongs(op) || op.id !== operation.id || op.action !== operation.action) throw qaError('QA_OPERATION_IDENTITY_REJECTED');
          if (op.status === 'finished' || op.status === 'skipped') break;
          if (['failed', 'cancelled'].includes(op.status) || Date.now() >= deadline) throw qaError('QA_OPERATION_INCOMPLETE');
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    },
  };
}
export async function inspectQa(connection) {
  const client = newQaClient(connection);
  try {
    await client.connect(); await client.query('BEGIN READ ONLY');
    const identity = (await client.query("SELECT current_database() AS database,pg_is_in_recovery() AS recovery,current_setting('transaction_read_only')='on' AS \"readOnly\",current_setting('server_version') AS version")).rows[0];
    const roles = (await client.query('SELECT rolname,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,rolcanlogin,rolinherit,rolreplication,rolconnlimit,rolvaliduntil,rolvaliduntil IS NULL OR rolvaliduntil>now() AS unexpired FROM pg_roles WHERE rolname=ANY($1::text[]) ORDER BY rolname', [QA_ROLES])).rows;
    const ancestors = (await client.query(`WITH RECURSIVE a AS (SELECT oid AS target,oid FROM pg_roles WHERE rolname=ANY($1::text[]) UNION SELECT a.target,m.roleid FROM a JOIN pg_auth_members m ON m.member=a.oid) SELECT t.rolname AS target,p.rolname AS ancestor FROM a JOIN pg_roles t ON t.oid=a.target JOIN pg_roles p ON p.oid=a.oid WHERE a.target<>a.oid ORDER BY target,ancestor`, [QA_ROLES])).rows;
    const memberships = (await client.query(`SELECT p.rolname AS granted_role,c.rolname AS member,m.grantor,m.admin_option,m.inherit_option,m.set_option FROM pg_auth_members m JOIN pg_roles p ON p.oid=m.roleid JOIN pg_roles c ON c.oid=m.member WHERE p.rolname=ANY($1::text[]) OR c.rolname=ANY($1::text[]) ORDER BY granted_role,member,m.grantor`, [QA_ROLES])).rows;
    // Compare the previously captured, user-reviewed QA grant baseline as well
    // as the fresh broader ACL snapshot used before and after this rotation.
    const tables = (await client.query('SELECT grantee,table_schema,table_name,privilege_type,is_grantable FROM information_schema.role_table_grants WHERE grantee=ANY($1::text[]) ORDER BY grantee,table_schema,table_name,privilege_type,is_grantable', [QA_ROLES])).rows;
    const routines = (await client.query('SELECT grantee,routine_schema,routine_name,specific_name,privilege_type,is_grantable FROM information_schema.role_routine_grants WHERE grantee=ANY($1::text[]) ORDER BY grantee,routine_schema,routine_name,specific_name,privilege_type,is_grantable', [QA_ROLES])).rows;
    const capturedGrantsMatch = tables.length === 82 && routines.length === 1 && digest(tables) === '4e493b2f0e8c72f19bb85c4305f4d52729007086a52f578fc60dc03b8c29cbb3' && digest(routines) === '4c7487a963e41a11b48ac845d017fa668be1524b7969bc0bf684d9674cd0d6be';
    const capturedMembershipsMatch = memberships.length === 4 && QA_ROLES.every(role => memberships.filter(m => m.granted_role === role).length === 2) && memberships.every(m => m.member === 'neondb_owner' && !m.inherit_option && m.admin_option !== m.set_option);
    if (!capturedGrantsMatch || !capturedMembershipsMatch) throw qaError('PREVIOUSLY_CAPTURED_QA_PRIVILEGES_CHANGED');
    const catalog = {};
    for (const [key, sql] of Object.entries({
      tables: "SELECT c.oid,c.relowner,c.relacl::text FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' ORDER BY c.oid",
      columns: "SELECT a.attrelid,a.attnum,a.attacl::text FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND a.attacl IS NOT NULL ORDER BY a.attrelid,a.attnum",
      routines: "SELECT p.oid,p.proowner,p.proacl::text FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' ORDER BY p.oid",
      schemas: "SELECT oid,nspowner,nspacl::text FROM pg_namespace WHERE nspname='public' ORDER BY oid",
      defaults: 'SELECT oid,defaclrole,defaclnamespace,defaclobjtype,defaclacl::text FROM pg_default_acl ORDER BY oid',
      database: 'SELECT oid,datdba,datacl::text FROM pg_database WHERE datname=current_database()',
    })) catalog[key] = (await client.query(sql)).rows;
    const pendingJobs = (await client.query("SELECT count(*)::int AS n FROM jobs WHERE status IN ('pending','running')")).rows[0].n;
    const activeRoleSessions = (await client.query('SELECT count(*)::int AS n FROM pg_stat_activity WHERE usename=ANY($1::text[])', [QA_ROLES])).rows[0].n;
    const migrations = (await client.query('SELECT name FROM schema_migrations ORDER BY name')).rows.map(r => r.name);
    const extensions = (await client.query("SELECT extname,extversion FROM pg_extension WHERE extname='vector'")).rows;
    await client.query('ROLLBACK');
    if (client.qaTransportFailed) throw qaError('QA_INSPECTION_TRANSPORT_FAILED');
    const securityHash = digest({ roles, memberships, ancestors, catalog });
    const result = { target: { ...QA }, identity, roles, ancestors, memberships, capturedGrantsMatch, capturedMembershipsMatch, securityHash, pendingJobs, activeRoleSessions, migrations, extensions };
    checkBaseline(result); return result;
  } catch (error) { if (error.safeCode) throw error; throw qaError('QA_READONLY_INSPECTION_FAILED'); }
  finally { await client.end().catch(() => {}); }
}
export async function authenticateQa(connection, role, password) {
  const client = newQaClient(connection, { role, password });
  try {
    await client.connect();
    const row = (await client.query('SELECT current_user,current_database() AS database,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user')).rows[0];
    if (client.qaTransportFailed || row.current_user !== role || row.database !== QA.database || row.rolsuper || row.rolbypassrls || row.rolcreatedb || row.rolcreaterole) throw new Error();
  } catch { throw qaError('QA_FRESH_ROLE_AUTHENTICATION_FAILED'); }
  finally { await client.end().catch(() => {}); }
}
