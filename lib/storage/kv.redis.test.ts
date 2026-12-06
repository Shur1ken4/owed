/**
 * The hosted path (Upstash REST) against a tiny in-memory fake of the Upstash REST API, so the locking,
 * single-use and counter logic is tested without an account. Simulates two serverless instances by
 * loading the module twice (separate in-process lock chains, shared "Redis").
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const db = new Map<string, { v: string; exp: number | null }>();
const live = (k: string) => {
  const e = db.get(k);
  if (e && e.exp !== null && e.exp <= Date.now()) db.delete(k);
  return db.get(k);
};
async function fakeUpstash(_url: string, init: RequestInit) {
  const [cmd, ...a] = JSON.parse(String(init.body)) as string[];
  await new Promise((r) => setTimeout(r, Math.random() * 3)); // network jitter → real interleaving
  let result: unknown = null;
  if (cmd === "GET") result = live(a[0])?.v ?? null;
  else if (cmd === "SET") {
    const nx = a.includes("NX");
    const px = a.includes("PX") ? Number(a[a.indexOf("PX") + 1]) : null;
    if (nx && live(a[0])) result = null;
    else {
      db.set(a[0], { v: a[1], exp: px ? Date.now() + px : null });
      result = "OK";
    }
  } else if (cmd === "INCR") {
    const n = Number(live(a[0])?.v ?? 0) + 1;
    db.set(a[0], { v: String(n), exp: live(a[0])?.exp ?? null });
    result = n;
  } else if (cmd === "PEXPIRE") {
    const e = live(a[0]);
    if (e) e.exp = Date.now() + Number(a[1]);
    result = e ? 1 : 0;
  } else if (cmd === "EVAL") {
    const [, , key, token] = a; // compare-and-delete release script
    result = live(key)?.v === token ? (db.delete(key), 1) : 0;
  } else return new Response(JSON.stringify({ error: `unsupported ${cmd}` }), { status: 400 });
  return new Response(JSON.stringify({ result }), { status: 200 });
}

async function freshInstance() {
  vi.resetModules();
  return { kv: await import("./kv"), store: await import("./jsonFile") };
}

describe("hosted storage (Upstash REST path)", () => {
  beforeAll(() => {
    process.env.KV_REST_API_URL = "https://fake.upstash.test";
    process.env.KV_REST_API_TOKEN = "test-token";
    vi.stubGlobal("fetch", vi.fn(fakeUpstash));
  });
  afterAll(() => {
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    vi.unstubAllGlobals();
  });

  it("uses Redis when the env vars are set", async () => {
    const { kv } = await freshInstance();
    expect(kv.usingRedis).toBe(true);
  });

  it("two instances racing putIfAbsent → exactly one winner (cross-instance lock)", async () => {
    const a = await freshInstance();
    const b = await freshInstance();
    const sa = a.store.jsonFileStore<string>("race", String);
    const sb = b.store.jsonFileStore<string>("race", String);
    const r = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? sa : sb).putIfAbsent("k", `v${i}`)));
    expect(new Set(r).size).toBe(1);
  });

  it("two instances racing counter updates lose no increments", async () => {
    const a = await freshInstance();
    const b = await freshInstance();
    const sa = a.store.jsonFileStore<number>("ctr", Number);
    const sb = b.store.jsonFileStore<number>("ctr", Number);
    await sa.putIfAbsent("n", 0);
    await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? sa : sb).update("n", (n) => n + 1)));
    expect(await sa.get("n")).toBe(20);
  });

  it("a wallet proof is single-use across instances", async () => {
    const a = await freshInstance();
    const b = await freshInstance();
    expect(await a.kv.setOnce("proof:sig1", 60_000)).toBe(true);
    expect(await b.kv.setOnce("proof:sig1", 60_000)).toBe(false);
  });

  it("rate-limit counters are shared across instances", async () => {
    const a = await freshInstance();
    const b = await freshInstance();
    expect(await a.kv.hit("ip:1", 60_000)).toBe(1);
    expect(await b.kv.hit("ip:1", 60_000)).toBe(2);
  });
});
