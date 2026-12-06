/**
 * Shared storage + coordination for every server instance.
 *  - Hosted (Vercel): Upstash Redis over its REST API (plain fetch — no extra dependency). Set by the Vercel
 *    Upstash integration as KV_REST_API_URL / KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL / _TOKEN).
 *  - Local dev: JSON files in .data/ + in-process locks and counters (one process, so that is enough).
 * Server-only.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

if (typeof window !== "undefined") throw new Error("kv must never run in the browser");

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
export const usingRedis = Boolean(URL_ && TOKEN);
const PREFIX = "owed:";

async function redis<T = unknown>(cmd: (string | number)[]): Promise<T> {
  const r = await fetch(URL_, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(cmd.map(String)), cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as { result?: T; error?: string };
  if (!r.ok || j.error) throw new Error(`redis ${cmd[0]} failed: ${j.error ?? r.status}`);
  return j.result as T;
}

/* ---------------- documents (one JSON value per key) ---------------- */
const dataDir = () => path.join(process.cwd(), process.env.OWED_DATA_DIR || ".data");
const fileFor = (key: string) => path.join(dataDir(), `${key.replace(/[^a-z0-9._-]/gi, "_")}.json`);

export async function getDoc<T>(key: string): Promise<T | undefined> {
  if (usingRedis) {
    const v = await redis<string | null>(["GET", PREFIX + key]);
    return v === null ? undefined : (JSON.parse(v) as T);
  }
  try {
    return JSON.parse(await readFile(fileFor(key), "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw e;
  }
}

export async function setDoc(key: string, value: unknown): Promise<void> {
  if (usingRedis) {
    await redis(["SET", PREFIX + key, JSON.stringify(value)]);
    return;
  }
  await mkdir(dataDir(), { recursive: true });
  const f = fileFor(key);
  const tmp = `${f}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 2));
  await rename(tmp, f); // atomic replace
}

/* ---------------- locks (serialise read-modify-write across instances) ---------------- */
const chains = new Map<string, Promise<unknown>>();
const RELEASE = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

export async function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  // In-process chain first (cheap, and keeps local dev exactly as before)…
  const prev = chains.get(name) ?? Promise.resolve();
  const run = prev.then(() => (usingRedis ? redisLocked(name, fn) : fn()), () => (usingRedis ? redisLocked(name, fn) : fn()));
  chains.set(name, run.catch(() => undefined));
  return run;
}

async function redisLocked<T>(name: string, fn: () => Promise<T>): Promise<T> {
  // …then a Redis lock so two serverless instances can't interleave. Lock auto-expires (no deadlock on a crash).
  const key = `${PREFIX}lock:${name}`;
  const token = crypto.randomUUID();
  const deadline = Date.now() + 10_000;
  while ((await redis<string | null>(["SET", key, token, "NX", "PX", 15_000])) !== "OK") {
    if (Date.now() > deadline) throw new Error(`busy: could not lock ${name}`);
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 60));
  }
  try {
    return await fn();
  } finally {
    await redis(["EVAL", RELEASE, 1, key, token]).catch(() => undefined);
  }
}

/* ---------------- one-time markers + counters ---------------- */
const marks = new Map<string, number>(); // local: key -> expiry
const counters = new Map<string, { n: number; resetAt: number }>();
const LOCAL_MAX = 50_000;

/** True if this key was NOT set before (and now is), for ttlMs. Used for single-use proofs. Fails closed locally when full. */
export async function setOnce(key: string, ttlMs: number, now = Date.now()): Promise<boolean> {
  if (usingRedis) return (await redis<string | null>(["SET", PREFIX + key, "1", "NX", "PX", Math.max(1, Math.round(ttlMs))])) === "OK";
  for (const [k, exp] of marks) if (exp <= now) marks.delete(k);
  if (marks.has(key)) return false;
  if (marks.size >= LOCAL_MAX) throw new Error("busy");
  marks.set(key, now + ttlMs);
  return true;
}

/** Fixed-window counter: returns the count in the current window (1 on first hit). */
export async function hit(key: string, windowMs: number, now = Date.now()): Promise<number> {
  if (usingRedis) {
    const n = await redis<number>(["INCR", PREFIX + "rl:" + key]);
    if (n === 1) await redis(["PEXPIRE", PREFIX + "rl:" + key, windowMs]);
    return n;
  }
  const b = counters.get(key);
  if (!b || b.resetAt <= now) {
    if (counters.size >= LOCAL_MAX) for (const [k, v] of counters) if (v.resetAt <= now) counters.delete(k);
    if (counters.size >= LOCAL_MAX) return Number.MAX_SAFE_INTEGER; // fail closed
    counters.set(key, { n: 1, resetAt: now + windowMs });
    return 1;
  }
  return ++b.n;
}
