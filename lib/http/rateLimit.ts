/**
 * Fixed-window rate limiter (in-memory, per server instance). Enough for the demo; on Vercel
 * swap the Map for KV so limits hold across instances. Fails closed on garbage keys.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 10_000;

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    if (buckets.size >= MAX_KEYS) for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
    if (buckets.size >= MAX_KEYS) return false; // under attack: refuse rather than grow without bound
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  b.count++;
  return b.count <= limit;
}

/**
 * Client IP. On Vercel, x-vercel-forwarded-for / x-real-ip are set by the platform (clients can't
 * forge them). Locally x-forwarded-for is client-controlled — fine for dev, never trust it alone.
 */
export function clientIp(req: Request): string {
  const h = req.headers;
  const ip = h.get("x-vercel-forwarded-for") || h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (ip || "unknown").slice(0, 64);
}
