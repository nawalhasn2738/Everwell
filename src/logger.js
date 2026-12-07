import pino from 'pino';
import { logError } from './security/errors.js';
export const createLogger = (options = {}, destination) => pino({
  level: process.env.LOG_LEVEL || 'info', ...options,
  serializers: { err: logError },
  redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]', 'req.body', 'body', 'password', 'apiKey', 'secret', 'token', 'databaseUrl'],
}, destination);
export const logger = createLogger();
