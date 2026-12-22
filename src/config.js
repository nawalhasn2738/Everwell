import 'dotenv/config';
import { ingestionConfig } from './ingestion/config.js';
import { analysisConfig } from './analysis/config.js';
import { loadPlaybook } from './recommendations/playbook.js';
import { productionConfiguration, directHost } from './production.js';

export function readConfig(env = process.env) {
  const production = env.NODE_ENV === 'production' ? productionConfiguration(env) : null;
  if (!production && !env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    throw new Error('SESSION_SECRET must contain at least 32 characters');
  }
  if (env.NEON_BRANCH_ID && env.DATABASE_URL_UNPOOLED) {
    const target = new URL(env.DATABASE_URL_UNPOOLED);
    for (const key of ['APP_DATABASE_URL', 'WORKER_DATABASE_URL']) if (env[key]) {
      const runtime = new URL(env[key]);
      if (directHost(runtime.hostname) !== directHost(target.hostname) || runtime.pathname !== target.pathname || runtime.port !== target.port) throw new Error(`${key} does not match the active Neon branch/database. Reconfigure restricted runtime connections before starting.`);
    }
  }
  return {
    databaseUrl: production?.databaseUrl || env.APP_DATABASE_URL || env.DATABASE_URL,
    productionIdentity: production,
    sessionSecret: env.SESSION_SECRET,
    production: env.NODE_ENV === 'production',
    cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production',
    trustProxy: env.TRUST_PROXY === 'true' ? 1 : false,
    port: Number(env.PORT || 3000),
    logLevel: env.LOG_LEVEL || 'info',
    ingestion: ingestionConfig(env),
    uploadDir: env.UPLOAD_DIR || './uploads',
    neon: {
      branchId: env.NEON_BRANCH_ID || null,
      authBaseUrl: env.NEON_AUTH_BASE_URL || null,
      origin: env.APP_ORIGIN || 'http://localhost:3000',
      functionUrl: env.NEON_FUNCTION_URL || null,
      gatewayBaseUrl: env.NEON_AI_GATEWAY_BASE_URL || null,
      gatewayToken: env.NEON_AI_GATEWAY_TOKEN || null,
      realtimeUrl: env.NEON_REALTIME_URL || null,
      realtimeSecret: env.NEON_REALTIME_SECRET || null,
      storage: env.UPLOAD_STORAGE === 'neon' ? {
        endpoint: env.AWS_ENDPOINT_URL_S3, region: env.AWS_REGION,
        accessKeyId: env.AWS_ACCESS_KEY_ID, secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        bucket: env.NEON_UPLOAD_BUCKET || 'uploads', maxFileBytes: ingestionConfig(env).maxFileBytes,
      } : null,
    },
    analysis: analysisConfig(env),
    playbook: loadPlaybook(env),
  };
}
