/**
 * Fixed-window rate limiter: Redis when hosted (limits hold across serverless instances), in-memory locally.
 */
import { hit } from "../storage/kv";

/** True if allowed. Shared across instances when hosted (Redis INCR); in-process locally. Fails closed on storage errors. */
export async function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): Promise<boolean> {
  try {
    return (await hit(key, windowMs, now)) <= limit;
  } catch (e) {
    console.warn("[rateLimit]", e instanceof Error ? e.message : e);
    return false;
  }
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
