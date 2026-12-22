import { readConfig } from '../config.js';
import { createPool, assertRuntimeRole } from '../db.js';
import { logger } from '../logger.js';
import { processNextJob } from './queue.js';
import { productionPool, assertProductionDatabase } from '../production.js';
import { createAnalysisProvider } from '../analysis/provider.js';
import { analysisError } from '../analysis/util.js';
import { runWorker, workerHealth, verifyLocalModels } from './runtime.js';
import { createNeonUploadStore } from '../neon/storage.js';
import { cleanupPendingUploads } from '../services/direct-uploads.js';

const config = readConfig({ ...process.env, EVERWELL_PROCESS_ROLE: 'worker' });
if (process.env.APP_DATABASE_URL && !process.env.WORKER_DATABASE_URL) throw new Error('WORKER_DATABASE_URL is required when a separate application connection is configured');
const pool = config.productionIdentity ? productionPool(config.productionIdentity) : createPool(process.env.WORKER_DATABASE_URL || config.databaseUrl);
pool.on('error', err => logger.error({ err }, 'Worker database pool error'));
const controller = new AbortController(), state = { ready: false, stopping: false, lastActivity: Date.now() };
const stop = () => { state.stopping = true; controller.abort(); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
let health;
try {
  await assertRuntimeRole(pool);
  if (config.productionIdentity) await assertProductionDatabase(pool, config.productionIdentity);
  if (config.analysis.provider === 'ollama') await verifyLocalModels(config.analysis);
  const storage = config.neon?.storage ? createNeonUploadStore(config.neon.storage) : null;
  if (config.production || process.env.WORKER_HEALTH_PORT) health = await workerHealth(state, Number(process.env.WORKER_HEALTH_PORT || 3108));
  state.ready = true; logger.info('Worker started');
  await runWorker({ pool, signal: controller.signal, state,
    reportError: error => logger.error({ err: error }, 'Worker operation failed; fenced lease permits recovery'),
    maintenance: storage ? () => cleanupPendingUploads(pool, storage) : undefined,
    processJob: (database, options) => processNextJob(database, { ...options, providerFactory: (params, context) => {
      if (config.production && params.provider !== 'ollama') throw analysisError('Production worker requires local Ollama', { status: 503 });
      return createAnalysisProvider(params, context);
    } }),
  });
} finally {
  state.ready = false;
  for (const signal of ['SIGINT', 'SIGTERM']) process.removeListener(signal, stop);
  if (health) await new Promise(resolve => health.close(resolve));
  await pool.end(); logger.info('Worker stopped');
}
