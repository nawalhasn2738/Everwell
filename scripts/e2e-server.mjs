import { createServer } from 'node:http';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import { qaEnvironment, preflight, closeQaPools } from '../tests/e2e/lib/environment.mjs';
import { createLocalBrowserApplication } from '../tests/e2e/lib/local-database.mjs';

try {
  if (process.env.E2E_LOCAL_QA === '1') {
    const local = await createLocalBrowserApplication();
    const server = createServer((req, res) => { Promise.resolve(local.handler(req, res)).catch(() => { res.writeHead(500); res.end(); }); });
    server.listen(3107, '127.0.0.1', () => console.log('Disposable local PGlite browser fixture ready; no hosted database or live inference'));
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { server.close(async () => { await local.close(); process.exit(0); }); });
  } else {
  const identity = await preflight(), qa = await qaEnvironment();
  const config = readConfig({ ...qa.env, DATABASE_URL: qa.qa.href, DATABASE_URL_UNPOOLED: qa.qa.href,
    APP_DATABASE_URL: qa.appUrl, WORKER_DATABASE_URL: qa.workerUrl, NEON_BRANCH_ID: identity.target.branch,
    NODE_ENV: 'development', COOKIE_SECURE: 'false', UPLOAD_STORAGE: 'local', NEON_AUTH_BASE_URL: '', UPLOAD_DIR: 'tmp/e2e/uploads' });
  const store = new (connectPgSimple(session))({ pool: qa.appPool, tableName: 'sessions', createTableIfMissing: false, pruneSessionInterval: false });
  const app = createApp({ config, pool: qa.appPool, sessionStore: store });
  const server = createServer((req, res) => {
    if (req.url === '/__e2e/identity' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(identity));
    } else app(req, res);
  });
  server.listen(3107, '127.0.0.1', () => console.log('Verified disposable QA application ready on loopback port 3107'));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
    server.close(async () => { await store.close(); await closeQaPools(); process.exit(0); });
  });
  }
} catch { console.error('E2E QA server blocked: explicit configuration, fresh target identity, restricted roles or empty queue verification failed.'); process.exitCode = 1; await closeQaPools(); }
