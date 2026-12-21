import { test as base, expect } from '@playwright/test';
import { login } from './auth.mjs';
import { qaEnvironment, closeQaPools } from './environment.mjs';

const safePath = value => { try { return new URL(value).pathname; } catch { return ''; } };
export const test = base.extend({
  roleContexts: [async ({ browser }, use, workerInfo) => {
    const contexts = new Map();
    await use(async (role = 'admin', foreign = false) => {
      const key = `${role}:${foreign}`;
      if (!contexts.has(key)) {
        const context = await browser.newContext({ baseURL: 'http://127.0.0.1:3107', viewport: workerInfo.project.use.viewport,
          isMobile: workerInfo.project.use.isMobile, hasTouch: workerInfo.project.use.hasTouch, acceptDownloads: true });
        const page = await context.newPage();
        await login(page, role, foreign); await page.close(); contexts.set(key, context);
      }
      return contexts.get(key);
    });
    for (const context of contexts.values()) await context.close();
    await closeQaPools();
  }, { scope: 'worker' }],
  adminPage: async ({ roleContexts }, use) => { const page = await (await roleContexts()).newPage(); await use(page); await page.close(); },
  viewerPage: async ({ roleContexts }, use) => { const page = await (await roleContexts('viewer')).newPage(); await use(page); await page.close(); },
  foreignPage: async ({ roleContexts }, use) => { const page = await (await roleContexts('admin', true)).newPage(); await use(page); await page.close(); },
  qa: async ({}, use, testInfo) => {
    const monitored = [], allowed = [], downloads = new Set();
    const qaEnv = await qaEnvironment();
    const secrets = Object.entries(qaEnv.env).filter(([key, value]) => /PASSWORD|SECRET|TOKEN|API_KEY|DATABASE_URL/.test(key) && typeof value === 'string' && value.length >= 8).map(([, value]) => value);
    const redact = text => { let out = String(text); for (const value of secrets) out = out.replaceAll(value, '[REDACTED]'); return out.replace(/[a-f0-9]{64}/g, '[FORM-VALUE-REDACTED]').replace(/(?:postgres(?:ql)?:\/\/)[^\s"<>]+/gi, '[DATABASE-URL-REDACTED]'); };
    const api = {
      allowHttp: (status, pathname) => allowed.push({ status, pathname }),
      allowDownload: pathname => downloads.add(pathname),
      async monitor(page) {
        const events = { consoleErrors: [], pageErrors: [], failedRequests: [], httpErrors: [] };
        page.on('console', message => { if (message.type() === 'error') events.consoleErrors.push({ path: safePath(message.location().url), text: redact(message.text()) }); });
        page.on('pageerror', error => events.pageErrors.push(redact(error.message)));
        page.on('requestfailed', request => events.failedRequests.push({ path: safePath(request.url()), reason: redact(request.failure()?.errorText) }));
        page.on('response', response => { if (response.status() >= 400) events.httpErrors.push({ status: response.status(), path: safePath(response.url()) }); });
        // Credentials are entered by worker authentication before this starts.
        // No DOM/network snapshots: hidden form/session values stay out of traces.
        await page.context().tracing.start({ screenshots: true, snapshots: false, sources: false });
        monitored.push({ page, events });
      },
    };
    await use(api);
    for (let i = 0; i < monitored.length; i++) {
      const { page, events } = monitored[i];
      const expected = event => allowed.some(a => a.status === event.status && a.pathname === event.path);
      const unexpected = {
        pageErrors: events.pageErrors,
        httpErrors: events.httpErrors.filter(event => !expected(event)),
        consoleErrors: events.consoleErrors.filter(event => !(event.text.includes('Failed to load resource') && allowed.some(a => a.pathname === event.path))),
        failedRequests: events.failedRequests.filter(event => !(downloads.has(event.path) && event.reason.includes('ERR_ABORTED'))),
      };
      await testInfo.attach(`browser-observations-${i}`, { body: JSON.stringify({ events, expectedHttpErrors: allowed, unexpected }, null, 2), contentType: 'application/json' });
      const hasErrors = Object.values(unexpected).some(items => items.length);
      if (testInfo.status !== testInfo.expectedStatus || hasErrors) {
        const trace = testInfo.outputPath(`trace-${i}.zip`);
        await page.context().tracing.stop({ path: trace });
        await testInfo.attach('trace', { path: trace, contentType: 'application/zip' });
        if (!page.isClosed()) await page.screenshot({ path: testInfo.outputPath(`failure-${i}.png`), fullPage: true, mask: [page.locator('input[type=password]')] });
      } else await page.context().tracing.stop();
      expect(unexpected, 'Unexpected browser console, runtime or network failures').toEqual({ pageErrors: [], httpErrors: [], consoleErrors: [], failedRequests: [] });
    }
  },
});
export { expect };
