import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { randomBytes } from 'node:crypto';
import { artifactDirectory, redactArtifactData, privateValues } from '../scripts/lib/e2e-report-privacy.mjs';

const secret = 'fake-privacy-regression-secret';
test('browser HTML embedded steps redact private fill values without changing results or assets', () => {
  const image = new Uint8Array([1, 2, 3]);
  const zip = zipSync({ 'result.json': strToU8(JSON.stringify({ status: 'passed', steps: [{ title: `Fill "${secret}"` }] })), 'shot.png': image });
  const html = `<html><script>const report="data:application/zip;base64,${Buffer.from(zip).toString('base64')}";</script></html>`;
  const safe = redactArtifactData(strToU8(html), [secret]); assert.equal(safe.changed, true);
  const encoded = strFromU8(safe.data).match(/base64,([A-Za-z0-9+/=]+)/)[1];
  const files = unzipSync(Buffer.from(encoded, 'base64'));
  const result = JSON.parse(strFromU8(files['result.json']));
  assert.equal(result.status, 'passed'); assert.match(result.steps[0].title, /\[REDACTED\]/); assert.ok(!strFromU8(files['result.json']).includes(secret));
  assert.deepEqual(files['shot.png'], image);
  assert.equal(redactArtifactData(safe.data, [secret]).changed, false);
});

test('browser JSON attachments and raw ZIP actions redact encoded private values', () => {
  const json = strToU8(JSON.stringify({ status: 'failed', attachments: [{ contentType: 'application/json', body: Buffer.from(JSON.stringify({ value: secret })).toString('base64') }] }));
  const safe = JSON.parse(strFromU8(redactArtifactData(json, [secret]).data));
  assert.equal(safe.status, 'failed'); assert.ok(!Buffer.from(safe.attachments[0].body, 'base64').toString().includes(secret));
  const zip = zipSync({ 'action.trace': strToU8(`Fill ${encodeURIComponent(secret)}`) });
  assert.ok(!strFromU8(unzipSync(redactArtifactData(zip, [secret]).data)['action.trace']).includes(secret));
});

test('browser privacy processing refuses paths outside generated run directories', () => {
  for (const path of ['.', 'src', 'tmp/e2e-artifacts', 'tmp/e2e-artifacts/../../src']) assert.throws(() => artifactDirectory(path));
  assert.ok(artifactDirectory('tmp/e2e-artifacts/owned-run').endsWith('owned-run'));
});

test('report redaction reads only private configuration and explicit historical values, never test sources', async () => {
  const app = randomBytes(32).toString('hex'), worker = randomBytes(32).toString('hex'), historical = randomBytes(32).toString('hex');
  const reads = [];
  const values = await privateValues({ env: { DOTENV_CONFIG_PATH: 'private-placeholder', OLLAMA_QA_WORKER_PASSWORD: worker, E2E_REPORT_REDACTION_VALUES: JSON.stringify([historical]) },
    readFileImpl: async file => { reads.push(file); return Buffer.from(`OLLAMA_QA_APP_PASSWORD=${app}\n`); } });
  assert.deepEqual(reads, ['private-placeholder']);
  assert.ok([app, worker, historical].every(value => values.includes(value)));
  const safe = strFromU8(redactArtifactData(strToU8(JSON.stringify({ app, worker, historical })), values).data);
  assert.ok([app, worker, historical].every(value => !safe.includes(value)));
});

test('malformed historical redaction configuration fails closed without echoing its contents', async () => {
  for (const input of ['not-json', '{}', '["short"]']) {
    await assert.rejects(privateValues({ env: { E2E_REPORT_REDACTION_VALUES: input }, readFileImpl: async () => Buffer.from('') }), error => error.message === 'Invalid private report redaction configuration');
  }
});
