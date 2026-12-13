import { randomUUID } from 'node:crypto';
import { env } from '@cv/helpers/env';
import { logWarn } from '@cv/helpers/log';
import { getRedisClient } from './redis';

const FARO_TEMP_KEY_PREFIX = 'faro:api-key:';
const FARO_TEMP_KEY_TTL_SECONDS = 60 * 60;

const FARO_RATE_LIMIT_PREFIX = 'faro:rate:';
const FARO_RATE_LIMIT_WINDOW_SECONDS = 60;
const FARO_RATE_LIMIT_MAX_REQUESTS = 120;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const buildRedisKey = (key: string) => `${FARO_TEMP_KEY_PREFIX}${key}`;

export const createFaroTempKey = async () => {
  if (!env.FARO_URL) {
    return undefined;
  }

  if (!env.REDIS_URL) {
    return undefined;
  }

  const redis = getRedisClient();
  if (!redis) {
    return undefined;
  }

  const key = randomUUID();
  const redisKey = buildRedisKey(key);
  try {
    await redis.set(redisKey, '1', 'EX', FARO_TEMP_KEY_TTL_SECONDS);
    return key;
  } catch (error) {
    logWarn('faro_temp_key_store_failed', { error });
    return undefined;
  }
};

export const validateFaroTempKey = async (key?: string | null) => {
  if (!key || !UUID_PATTERN.test(key)) {
    return false;
  }

  if (!env.REDIS_URL) {
    return false;
  }

  const redis = getRedisClient();
  if (!redis) {
    return false;
  }

  try {
    const value = await redis.get(buildRedisKey(key));
    return value === '1';
  } catch (error) {
    logWarn('faro_temp_key_read_failed', { error });
    return false;
  }
};

/**
 * Fixed-window rate limit per temporary key. Returns true when the request is allowed.
 * Fails open when Redis is unavailable so telemetry outages don't surface as errors.
 */
export const consumeFaroRateLimit = async (key: string) => {
  const redis = getRedisClient();
  const redisKey = `${FARO_RATE_LIMIT_PREFIX}${key}`;
  try {
    const count = await redis.incr(redisKey);
    if (count === 1) {
      await redis.expire(redisKey, FARO_RATE_LIMIT_WINDOW_SECONDS);
    }
    return count <= FARO_RATE_LIMIT_MAX_REQUESTS;
  } catch (error) {
    logWarn('faro_rate_limit_failed', { error });
    return true;
  }
};
