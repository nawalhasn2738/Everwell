import pg from 'pg';

export const QA = Object.freeze({ project: 'wandering-sky-60616421', branch: 'br-quiet-lab-bifm2056', database: 'neondb', name: 'everwell-qa-integration-20261218' });
export const QA_ROLES = Object.freeze(['everwell_app', 'everwell_worker']);
export function qaError(code) { return Object.assign(new Error(code), { safeCode: code }); }
export function requireQaIdentity(identity) {
  if (!identity || ['project', 'branch', 'database'].some(key => identity[key] !== QA[key])) throw qaError('QA_IDENTITY_REJECTED');
  return { ...QA };
}
export function qaConnection(identity, connectionString, productionString) {
  requireQaIdentity(identity);
  let url, production;
  try { url = new URL(connectionString); production = new URL(productionString); } catch { throw qaError('QA_CONNECTION_REJECTED'); }
  const normalize = host => host.replace('-pooler', '');
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !['postgres:', 'postgresql:'].includes(production.protocol) || !url.username || !url.password || url.hash || url.pathname !== `/${QA.database}` || url.port && url.port !== '5432' || url.hostname.includes('-pooler') || normalize(url.hostname) === normalize(production.hostname)) throw qaError('QA_CONNECTION_REJECTED');
  const params = [...url.searchParams.keys()];
  if (params.some(key => !['sslmode', 'channel_binding'].includes(key)) || ['disable', 'allow', 'prefer', 'no-verify'].includes(url.searchParams.get('sslmode'))) throw qaError('QA_CONNECTION_OPTIONS_REJECTED');
  return { host: url.hostname, port: Number(url.port || 5432), database: QA.database, user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 10000, query_timeout: 15000 };
}
export function matchQaMetadata(identity, connection, branch, endpoints, roles) {
  requireQaIdentity(identity);
  if (branch.id !== QA.branch || branch.project_id !== QA.project || branch.name !== QA.name || branch.default !== false || branch.primary !== false) throw qaError('QA_BRANCH_MISMATCH');
  const endpointsMatched = endpoints.filter(e => e.branch_id === QA.branch && e.type === 'read_write' && e.host === connection.host);
  if (endpointsMatched.length !== 1 || !QA_ROLES.every(name => roles.some(r => r.name === name && r.authentication_method === 'password'))) throw qaError('QA_COMPUTE_OR_ROLES_MISMATCH');
  return { endpointId: endpointsMatched[0].id };
}
export function newQaClient(connection, { role, password, readOnly = true } = {}) {
  if (role && !QA_ROLES.includes(role)) throw qaError('QA_ROLE_REJECTED');
  if (role && (typeof password !== 'string' || password.length < 16)) throw qaError('QA_ROLE_PASSWORD_REQUIRED');
  const client = new pg.Client({ ...connection, ...(role ? { user: role, password } : {}), application_name: 'everwell_qa_guarded', options: `-c default_transaction_read_only=${readOnly ? 'on' : 'off'} -c statement_timeout=15000 -c lock_timeout=3000` });
  // Unexpected idle socket errors must not become uncaught driver dumps.
  client.qaTransportFailed = false;
  client.on('error', () => { client.qaTransportFailed = true; });
  return client;
}
