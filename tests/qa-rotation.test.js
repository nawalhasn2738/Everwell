import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { resolve } from 'node:path';
import { QA, QA_ROLES, requireQaIdentity, qaConnection, matchQaMetadata, newQaClient } from '../scripts/lib/qa-identity.js';
import { rotateQa, checkBaseline, validateNewPassword } from '../scripts/lib/qa-rotation.js';
import { rotationArguments } from '../scripts/rotate-qa-credentials.js';
import { createQaNeon } from '../scripts/lib/qa-neon.js';
import { createPrivateStore, readQaCredentialStore, parsePrivateEnv, credentialPath, publication } from '../scripts/lib/qa-private-store.js';
import { nativeArguments } from '../scripts/verify-qa-native.js';
import { runQaNative } from '../scripts/lib/qa-native-checks.js';
import { existingQaEnvironment } from '../scripts/lib/existing-qa.js';
import { privateValues } from '../scripts/lib/e2e-report-privacy.mjs';

const secret = () => randomBytes(32).toString('base64url');
const roleFlags = () => QA_ROLES.map(rolname => ({ rolname, rolcanlogin: true, unexpired: true, rolsuper: false, rolbypassrls: false, rolcreatedb: false, rolcreaterole: false, rolreplication: false }));
const baseline = () => ({ target: { ...QA }, identity: { database: QA.database, readOnly: true, recovery: false, version: '18.7' }, roles: roleFlags(), ancestors: [], pendingJobs: 0, activeRoleSessions: 0, securityHash: 'frozen-test-baseline' });
function fixture() {
  let saved = null; const calls = [], passwords = Object.fromEntries(QA_ROLES.map(r => [r, secret()]));
  const args = { identity: { ...QA }, approved: true, revalidate: async () => { calls.push('guard'); }, inspect: async () => baseline(),
    store: { preflight: async () => {}, load: async () => structuredClone(saved), save: async state => { saved = structuredClone(state); } },
    provider: { reset: async role => { calls.push(role); return { password: passwords[role], operations: [{ id: role }] }; }, wait: async () => {} },
    publish: async () => { calls.push('publish'); }, authenticate: async (role, value) => { assert.ok(value === passwords[role]); calls.push('auth:' + role); } };
  return { args, calls, passwords, state: () => saved };
}

test('rotation identity and arguments reject production, missing, duplicate and ambiguous targets before any access', () => {
  for (const identity of [undefined, {}, { ...QA, branch: 'br-wandering-art-bie630on' }, { ...QA, project: 'other' }, { ...QA, database: 'other' }]) assert.throws(() => requireQaIdentity(identity));
  const explicit = [`--project=${QA.project}`, `--branch=${QA.branch}`, `--database=${QA.database}`];
  for (const args of [[], explicit, [...explicit, '--preflight', '--preflight'], [...explicit, '--preflight', '--approve-reset-two-qa-roles'], [...explicit, '--password=forbidden']]) assert.throws(() => rotationArguments(args));
  assert.equal(rotationArguments([...explicit, '--preflight']).approved, false);
});

test('direct connection validation rejects same endpoint, pooled, wrong database and unsafe options', () => {
  const url = new URL('postgres://owner@qa.example.invalid/neondb'); url.password = secret();
  const production = 'postgres://owner@production.example.invalid/neondb';
  assert.equal(qaConnection(QA, url.href, production).ssl.rejectUnauthorized, true);
  for (const bad of [url.href.replace('qa.example', 'production.example'), url.href.replace('qa.example', 'qa-pooler.example'), url.href.replace('/neondb', '/other'), url.href + '?sslmode=no-verify', url.href + '?options=unsafe']) assert.throws(() => qaConnection(QA, bad, production));
});

test('live identity guards reject mismatched or ambiguous computes and non-password roles', () => {
  const branch = { id: QA.branch, project_id: QA.project, name: QA.name, default: false, primary: false }, endpoint = { id: 'endpoint', branch_id: QA.branch, type: 'read_write', host: 'qa.example.invalid' }, roles = QA_ROLES.map(name => ({ name, authentication_method: 'password' }));
  assert.equal(matchQaMetadata(QA, { host: endpoint.host }, branch, [endpoint], roles).endpointId, endpoint.id);
  for (const endpoints of [[], [endpoint, endpoint], [{ ...endpoint, branch_id: 'other' }]]) assert.throws(() => matchQaMetadata(QA, { host: endpoint.host }, branch, endpoints, roles));
  assert.throws(() => matchQaMetadata(QA, { host: endpoint.host }, { ...branch, default: true }, [endpoint], roles));
});

test('approval, ACL and baseline failures cannot reset a role', async () => {
  for (const change of [a => { a.approved = false; }, a => { a.store.preflight = async () => { throw Error('private failure'); }; }, a => { a.inspect = async () => ({ ...baseline(), pendingJobs: 1 }); }, a => { a.inspect = async () => ({ ...baseline(), roles: [] }); }]) {
    const f = fixture(); change(f.args); await assert.rejects(rotateQa(f.args)); assert.ok(!f.calls.some(c => QA_ROLES.includes(c)));
  }
  for (const field of ['rolsuper', 'rolbypassrls', 'rolcreatedb', 'rolcreaterole', 'rolreplication']) { const b = baseline(); b.roles[0][field] = true; assert.throws(() => checkBaseline(b)); }
});

test('rotation encrypts each returned secret before waiting and authenticates both without SQL password statements', async () => {
  const f = fixture(); f.args.provider.wait = async () => { assert.ok(Object.values(f.state().roles).some(r => r.phase === 'pending' && r.password)); };
  const result = await rotateQa(f.args);
  assert.equal(result.status, 'verified'); assert.equal(f.state().status, 'verified');
  assert.equal(f.calls.filter(c => QA_ROLES.includes(c)).length, 2);
  assert.ok(f.calls.indexOf('publish') > f.calls.indexOf('auth:everwell_worker'));
  assert.ok(Object.values(f.passwords).every(p => !JSON.stringify(result).includes(p)));
});

test('partial reset and uncertain response never restore or automatically re-reset either role', async () => {
  const f = fixture(); const reset = f.args.provider.reset;
  f.args.provider.reset = async role => { if (role === 'everwell_worker') { f.calls.push(role); throw Error('unknown remote outcome'); } return reset(role); };
  await assert.rejects(rotateQa(f.args), /UNCERTAIN_RESET/);
  assert.equal(f.state().roles.everwell_app.phase, 'authenticated'); assert.equal(f.state().roles.everwell_worker.phase, 'uncertain');
  const count = f.calls.filter(c => QA_ROLES.includes(c)).length;
  await assert.rejects(rotateQa(f.args), /UNCERTAIN_RESET/);
  assert.equal(f.calls.filter(c => QA_ROLES.includes(c)).length, count);
});

test('policy rejection, altered grants, failed auth and publication stop without exposing returned passwords', async () => {
  assert.throws(() => validateNewPassword('short')); const value = secret(); assert.throws(() => validateNewPassword(value, [value]));
  for (const change of [a => { a.authenticate = async () => { throw Error('authentication failed'); }; }, a => { a.publish = async () => { throw Error('publication failed'); }; }]) {
    const f = fixture(); change(f.args); await assert.rejects(rotateQa(f.args)); assert.notEqual(f.state().status, 'verified');
  }
  const f = fixture(); let count = 0; f.args.inspect = async () => ({ ...baseline(), securityHash: ++count > 2 ? 'changed' : baseline().securityHash });
  await assert.rejects(rotateQa(f.args), /GRANTS_CHANGED/); assert.ok(!f.calls.includes('publish'));
});

test('native private store identity is explicit, verified and cannot mix plaintext or other branch sources', async () => {
  const f = fixture(); await rotateQa(f.args);
  const env = { OLLAMA_QA_CREDENTIAL_FILE: 'tmp/qa-secrets/credentials.dpapi.json' };
  const result = await existingQaEnvironment(env, false, { loadStore: async () => f.state() });
  assert.equal(result.OLLAMA_QA_BRANCH_ID, QA.branch); assert.ok(result.OLLAMA_QA_APP_PASSWORD === f.passwords.everwell_app);
  await assert.rejects(existingQaEnvironment({ ...env, OLLAMA_QA_APP_PASSWORD: secret() }));
  await assert.rejects(existingQaEnvironment(env, false, { loadStore: async () => ({ ...f.state(), status: 'rotating' }) }));
  assert.throws(() => credentialPath('.', '../outside.json')); assert.throws(() => parsePrivateEnv('TEST_DATABASE_URL=a\nTEST_DATABASE_URL=b\n'));
});

test('API client restricts reset identities, rejects redirects/errors without echoing bodies and rejects foreign operations', async () => {
  const requests = [], credential = secret();
  const adapter = await createQaNeon(QA, {}, { tokenProvider: async () => credential, fetchImpl: async (url, options) => { requests.push({ url, method: options.method, redirect: options.redirect }); return { ok: false }; } });
  await assert.rejects(adapter.reset('unapproved'), /QA_ROLE_REJECTED/); assert.equal(requests.length, 0);
  await assert.rejects(adapter.reset('everwell_app'), e => e.message === 'QA_API_REQUEST_REJECTED'); assert.equal(requests[0].redirect, 'error');
  await assert.rejects(adapter.wait([{ id: 'foreign', project_id: 'other', branch_id: QA.branch }]), /IDENTITY_REJECTED/);
  assert.ok(!JSON.stringify(requests).includes(credential));
});

test('operation polling permits only returned project sync dependencies anchored to the verified QA catalog operation', async () => {
  const endpoint = { id: 'verified-qa-endpoint', branch_id: QA.branch, type: 'read_write', host: 'qa.example.invalid' };
  const catalog = { id: 'catalog', project_id: QA.project, branch_id: QA.branch, endpoint_id: endpoint.id, action: 'update_catalog', status: 'finished' };
  const sync = { id: 'sync', project_id: QA.project, action: 'epc_sync', status: 'finished' };
  const calls = [];
  const adapter = await createQaNeon(QA, { host: endpoint.host }, { tokenProvider: async () => secret(), fetchImpl: async (url, options) => {
    assert.equal(options.method, 'GET'); calls.push(url);
    const body = url.endsWith('/endpoints') ? { endpoints: [endpoint] } : url.endsWith('/roles') ? { roles: QA_ROLES.map(name => ({ name, authentication_method: 'password' })) }
      : url.includes('/operations/') ? { operation: url.endsWith('/catalog') ? catalog : sync }
      : { branch: { id: QA.branch, project_id: QA.project, name: QA.name, default: false, primary: false } };
    return { ok: true, json: async () => body };
  } });
  await adapter.revalidate(); await adapter.wait([catalog, sync]);
  assert.equal(calls.filter(url => url.includes('/operations/')).length, 2);
  for (const operations of [[sync], [catalog, { ...sync, branch_id: 'foreign' }], [catalog, { ...sync, action: 'unknown' }], [catalog, { ...sync, project_id: 'foreign' }], [{ ...catalog, endpoint_id: 'foreign' }, sync], [catalog, sync, sync]]) {
    await assert.rejects(adapter.wait(operations), /IDENTITY_REJECTED/);
  }
});

test('report redaction includes explicit DPAPI source values and never reads test-source credentials', async () => {
  const value = secret();
  const values = await privateValues({ env: { OLLAMA_QA_CREDENTIAL_FILE: 'private-pointer' }, readFileImpl: async () => Buffer.from(''), loadQa: async () => ({ OLLAMA_QA_APP_PASSWORD: value }) });
  assert.ok(values.includes(value));
});

test('native fixture writes require separate explicit identity, store and approval before any connection', async () => {
  const flags = [`--project=${QA.project}`, `--branch=${QA.branch}`, `--database=${QA.database}`, '--credential-file=tmp/qa-secrets/credentials.dpapi.json'];
  assert.throws(() => nativeArguments(flags));
  assert.equal(nativeArguments([...flags, '--approve-native-fixture-writes']).branch, QA.branch);
  assert.throws(() => nativeArguments([...flags, '--approve-native-fixture-writes', '--approve-native-fixture-writes']));
  let accessed = false;
  await assert.rejects(runQaNative({ identity: QA, approved: false, revalidate: async () => { accessed = true; } }), /APPROVAL_REQUIRED/);
  assert.equal(accessed, false);
});

test('pending operations and publication failures preserve encrypted recovery state without repeat resets', async () => {
  const f = fixture(); f.args.provider.wait = async () => { throw Error('operation still pending'); };
  await assert.rejects(rotateQa(f.args)); assert.equal(f.state().roles.everwell_app.phase, 'pending');
  f.args.provider.wait = async () => {}; await rotateQa(f.args);
  assert.equal(f.calls.filter(c => c === 'everwell_app').length, 1);
});

test('unexpected PostgreSQL socket errors are contained without dumping driver/private configuration', () => {
  const client = newQaClient({ host: 'unused.example.invalid' }, { role: 'everwell_app', password: secret() });
  client.emit('error', new Error('synthetic transport failure'));
  assert.equal(client.qaTransportFailed, true);
});

test('Windows DPAPI store roundtrips synthetic credentials with owner-only ACL and no plaintext at rest', { skip: process.platform !== 'win32', timeout: 90000 }, async () => {
  const root = resolve('tmp', 'qa-rotation-local-' + randomUUID()); await fs.mkdir(resolve(root, 'tmp'), { recursive: true });
  await fs.mkdir(resolve(root, 'tmp/e2e'), { recursive: true });
  const original = Buffer.from(JSON.stringify({ target: QA, reuseExistingTestCredentials: true, fixtureMarker: 'preserve' }));
  await fs.writeFile(resolve(root, 'tmp/e2e/qa.local.json'), original);
  const config = publication(root), store = await createPrivateStore(root, { publicationPreflight: config.preflight }), f = fixture();
  try {
    await store.preflight(); await rotateQa({ ...f.args, store: { ...store, preflight: async () => {} }, publish: config.publish });
    const bytes = await fs.readFile(store.file, 'utf8'); assert.ok(Object.values(f.passwords).every(p => !bytes.includes(p)));
    const loaded = await readQaCredentialStore(root, 'tmp/qa-secrets/credentials.dpapi.json'); assert.ok(loaded.roles.everwell_app.password === f.passwords.everwell_app);
    assert.ok((await fs.readFile(resolve(root, 'tmp/e2e/qa.local.json'))).equals(original));
    const published = JSON.parse(await fs.readFile(resolve(root, 'tmp/qa-secrets/browser.qa.json')));
    assert.equal(published.fixtureMarker, 'preserve'); assert.equal(published.reuseExistingTestCredentials, false);
    assert.equal(published.credentialFile, 'tmp/qa-secrets/credentials.dpapi.json');
  } finally { await store.close(); await fs.rm(root, { recursive: true, force: true }); }
});
