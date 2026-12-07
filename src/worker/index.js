import { setTimeout } from 'node:timers/promises';
import { readConfig } from '../config.js';
import { createPool, assertRuntimeRole } from '../db.js';
import { logger } from '../logger.js';
import { processNextJob } from './queue.js';

const pool = createPool(readConfig().databaseUrl);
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
