import { computeLoss } from "./index";
import type { LossReport } from "./types";

/** 5-minute memo per (hack, wallet), capped — protects the RPC + CoinGecko quota from repeat lookups. */
const memo = new Map<string, { at: number; p: Promise<LossReport> }>();
const TTL = 5 * 60_000;
const MAX = 500;

export function computeLossCached(hackId: string, wallet: string, now = Date.now()): Promise<LossReport> {
  const k = `${hackId}:${wallet}`;
  const hit = memo.get(k);
  if (hit && now - hit.at < TTL) return hit.p;
  if (memo.size >= MAX) memo.delete(memo.keys().next().value as string);
  const p = computeLoss(hackId, wallet);
  memo.set(k, { at: now, p });
  p.catch(() => memo.delete(k));
  return p;
}
