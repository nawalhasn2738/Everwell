import { randomBytes } from 'node:crypto';

// Call before opening a pool. Native setup remains opt-in through a disposable
// TEST_DATABASE_URL and separate explicit test-only passwords. Embedded tests
// never borrow any environment credential. Values stay in this test process.
export function databaseTestCredentials(env = process.env) {
  if (!env.TEST_DATABASE_URL) {
    return { everwell_app: randomBytes(32).toString('hex'), everwell_worker: randomBytes(32).toString('hex') };
  }
  const app = env.TEST_APP_DATABASE_PASSWORD, worker = env.TEST_WORKER_DATABASE_PASSWORD;
  if ([app, worker].some(value => typeof value !== 'string' || value.trim().length < 16) || app === worker) {
    throw new Error('Native test setup requires independent explicit TEST_APP_DATABASE_PASSWORD and TEST_WORKER_DATABASE_PASSWORD credentials.');
  }
  return { everwell_app: app, everwell_worker: worker };
}
