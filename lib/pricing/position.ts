/**
 * Buyer-side numbers for one claim: what the market marks it at, what Owed's model says, how deep the exit is,
 * and (if you own it) your P&L. Pure maths + one adapter from the live Outlook (CoinGecko/GeckoTerminal data).
 */
import { quote, type Outlook } from "./outlook";

export interface RiskInputs {
  claimUsd: number;
  costUsd: number | null; // what the buyer paid (ask + fee) or would pay; null = not priced
  marketRate: number | null; // recovery-token price per $1 of claim (CoinGecko onchain); null = no market
  fairRate: number; // Owed's model (blend of expected recovery and market)
  lowRate: number; // nothing more is recovered
  highRate: number; // everything visible is recovered
  recoveredRate: number; // already paid back / total hack loss
  dexExitUsd: number | null; // what selling the claim's recovery tokens on DEX would return now
  priceImpactPct: number | null;
  liquidityUsd: number | null; // active pool liquidity of the recovery token
}

export interface ClaimRisk extends RiskInputs {
  markUsd: number | null; // claim × market rate (mark-to-market)
  modelUsd: number;
  lowUsd: number;
  highUsd: number;
  breakEvenRate: number | null; // recovery per $1 needed to get your money back
  pnlAtMarketUsd: number | null;
  pnlAtModelUsd: number | null;
  pnlRangeUsd: { low: number; high: number } | null;
  exitDepth: "none" | "thin" | "ok"; // can the claim be exited on DEX at a fair price?
  verdict: string; // one plain sentence
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function claimRisk(i: RiskInputs): ClaimRisk {
  const markUsd = i.marketRate === null ? null : r2(i.claimUsd * i.marketRate);
  const modelUsd = r2(i.claimUsd * i.fairRate);
  const lowUsd = r2(i.claimUsd * i.lowRate);
  const highUsd = r2(i.claimUsd * i.highRate);
  const cost = i.costUsd;
  const breakEvenRate = cost === null || i.claimUsd <= 0 ? null : cost / i.claimUsd;
  const exitDepth = i.dexExitUsd === null ? "none" : (i.priceImpactPct ?? 100) > 10 ? "thin" : "ok";
  let verdict: string;
  if (cost === null) verdict = "Not priced.";
  else if (markUsd !== null && cost <= markUsd) verdict = "Priced at or below the market: you could exit near cost today, if the pools are deep enough.";
  else if (cost > highUsd) verdict = "Costs more than even a full recovery would pay back.";
  else if (cost > modelUsd) verdict = "Costs more than Owed's model value: you need an above-model recovery to profit.";
  else verdict = `Profits if recovery beats ${((breakEvenRate ?? 0) * 100).toFixed(1)}¢ per $1. The market says ${i.marketRate === null ? "nothing (no market)" : `${(i.marketRate * 100).toFixed(1)}¢`}.`;
  return {
    ...i,
    markUsd,
    modelUsd,
    lowUsd,
    highUsd,
    breakEvenRate,
    pnlAtMarketUsd: cost === null || markUsd === null ? null : r2(markUsd - cost),
    pnlAtModelUsd: cost === null ? null : r2(modelUsd - cost),
    pnlRangeUsd: cost === null ? null : { low: r2(lowUsd - cost), high: r2(highUsd - cost) },
    exitDepth,
    verdict,
  };
}

/** Live adapter: one claim's risk from the incident's Outlook. */
export function riskFromOutlook(o: Outlook, claimUsd: number, costUsd: number | null): ClaimRisk {
  const q = quote(o, claimUsd, Number.MAX_SAFE_INTEGER);
  return claimRisk({
    claimUsd,
    costUsd,
    marketRate: q.owed.marketRate,
    fairRate: q.owed.fairRate,
    lowRate: q.owed.holdRange.lowRate,
    highRate: q.owed.holdRange.highRate,
    recoveredRate: o.hack.totalLossUsd > 0 ? o.recovery.recoveredUsd / o.hack.totalLossUsd : 0,
    dexExitUsd: q.dex?.proceedsUsd ?? null,
    priceImpactPct: q.dex?.priceImpactPct ?? null,
    liquidityUsd: o.recoveryToken?.liquidityUsd ?? null,
  });
}
