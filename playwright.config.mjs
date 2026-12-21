import { defineConfig } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

process.env.E2E_RUN_ID ||= `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`;
if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(process.env.E2E_RUN_ID)) throw Error('E2E_RUN_ID must be a unique filename-safe run name');
const root = resolve('tmp/e2e-artifacts', process.env.E2E_RUN_ID);
mkdirSync(root, { recursive: true });
writeFileSync('tmp/e2e-artifacts/latest.json', JSON.stringify({ root, report: resolve(root, 'report') }));
const baseURL = 'http://127.0.0.1:3107';

export default defineConfig({
  testDir: './tests/e2e', testMatch: '**/*.spec.mjs',
  outputDir: resolve(root, 'results'), fullyParallel: false, workers: 1,
  forbidOnly: Boolean(process.env.CI), retries: 0, timeout: 90000,
  expect: { timeout: 15000 },
  reporter: [['list'], ['html', { outputFolder: resolve(root, 'report'), open: 'never' }], ['json', { outputFile: resolve(root, 'results.json') }], ['./scripts/e2e-privacy-reporter.mjs', { artifactRoot: root }]],
  use: { baseURL, browserName: 'chromium', acceptDownloads: true, actionTimeout: 15000, navigationTimeout: 30000,
    screenshot: 'only-on-failure', trace: 'off' },
  projects: [
    { name: 'chromium-desktop', use: { viewport: { width: 1440, height: 1000 } } },
    { name: 'chromium-narrow', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: process.env.E2E_BOOTSTRAP_ONLY === '1' ? undefined : {
    command: 'node scripts/e2e-server.mjs', url: `${baseURL}/__e2e/identity`, reuseExistingServer: false,
    timeout: 60000, stdout: 'pipe', stderr: 'pipe',
  },
});
