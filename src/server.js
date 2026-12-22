import { readConfig } from './config.js';
import { createPool, assertRuntimeRole } from './db.js';
import { createApp } from './app.js';
import { logger } from './logger.js';
import { productionPool, assertProductionDatabase } from './production.js';

const config = readConfig();
const pool = config.productionIdentity ? productionPool(config.productionIdentity) : createPool(config.databaseUrl);
pool.on('error', err => logger.error({ err }, 'Database pool error'));
await assertRuntimeRole(pool);
if (config.productionIdentity) await assertProductionDatabase(pool, config.productionIdentity);
await pool.query('SELECT 1 FROM schema_migrations LIMIT 1');
const server = createApp({ config, pool }).listen(config.port, () => logger.info({ port: config.port }, 'Everwell listening'));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  const timeout = setTimeout(() => process.exit(1), 10000).unref();
  server.close(async () => { await pool.end(); clearTimeout(timeout); process.exit(0); });
});
