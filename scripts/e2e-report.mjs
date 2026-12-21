import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve, sep } from 'node:path';
import { sanitizeRun } from './lib/e2e-report-privacy.mjs';

const latest = JSON.parse(await readFile('tmp/e2e-artifacts/latest.json', 'utf8'));
const path = resolve(latest.report);
if (!path.startsWith(resolve('tmp/e2e-artifacts') + sep)) throw Error('Report path must stay inside generated E2E artifacts');
await sanitizeRun(resolve(path, '..'));
const child = spawn(process.execPath, [resolve('node_modules/playwright/cli.js'), 'show-report', path], { stdio: 'inherit', windowsHide: true });
child.on('error', () => { console.error('Playwright report viewer could not start'); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
