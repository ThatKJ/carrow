import { NextRequest, NextResponse } from "next/server";

interface Bucket {
  timestamps: number[];
}

const g = globalThis as unknown as {
  __carrowRateLimits?: Map<string, Bucket>;
};

function getStore(): Map<string, Bucket> {
  if (!g.__carrowRateLimits) {
    g.__carrowRateLimits = new Map();
  }
  return g.__carrowRateLimits;
}

export function resetRateLimits(): void {
  getStore().clear();
}

export function getClientKey(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

export function checkRateLimit(params: {
  bucketKey: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const store = getStore();
  const now = Date.now();
  const cutoff = now - params.windowMs;

  // Periodic cleanup to prevent unbounded growth in long-lived servers
  if (store.size > 5000) {
    for (const [k, b] of store.entries()) {
      const kept = b.timestamps.filter((t) => t > cutoff);
      if (kept.length === 0) store.delete(k);
      else b.timestamps = kept;
    }
  }

  const bucket = store.get(params.bucketKey) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= params.limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + params.windowMs - now) / 1000));
    store.set(params.bucketKey, bucket);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  bucket.timestamps.push(now);
  store.set(params.bucketKey, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, params.limit - bucket.timestamps.length),
    retryAfterSec: 0,
  };
}

export function enforceRateLimit(
  req: NextRequest,
  namespace: string,
  limit: number,
  windowMs: number,
  extraKey?: string
): NextResponse | null {
  if (process.env.CARROW_DISABLE_RATE_LIMIT === "1") return null;
  const ip = getClientKey(req);
  const bucketKey = extraKey ? `${namespace}:${ip}:${extraKey}` : `${namespace}:${ip}`;
  const res = checkRateLimit({ bucketKey, limit, windowMs });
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
        },
      }
    );
  }
  return null;
}
