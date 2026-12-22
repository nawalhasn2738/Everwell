import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { sanitizeRun } from './lib/e2e-report-privacy.mjs';
import { randomBytes } from 'node:crypto';

if (process.env.E2E_LOCAL_QA === '1') {
  // Process-local synthetic credentials; never inherit hosted test credentials.
  process.env.E2E_LOCAL_TOKEN = randomBytes(32).toString('hex');
  process.env.E2E_LOCAL_PASSWORD = randomBytes(32).toString('base64url');
}

process.env.E2E_RUN_ID ||= `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`;
if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(process.env.E2E_RUN_ID)) throw Error('E2E_RUN_ID must be a unique filename-safe run name');
const root = resolve('tmp/e2e-artifacts', process.env.E2E_RUN_ID);
const child = spawn(process.execPath, [resolve('node_modules/playwright/cli.js'), 'test', ...process.argv.slice(2)], { stdio: 'inherit', windowsHide: true, env: process.env });
child.on('error', () => { console.error('Playwright test process could not start'); process.exitCode = 1; });
child.on('close', async code => {
  try { await sanitizeRun(root); process.exitCode = code ?? 1; }
  catch { console.error('Browser report privacy verification failed; do not share generated artifacts'); process.exitCode = 1; }
});
