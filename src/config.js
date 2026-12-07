import 'dotenv/config';
import { ingestionConfig } from './ingestion/config.js';
import { analysisConfig } from './analysis/config.js';
import { loadPlaybook } from './recommendations/playbook.js';

export function readConfig(env = process.env) {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    throw new Error('SESSION_SECRET must contain at least 32 characters');
  }
  return {
    databaseUrl: env.DATABASE_URL,
    sessionSecret: env.SESSION_SECRET,
    production: env.NODE_ENV === 'production',
    cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production',
    trustProxy: env.TRUST_PROXY === 'true' ? 1 : false,
    port: Number(env.PORT || 3000),
    logLevel: env.LOG_LEVEL || 'info',
    ingestion: ingestionConfig(env),
    uploadDir: env.UPLOAD_DIR || './uploads',
    analysis: analysisConfig(env),
    playbook: loadPlaybook(env),
  };
}
