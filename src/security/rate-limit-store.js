import { createHmac } from 'node:crypto';

export function postgresRateLimitStore(pool, secret, scope) {
  if (!['login', 'upload', 'upload-completion'].includes(scope) || typeof secret !== 'string' || secret.length < 32) throw Error('Shared rate limiter configuration required');
  return { localKeys: false,
    init(options) { if (options.windowMs !== 900000) throw Error('Unsupported shared rate limit window'); },
    async increment(key) {
      const digest = createHmac('sha256', secret).update(scope + '\0' + key).digest('hex');
      const row = (await pool.query('SELECT * FROM consume_rate_limit($1,$2)', [digest, 900000])).rows[0];
      if (!row || !Number.isSafeInteger(row.total_hits) || row.total_hits < 1 || !Number.isFinite(new Date(row.reset_at).getTime())) throw Error('Shared rate limiter unavailable');
      return { totalHits: row.total_hits, resetTime: new Date(row.reset_at) };
    },
    async decrement() { throw Error('Successful/failed request skipping is not enabled'); },
    async resetKey() { throw Error('Manual rate-limit resets are not exposed'); },
  };
}
