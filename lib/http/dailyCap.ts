/**
 * Global daily budgets for actions that spend the treasury's devnet SOL or test USDC, so a script with
 * thousands of fresh wallets can't drain the demo for everyone (per-IP / per-wallet limits don't stop that).
 * Counts per UTC day (Redis when hosted). Fails closed like rateLimit.
 */
import { rateLimit } from "./rateLimit";

export const DAILY = {
  demoClaims: Number(process.env.OWED_DAILY_DEMO_CLAIMS ?? 200), // each mints a claim NFT paid by the treasury
  realClaims: Number(process.env.OWED_DAILY_REAL_CLAIMS ?? 1000),
  instantSales: Number(process.env.OWED_DAILY_INSTANT_SALES ?? 150), // each pays out test USDC from the pool
} as const;

const DAY_MS = 86_400_000;
export const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

/** True if this action still fits in today's global budget (and counts it). */
export function withinDailyCap(kind: keyof typeof DAILY, now = Date.now()): Promise<boolean> {
  return rateLimit(`daily:${kind}:${utcDay(now)}`, DAILY[kind], DAY_MS, now);
}
