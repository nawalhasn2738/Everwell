import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { QA, requireQaIdentity, qaConnection, qaError } from './lib/qa-identity.js';
import { parsePrivateEnv, readQaCredentialStore } from './lib/qa-private-store.js';
import { createQaNeon } from './lib/qa-neon.js';
import { runQaNative } from './lib/qa-native-checks.js';

export function nativeArguments(args) {
  const values = {}, keys = new Set(['project', 'branch', 'database', 'credential-file', 'approve-native-fixture-writes']);
  for (const arg of args) {
    const m = /^--([a-z-]+)(?:=([^\s]+))?$/.exec(arg);
    if (!m || !keys.has(m[1]) || Object.hasOwn(values, m[1])) throw qaError('NATIVE_ARGUMENTS_REJECTED');
    values[m[1]] = m[2] ?? true;
  }
  requireQaIdentity(values);
  if (values['approve-native-fixture-writes'] !== true || values['credential-file'] !== 'tmp/qa-secrets/credentials.dpapi.json') throw qaError('NATIVE_EXPLICIT_APPROVAL_AND_STORE_REQUIRED');
  return values;
}
export async function main(args) {
  try {
    const values = nativeArguments(args), env = parsePrivateEnv(await fs.readFile('.env', 'utf8'));
    if (process.env.TEST_DATABASE_URL && process.env.TEST_DATABASE_URL !== env.TEST_DATABASE_URL) throw qaError('QA_CONNECTION_SOURCE_CONFLICT');
    const connection = qaConnection(values, env.TEST_DATABASE_URL, env.DATABASE_URL_UNPOOLED || env.DATABASE_URL);
    const state = await readQaCredentialStore(resolve('.'), values['credential-file']);
    const adapter = await createQaNeon(values, connection);
    const result = await runQaNative({ identity: values, approved: true, connection, state, revalidate: adapter.revalidate, progress: event => console.log(JSON.stringify(event)) });
    console.log(JSON.stringify(result));
  } catch (error) { console.error(JSON.stringify({ status: 'blocked', target: { ...QA }, code: error.safeCode || 'QA_NATIVE_FAILED', recordsRetained: true })); process.exitCode = 1; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
