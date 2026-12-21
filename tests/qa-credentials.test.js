import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { databaseTestCredentials } from './fixtures/database-credentials.js';
import { existingQaEnvironment } from '../scripts/lib/existing-qa.js';

const secret = () => randomBytes(32).toString('hex');

test('embedded role passwords are independent, fresh, process-local and ignore environment credentials', () => {
  const env = { TEST_APP_DATABASE_PASSWORD: secret(), TEST_WORKER_DATABASE_PASSWORD: secret(), APP_DATABASE_PASSWORD: secret(), WORKER_DATABASE_PASSWORD: secret() };
  const first = databaseTestCredentials(env), second = databaseTestCredentials(env);
  assert.equal(new Set([...Object.values(first), ...Object.values(second)]).size, 4);
  assert.ok(Object.values(first).every(value => /^[a-f0-9]{64}$/.test(value) && !Object.values(env).includes(value)));
});

test('native test setup rejects absent, partial, shared and short credentials before setup', () => {
  const env = { TEST_DATABASE_URL: 'native-target-placeholder', APP_DATABASE_PASSWORD: secret(), WORKER_DATABASE_PASSWORD: secret(), OLLAMA_QA_APP_PASSWORD: secret(), OLLAMA_QA_WORKER_PASSWORD: secret() };
  const shared = secret();
  for (const extra of [{}, { TEST_APP_DATABASE_PASSWORD: secret() }, { TEST_APP_DATABASE_PASSWORD: 'short', TEST_WORKER_DATABASE_PASSWORD: secret() }, { TEST_APP_DATABASE_PASSWORD: shared, TEST_WORKER_DATABASE_PASSWORD: shared }]) {
    assert.throws(() => databaseTestCredentials({ ...env, ...extra }), /independent explicit TEST_APP_DATABASE_PASSWORD/);
  }
});

test('native setup accepts only its explicitly supplied test-only credential pair without mutation', () => {
  const env = Object.freeze({ TEST_DATABASE_URL: 'native-target-placeholder', TEST_APP_DATABASE_PASSWORD: secret(), TEST_WORKER_DATABASE_PASSWORD: secret() });
  const values = databaseTestCredentials(env);
  assert.ok(values.everwell_app === env.TEST_APP_DATABASE_PASSWORD && values.everwell_worker === env.TEST_WORKER_DATABASE_PASSWORD);
});

test('native QA helper cannot borrow production or test-setup credentials or enable legacy reuse', async () => {
  const env = { APP_DATABASE_PASSWORD: secret(), WORKER_DATABASE_PASSWORD: secret(), TEST_APP_DATABASE_PASSWORD: secret(), TEST_WORKER_DATABASE_PASSWORD: secret() };
  await assert.rejects(existingQaEnvironment(env), /Explicit private QA/);
  await assert.rejects(existingQaEnvironment(env, true), /reuse has been removed/);
  assert.equal(Object.keys(env).length, 4);
});

test('native QA requires both independent private credentials and does not invent branch identity', async () => {
  const pair = { OLLAMA_QA_APP_PASSWORD: secret(), OLLAMA_QA_WORKER_PASSWORD: secret() };
  for (const env of [{ OLLAMA_QA_APP_PASSWORD: pair.OLLAMA_QA_APP_PASSWORD }, { ...pair, OLLAMA_QA_WORKER_PASSWORD: 'short' }, { ...pair, OLLAMA_QA_WORKER_PASSWORD: pair.OLLAMA_QA_APP_PASSWORD }]) {
    await assert.rejects(existingQaEnvironment(env), /credentials/);
  }
  const env = Object.freeze(pair), copy = await existingQaEnvironment(env);
  assert.notEqual(copy, env);
  assert.ok(copy.OLLAMA_QA_APP_PASSWORD === pair.OLLAMA_QA_APP_PASSWORD && copy.OLLAMA_QA_WORKER_PASSWORD === pair.OLLAMA_QA_WORKER_PASSWORD);
  assert.equal(copy.OLLAMA_QA_BRANCH_ID, undefined);
});
