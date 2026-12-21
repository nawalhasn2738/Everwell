import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

// Preserve previously installed versions; install this framework's Chromium only.
const child = spawn(process.execPath, [resolve('node_modules/playwright/cli.js'), 'install', 'chromium'], {
  stdio: 'inherit', windowsHide: true, env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_GC: '1' },
});
child.on('error', () => { console.error('Playwright browser installation could not start'); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
