import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { readConfig } from './config.js';
import { productionPool, assertProductionDatabase } from './production.js';
import { createApp } from './app.js';
import { logger } from './logger.js';

export async function createWebRuntime({ env = process.env, poolFactory = productionPool, attach = () => {}, appFactory = createApp } = {}) {
  if (env.NODE_ENV !== 'production') throw Error('Vercel runtime requires explicit production configuration');
  const config = readConfig({ ...env, EVERWELL_PROCESS_ROLE: 'app' });
  const pool = poolFactory(config.productionIdentity); attach(pool);
  pool.on('error', () => logger.error('Restricted web database pool unavailable'));
  try {
    await assertProductionDatabase(pool, config.productionIdentity);
    const store = new (connectPgSimple(session))({ pool, tableName: 'sessions', createTableIfMissing: false, pruneSessionInterval: false });
    return { app: appFactory({ config, pool, sessionStore: store }), pool, store };
  } catch { await pool.end(); throw Error('Production runtime startup validation failed'); }
}

export function createVercelHandler({ bootstrap = () => createWebRuntime(), now = Date.now } = {}) {
  let pending, runtime, failedAt = -Infinity;
  const handler = async (req, res) => {
    try {
      if (!pending && now() - failedAt < 30000) throw Error('Startup cooling down');
      pending ||= bootstrap().then(value => { runtime = value; return value; }).catch(() => { pending = null; failedAt = now(); throw Error('Startup unavailable'); });
      const value = await pending; value.app(req, res);
    } catch {
      res.statusCode = 503; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ status: 'unavailable' }));
    }
  };
  handler.close = async () => { if (runtime) { await runtime.store?.close(); await runtime.pool.end(); runtime = null; pending = null; } };
  return handler;
}
