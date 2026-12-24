import type { Redis } from "ioredis";
import { ApiError } from "./errors.js";

/*
 * Two kinds of rate limit are used together:
 *
 * - Fixed window (@fastify/rate-limit): a counter that resets every minute. It is the broad
 *   guard on each address. It lets up to twice the limit through across a reset.
 * - Sliding window (here): for the tighter limits, where that burst matters. The last
 *   window's count fades out as the current one goes on, so a reset frees nothing at once.
 */

// One hash per key holds a count for this window and the one before. Refused requests are not
// counted, so a client that keeps trying still recovers. Returns 0, or the wait in ms.
const SCRIPT = `
local window, max = tonumber(ARGV[1]), tonumber(ARGV[2])
local time = redis.call('TIME')
local now = time[1] * 1000 + math.floor(time[2] / 1000)
local slot = math.floor(now / window)
local elapsed = now % window
local current = tonumber(redis.call('HGET', KEYS[1], slot)) or 0
local previous = tonumber(redis.call('HGET', KEYS[1], slot - 1)) or 0

if previous * (1 - elapsed / window) + current + 1 <= max then
  redis.call('HINCRBY', KEYS[1], slot, 1)
  redis.call('HDEL', KEYS[1], slot - 2)
  redis.call('PEXPIRE', KEYS[1], window * 2)
  return 0
end
if current < max then
  return math.ceil(window * (1 - (max - current - 1) / previous) - elapsed)
end
return math.ceil(window - elapsed + window * (1 - (max - 1) / current))
`;

/** Counts a request against `key`, and throws 429 when the last window already holds `max`. */
export function slidingWindow(redis: Redis, namespace: string, windowMs = 60_000) {
  return async (key: string, max: number) => {
    const wait = (await redis.eval(SCRIPT, 1, namespace + key, windowMs, max)) as number;
    if (wait > 0) {
      throw new ApiError(429, "RATE_LIMITED", "Too many requests", Math.ceil(wait / 1000));
    }
  };
}

export type Limit = ReturnType<typeof slidingWindow>;
