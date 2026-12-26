import Redis from "ioredis";
import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientKey } from "./rate-limit";
import { getPgPool, isPostgresConfigured } from "./pg-adapter";

/**
 * Atomic Redis Lua sliding-window rate limiter script.
 * KEYS[1] = bucket key
 * ARGV[1] = now (ms)
 * ARGV[2] = windowMs
 * ARGV[3] = limit
 * ARGV[4] = unique member id
 * Returns { allowed (1|0), remaining, retryAfterSec }
 */
export const REDIS_SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
local cutoff = now - window

redis.call('ZREMRANGEBYSCORE', key, '-inf', cutoff)
local count = redis.call('ZCARD', key)

if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retryMs = window
  if oldest and oldest[2] then
    retryMs = math.max(1000, (tonumber(oldest[2]) + window) - now)
  end
  return {0, 0, math.ceil(retryMs / 1000)}
end

redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window)
return {1, math.max(0, limit - count - 1), 0}
`;

export interface DistributedRateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  backend: "redis" | "postgres" | "memory";
}

const g = globalThis as unknown as { __carrowRedis?: Redis };

function getRedisClient(): Redis | null {
  const url = process.env.CARROW_REDIS_URL;
  if (!url) return null;
  if (!g.__carrowRedis) {
    g.__carrowRedis = new Redis(url, {
      maxRetriesPerRequest: 2,
      connectTimeout: 3000,
      lazyConnect: true,
    });
  }
  return g.__carrowRedis;
}

export async function checkRedisRateLimit(params: {
  bucketKey: string;
  limit: number;
  windowMs: number;
  redis?: Redis;
}): Promise<DistributedRateLimitResult> {
  const client = params.redis ?? getRedisClient();
  if (!client) throw new Error("Redis client not configured");
  const now = Date.now();
  const member = `${now}-${Math.random().toString(36).slice(2, 10)}`;
  const raw = (await client.eval(
    REDIS_SLIDING_WINDOW_LUA,
    1,
    `carrow:rl:${params.bucketKey}`,
    String(now),
    String(params.windowMs),
    String(params.limit),
    member
  )) as [number, number, number];

  return {
    allowed: raw[0] === 1,
    remaining: Number(raw[1] ?? 0),
    retryAfterSec: Number(raw[2] ?? 0),
    backend: "redis",
  };
}

/**
 * PostgreSQL-backed distributed sliding-window rate limiter.
 * Works consistently across multiple app instances without requiring Redis.
 */
export async function checkPostgresRateLimit(params: {
  bucketKey: string;
  limit: number;
  windowMs: number;
  connectionString?: string;
}): Promise<DistributedRateLimitResult> {
  const pool = getPgPool(params.connectionString);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Advisory transaction lock keyed by bucket hash prevents race across instances
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      params.bucketKey,
    ]);
    await client.query(
      "DELETE FROM rate_limit_hits WHERE bucket_key = $1 AND hit_at < NOW() - ($2 * INTERVAL '1 millisecond')",
      [params.bucketKey, params.windowMs]
    );
    const countRes = await client.query<{ c: string; oldest_ms: string | null }>(
      `SELECT COUNT(*)::text as c,
              EXTRACT(EPOCH FROM MIN(hit_at)) * 1000 as oldest_ms
       FROM rate_limit_hits
       WHERE bucket_key = $1`,
      [params.bucketKey]
    );
    const count = Number(countRes.rows[0]?.c ?? 0);
    if (count >= params.limit) {
      const oldestMs = Number(countRes.rows[0]?.oldest_ms ?? Date.now());
      const retryAfterSec = Math.max(
        1,
        Math.ceil((oldestMs + params.windowMs - Date.now()) / 1000)
      );
      await client.query("COMMIT");
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec,
        backend: "postgres",
      };
    }

    await client.query("INSERT INTO rate_limit_hits (bucket_key) VALUES ($1)", [
      params.bucketKey,
    ]);
    await client.query("COMMIT");
    return {
      allowed: true,
      remaining: Math.max(0, params.limit - count - 1),
      retryAfterSec: 0,
      backend: "postgres",
    };
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Automatically selects the strongest available rate-limit backend:
 *   1. Redis (when CARROW_REDIS_URL is configured)
 *   2. PostgreSQL (when DATABASE_URL is configured)
 *   3. In-memory sliding window (local SQLite dev)
 */
export async function checkDistributedRateLimit(params: {
  bucketKey: string;
  limit: number;
  windowMs: number;
}): Promise<DistributedRateLimitResult> {
  if (process.env.CARROW_REDIS_URL) {
    return checkRedisRateLimit(params);
  }
  if (isPostgresConfigured()) {
    return checkPostgresRateLimit(params);
  }
  const mem = checkRateLimit(params);
  return { ...mem, backend: "memory" };
}

export async function enforceDistributedRateLimit(
  req: NextRequest,
  namespace: string,
  limit: number,
  windowMs: number,
  extraKey?: string
): Promise<NextResponse | null> {
  if (process.env.CARROW_DISABLE_RATE_LIMIT === "1") return null;
  const ip = getClientKey(req);
  const bucketKey = extraKey ? `${namespace}:${ip}:${extraKey}` : `${namespace}:${ip}`;
  const res = await checkDistributedRateLimit({ bucketKey, limit, windowMs });
  if (!res.allowed) {
    return NextResponse.json(
      {
        error: "Too many requests. Please wait before retrying.",
        retryAfterSec: res.retryAfterSec,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(res.retryAfterSec),
          "X-RateLimit-Limit": String(limit),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Backend": res.backend,
        },
      }
    );
  }
  return null;
}
