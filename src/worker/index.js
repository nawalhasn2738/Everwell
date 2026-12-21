import { setTimeout } from 'node:timers/promises';
import { readConfig } from '../config.js';
import { createPool, assertRuntimeRole } from '../db.js';
import { logger } from '../logger.js';
import { processNextJob } from './queue.js';

const config = readConfig();
if (process.env.APP_DATABASE_URL && !process.env.WORKER_DATABASE_URL) throw new Error('WORKER_DATABASE_URL is required when a separate application connection is configured');
const pool = createPool(process.env.WORKER_DATABASE_URL || config.databaseUrl);
pool.on('error', err => logger.error({ err }, 'Worker database pool error'));
await assertRuntimeRole(pool);
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { stopping = true; });
logger.info('Worker started');
try {
  while (!stopping) {
    try { if (!await processNextJob(pool)) await setTimeout(1000); }
    catch (error) { logger.error({ err: error }, 'Job processing failed; lease will allow retry'); await setTimeout(2000); }
  }
} finally { await pool.end(); }
