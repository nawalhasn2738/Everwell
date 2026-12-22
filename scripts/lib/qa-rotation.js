import { createHash } from 'node:crypto';
import { QA, QA_ROLES, qaError, requireQaIdentity } from './qa-identity.js';

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function checkBaseline(baseline) {
  requireQaIdentity(baseline.target);
  if (!baseline.identity?.readOnly || baseline.identity.database !== QA.database || baseline.identity.recovery || !/^18\./.test(baseline.identity.version)) throw qaError('QA_DATABASE_BASELINE_REJECTED');
  if (baseline.roles?.length !== 2 || !QA_ROLES.every(name => baseline.roles.some(r => r.rolname === name && r.rolcanlogin && r.unexpired && !r.rolsuper && !r.rolbypassrls && !r.rolcreatedb && !r.rolcreaterole && !r.rolreplication))) throw qaError('QA_ROLE_BASELINE_REJECTED');
  if (baseline.ancestors?.length || baseline.pendingJobs || baseline.activeRoleSessions) throw qaError('QA_NOT_EXCLUSIVE_OR_UNEXPECTED_MEMBERSHIP');
}
export function validateNewPassword(value, others = []) {
  // Provider generates each password independently. Never invent a local test
  // default or put a plaintext password into SQL to work around a weak result.
  if (typeof value !== 'string' || value.length < 16 || value.length > 512 || /\s|test.*password|password.*test/i.test(value) || others.includes(value)) throw qaError('PROVIDER_PASSWORD_POLICY_REJECTED');
}
export async function rotateQa({ identity, approved, revalidate, inspect, provider, store, publish, authenticate, progress = () => {} }) {
  requireQaIdentity(identity);
  if (approved !== true) throw qaError('ROTATION_APPROVAL_REQUIRED');
  await store.preflight(); // ACLs, encryption and publication prerequisites BEFORE a reset.
  await revalidate();
  let state = await store.load();
  const before = await inspect(); checkBaseline(before);
  if (state) {
    requireQaIdentity(state.target);
    if (!['rotating', 'verified'].includes(state.status) || state.baseline.securityHash !== before.securityHash) throw qaError('RECOVERY_BASELINE_MISMATCH');
  } else {
    state = { version: 1, target: { ...QA }, status: 'rotating', baseline: before, roles: {}, startedAt: new Date().toISOString() };
    await store.save(state);
  }
  for (const role of QA_ROLES) {
    const entry = state.roles[role];
    if (entry?.phase === 'requesting' || entry?.phase === 'uncertain') throw qaError('UNCERTAIN_RESET_MANUAL_RECOVERY_REQUIRED');
    if (!entry) {
      await revalidate();
      const current = await inspect(); checkBaseline(current);
      if (current.securityHash !== state.baseline.securityHash) throw qaError('ROLE_GRANTS_CHANGED_BEFORE_RESET');
      state.roles[role] = { phase: 'requesting' }; await store.save(state);
      progress({ phase: 'reset-request', role });
      let response;
      try { response = await provider.reset(role); }
      catch { state.roles[role].phase = 'uncertain'; await store.save(state); throw qaError('UNCERTAIN_RESET_MANUAL_RECOVERY_REQUIRED'); }
      // Durably encrypt the returned secret immediately, even if a later policy
      // or operation check fails. Do not lose it or issue a second blind reset.
      state.roles[role] = { phase: 'pending', password: response.password, operations: response.operations };
      await store.save(state);
    }
    const saved = state.roles[role];
    validateNewPassword(saved.password, QA_ROLES.filter(r => r !== role).map(r => state.roles[r]?.password).filter(Boolean));
    if (saved.phase === 'pending') {
      await provider.wait(saved.operations);
      saved.phase = 'applied'; await store.save(state);
    }
    await revalidate();
    await authenticate(role, saved.password);
    saved.phase = 'authenticated'; await store.save(state);
    progress({ phase: 'fresh-authentication-passed', role });
  }
  const after = await inspect(); checkBaseline(after);
  if (after.securityHash !== state.baseline.securityHash) throw qaError('ROLE_GRANTS_CHANGED_AFTER_RESET');
  await publish(state);
  // Recheck identities after publication. No fixture writes or user sessions.
  for (const role of QA_ROLES) await authenticate(role, state.roles[role].password);
  const final = await inspect(); checkBaseline(final);
  if (final.securityHash !== state.baseline.securityHash) throw qaError('FINAL_SECURITY_BASELINE_MISMATCH');
  state.status = 'verified'; state.verifiedAt = new Date().toISOString(); await store.save(state);
  return { status: 'verified', target: { ...QA }, roles: [...QA_ROLES], privilegesUnchanged: true, securityHash: final.securityHash, oldPasswordAuthentication: 'not-probed', credentialsStored: 'DPAPI CurrentUser; ignored private QA store' };
}
