import fs from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { requireQaIdentity, qaConnection, qaError } from './lib/qa-identity.js';
import { rotateQa } from './lib/qa-rotation.js';
import { createQaNeon, inspectQa, authenticateQa } from './lib/qa-neon.js';
import { createPrivateStore, parsePrivateEnv, publication } from './lib/qa-private-store.js';

export function rotationArguments(args) {
  const allowed = new Set(['project', 'branch', 'database', 'preflight', 'approve-reset-two-qa-roles']);
  const values = {};
  for (const arg of args) {
    const match = /^--([a-z-]+)(?:=([^\s]+))?$/.exec(arg);
    if (!match || !allowed.has(match[1]) || Object.hasOwn(values, match[1])) throw qaError('ROTATION_ARGUMENTS_REJECTED');
    values[match[1]] = match[2] ?? true;
  }
  const identity = requireQaIdentity(values);
  if ((values.preflight === true) === (values['approve-reset-two-qa-roles'] === true)) throw qaError('ROTATION_MODE_REQUIRED');
  return { identity, approved: values['approve-reset-two-qa-roles'] === true };
}
export async function main(args) {
  let store;
  try {
    const { identity, approved } = rotationArguments(args), root = resolve('.');
    const fileEnv = parsePrivateEnv(await fs.readFile(resolve(root, '.env'), 'utf8'));
    // Reject target ambiguity rather than silently overriding private metadata.
    if (process.env.TEST_DATABASE_URL && process.env.TEST_DATABASE_URL !== fileEnv.TEST_DATABASE_URL) throw qaError('QA_CONNECTION_SOURCE_CONFLICT');
    const connection = qaConnection(identity, fileEnv.TEST_DATABASE_URL, fileEnv.DATABASE_URL_UNPOOLED || fileEnv.DATABASE_URL);
    const adapter = await createQaNeon(identity, connection);
    await adapter.revalidate();
    if (!approved) {
      const baseline = await inspectQa(connection);
      console.log(JSON.stringify({ status: 'read-only-preflight-passed', ...baseline, passwordsReset: false }));
      return;
    }
    const config = publication(root);
    store = await createPrivateStore(root, { publicationPreflight: config.preflight });
    const result = await rotateQa({ identity, approved, store, provider: adapter, revalidate: adapter.revalidate,
      inspect: () => inspectQa(connection), authenticate: (role, password) => authenticateQa(connection, role, password), publish: config.publish,
      progress: event => console.log(JSON.stringify(event)) });
    console.log(JSON.stringify(result));
  } catch (error) {
    // Never serialize SDK/HTTP/SQL errors, stack, args, URLs or response bodies.
    console.error(JSON.stringify({ status: 'blocked', code: error.safeCode || 'QA_ROTATION_FAILED', recovery: 'Keep QA consumers offline; do not repeat an uncertain reset or restore exposed credentials.' }));
    process.exitCode = 1;
  } finally { if (store) await store.close().catch(() => { console.error('QA private-store lock requires owner inspection.'); process.exitCode = 1; }); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
